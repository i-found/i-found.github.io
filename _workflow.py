# -*- coding: utf-8 -*-
"""全站媒体与发布工作流的唯一权威定义。

一次「上新视频」要做的事情，全部在这个文件里定义，别再散到别的脚本：

    1) 转码   SRC 里的原始视频  ->  vid/*.mp4
    2) 封面   vid/*.mp4         ->  vid/*.jpg（全屏首帧）+ vid/*-disc.jpg（1:1 唱片图）
    3) 打号   页面 / JS 里的 ?v=  ->  文件内容 md5 前 8 位（本地资源 + R2 资源都算）
    4) 版本   首页 V1.10.xx +1
    5) 发布   git add / commit / push

============================ 画 质 策 略 ============================
QUALITY（默认 'best'）只决定用 PROFILES 里的哪一组数字，脚本其他地方没有任何魔法参数。

best —— 最高画质，体积不作为约束（默认）
    1. 分辨率上限 2K（MAX_W×MAX_H = 2560×1440，竖屏素材自动对调为 1440×2560）：
       长边不超过 2560、短边不超过 1440。超出的源（4K）等比缩到这个盒子里，
       没超的（1080p / 2K）原样保留，绝不放大。
    2. 源已经是 H.264 / yuv420p，且不超过上述上限 -> 直接流复制，画质等于源，
       体积≈源。这类片源码率往往只有 2~3 Mbps，压到 1/3 就是肉眼可见的糊。
    3. 其他源（4K、HEVC、10bit…）-> 保持原始帧率，CRF 18 + preset slow 质量优先编码；
       不按目标体积倒算码率。
    4. 音轨一律去掉（壁纸是无声播放的，音频轨只占体积，不影响画质）。
    5. 统一 H.264 High / yuv420p / faststart，保证浏览器边下边播。

balanced —— 旧的「1080p 上限 + 原片 1/3 体积」两遍 ABR 规则
    只在确实要省流量、牺牲画质时才用：python _workflow.py media --profile balanced

============================ 封 面 规 格 ============================
POSTER_* 里的尺寸。封面必须严格取视频第一帧，禁止 -ss 偏移：
全屏时先显示这张图、紧接着视频从 0 秒开播，两者只要不是同一帧就会跳一下。

============================ R 2 约 定 ============================
mp4 不进仓库（.gitignore），传到 Cloudflare R2，URL 形如
    https://media.meimei.qzz.io/vid/corgi-01.mp4?v=<本地文件 md5 前 8 位>
这个 ?v= 以前靠手改，现在由第 3 步按本地文件哈希自动维护；本地没有对应文件时原样保留。

上传走纯 HTTP（`python _workflow.py upload`），不需要装 rclone 之类的客户端：
凭据放环境变量或 _r2_secret.py（不进仓库），走站点 Worker 的上传路由，或直接调
Cloudflare REST API 写桶。和记录页上传记录是同一个思路：本地只发请求。
?v= 取的是本地文件哈希，只有「R2 上的字节 == 本地文件」时缓存击穿才准确，
所以顺序固定为：转码 -> 上传 -> 打号 -> 版本号 -> push。

============================ 用 法 ============================
    python _workflow.py status             # 看当前画质策略 / 版本号 / 待提交文件
    python _workflow.py media              # 1) 转码全部视频
    python _workflow.py media 01 07        #    只转指定的 corgi 编号
    python _workflow.py posters            # 2) 重截全部封面
    python _workflow.py upload             # 3) 把 vid/*.mp4 传上 R2（纯 HTTP，--dry-run 预演）
    python _workflow.py stamp              # 4) 打版本号（本地 + R2）
    python _workflow.py bump               # 5) 站点版本号 +1
    python _workflow.py release            # 1、2、4、5 按顺序跑完，不提交
    python _workflow.py push "提交说明"     # 6) 提交并推送（代理挂了自动改直连重试）

断点续跑：转码结果记录在 _workflow_state.json（不进仓库）。只有「源没动 + 画质参数没变」
才会跳过，所以改了 PROFILES 之后重新跑会老老实实全部重转。
"""
import concurrent.futures as futures
import glob
import hashlib
import hmac
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
from datetime import datetime, timezone

# Windows 控制台默认 GBK，打印生僻字文件名会直接抛 UnicodeEncodeError 中断脚本，
# 这里统一改成「编不出来的字符替换掉」而不是崩掉。
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding='utf-8', errors='replace')
    except Exception:
        pass

ROOT = os.path.dirname(os.path.abspath(__file__))
VID = os.path.join(ROOT, 'vid')
SRC = r'D:\个人网站\动态视频'
STATE = os.path.join(ROOT, '_workflow_state.json')

# ====================== 1. 画质策略 ======================
QUALITY = 'best'

PROFILES = {
    # 最高画质：不重编码，或质量优先 CRF；分辨率上限 2K（竖屏素材脚本里自动对调）
    'best': {
        'mode': 'crf',        # crf | abr | copy
        'crf': 18,            # x264 视觉无损档；数字越小越清晰、体积越大
        'preset': 'slow',
        'max_w': 2560,        # 2K 横屏上限：长边 2560、短边 1440
        'max_h': 1440,
        'gop': 48,
        'audio': False,
    },
    # 旧的省流量规则：1080p 上限 + 原片 1/3 体积两遍 ABR
    'balanced': {
        'mode': 'abr',
        'size_ratio': 1 / 3,
        'max_w': 1920,
        'max_h': 1080,
        'preset': 'fast',
        'min_kbps': 250,
        'gop': 48,
        'audio': False,
    },
}

# ====================== 2. 封面规格 ======================
POSTER_FULL = (1920, 1080)   # 全屏首帧
POSTER_DISC = (480, 480)     # 圆形唱片封面（1:1）
POSTER_QUALITY = 2           # ffmpeg -q:v，2 ≈ 视觉无损

# ====================== 3. 站点版本号 ======================
INDEX = os.path.join(ROOT, 'index.html')
# 版本号出现在哪些页面：首页功能栏 + 放映室页头，一次 +1 两边同步
VERSION_FILES = ('index.html', 'video.html')
VERSION_PAT = re.compile(r'(<span class="site-version" id="siteVersion">)V(\d+)\.(\d+)\.(\d+)(</span>)')
VERSION_STEP = 100           # 末位满 100 进次版本

# ====================== 4. 打版本号 ======================
MEDIA_BASE = 'https://media.meimei.qzz.io'
EXTS = 'mp4|m4a|mp3|ogg|jpe?g|png|webp|gif|js|css'
MEDIA_EXTS = 'mp4|m4a|mp3|ogg|jpe?g|png|webp|gif'

# <script src="x.js"> / <link href="x.css"> / <img src="x.png"> / <video poster="x.jpg">
ATTR_REF = re.compile(r'\b(src|href|poster)="([^"?]+\.(?:%s))(?:\?[^"]*)?"' % EXTS)
# 写在 JS 字符串里的本地资源： "vid/x.mp4" / '../../vid/x.jpg' / './img/x.jpg'（单双引号都认）
STR_REF = re.compile(r'''(["'])((?:\./|\.\./)*(?:vid|img|Albums)/[^"'?]+\.(?:%s))(?:\?[^"']*)?\1''' % MEDIA_EXTS)
# 写在 JS 字符串里的 R2 资源： "https://media.meimei.qzz.io/vid/x.mp4?v=..."
ABS_REF = re.compile(r'%s/([^"\'?\s)]+?\.(?:%s))(?:\?v=[0-9a-f]+)?'
                     % (re.escape(MEDIA_BASE), MEDIA_EXTS))
# 需要扫 ?v= 的文件：所有 html + 所有 js
STAMP_FILES = ('*.html', 'Albums/*/index.html', 'js/*.js')

# ====================== 5. R2 上传 ======================
# 全部走 HTTP，不需要装任何东西（和记录页上传记录是同一个思路：只发请求，不装客户端）。
#
# 三种模式，按本机有哪个凭据自动选（UPLOAD_MODE 写死则强制）：
#   'worker' —— 站点 Worker 已经有 R2 绑定，给它加一条上传路由即可，凭据全在服务端，
#               本地只放一个 X-Records-Key（和记录页 localStorage 里那个一样）。
#   's3'     —— 走 R2 的 S3 兼容接口 + SigV4 分片上传（8MB 一块）。这是「家宽上行不稳、
#               单次请求超过 ~20MB 就写超时」场景下的正解：每块几秒钟，永不超时。
#               本地放 R2 S3 的 Access Key ID + Secret（R2 面板 -> Manage R2 API Tokens）。
#   'api'    —— 直接调 Cloudflare REST API 写 R2（整块 PUT），本地放 API Token（R2 写权限）。
#               小文件没问题，但大文件受上面的单请求限制，容易失败，已基本被 s3 取代。
#
# 凭据不要写进仓库：放环境变量，或放 _r2_secret.py（已在 .gitignore 里）。
UPLOAD_MODE = 'auto'          # auto | worker | s3 | api
UPLOAD_WORKER_URL = 'https://meimei.qzz.io/api/upload'
UPLOAD_PREFIX = 'vid'         # 桶内前缀：本地 vid/x.mp4 -> <桶>/vid/x.mp4
R2_BUCKET = 'media'           # R2 桶名
# 上传走哪条网络：'' 直连 / 'system' 跟随 Windows 系统代理 / 直接写 'http://127.0.0.1:端口'
# 实测：直连上传到 Cloudflare 会在 20 秒左右写超时（链路上游卡死），
# 走代理稳定在 1.5 MB/s 左右，所以默认跟随系统代理。
UPLOAD_PROXY = 'system'

# 环境变量名（_r2_secret.py 里同名变量也认）
ENV_WORKER_KEY = 'SUIHE_RECORDS_KEY'   # 记录页用的那个 key
ENV_ACCOUNT_ID = 'R2_ACCOUNT_ID'
ENV_API_TOKEN = 'R2_API_TOKEN'
ENV_S3_KEY = 'R2_S3_ACCESS_KEY_ID'     # R2 面板 -> Manage R2 API Tokens 生成的
ENV_S3_SECRET = 'R2_S3_SECRET_ACCESS_KEY'

S3_REGION = 'auto'            # R2 的 S3 端点 region 固定 auto
S3_SERVICE = 's3'
S3_CHUNK = 8 * 1024 * 1024    # 分片大小：8MB，每块几秒钟，稳稳避开单请求超时

# ====================== 6. 素材清单 ======================
# 壁纸视频：_corgi_map.txt 每行「编号 \t 源文件名」
CORGI_MAP = os.path.join(ROOT, '_corgi_map.txt')

MUSIC_MAP = {
    'dark-night': '4、dark night.mp4',
    'within-monochrome': '10、Within Monochrome·作者Drioyard.mp4',
    'seaside-rain': '6、海边 雨中少女·作者Alex西瓜.mp4',
    'dark-leaf': '1、Dark Leaf·作者northway.mp4',
    'misty-valley': '2、Misty Valley·作者northway.mp4',
    'girl-ame-13': '3、girl ame 13·作者akiame秋雨.mp4',
    'firewatch-tower': '5、Black And White Firewatch Tower.mp4',
    'sandblack': '8、sandblack·作者\xa0Law D.Jhon.mp4',
    'temporal-acceleration': '9、Temporal Acceleration·作者northway.mp4',
    'anime-girl-night': '11、anime girl night·作者akiame秋雨.mp4',
    'moon-touch': '12、Moon Touch·作者ANWYES.mp4',
    'endless-pain': '13、Endless Pain·作者Vitti.mp4',
    'beyoud': '14、Beyoud·作者Vitti.mp4',
    'a-curse-paper-lily': '15、A Curse - Paper Lily·作者Starcasm.mp4',
    'feihua-rumeng': '无缝-星瞳藏刃 飞花入梦(2).mp4',
    'such-beautiful-eyes': '怎么会有这么美的眼睛！？_视频.mp4',
    'jianghu-years': '我行走江湖那些年_视频.mp4',
    'eye-strike': '绝美眼眸暴击，你有见过吗？_视频.mp4',
    'fairy-beauty': '这是什么神仙颜值，太美了！_视频.mp4',
    'sword-beauties': '一组刀剑美人图_视频.mp4',
}


# ======================================================================
# 小工具
# ======================================================================
def run(cmd, check=True):
    r = subprocess.run(cmd, capture_output=True, encoding='utf-8', errors='ignore')
    if check and r.returncode != 0:
        raise SystemExit('命令失败: %s\n%s' % (cmd[0], (r.stderr or '')[-400:]))
    return r


def profile(name=None):
    name = name or QUALITY
    if name not in PROFILES:
        raise SystemExit('未知画质策略: %s（可选 %s）' % (name, '/'.join(PROFILES)))
    return PROFILES[name]


def profile_tag(p):
    """画质参数指纹：参数一变，指纹就变，断点续跑就不会误判「已完成」。"""
    return hashlib.md5(json.dumps(p, sort_keys=True).encode()).hexdigest()[:8]


def probe_duration(path):
    r = run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration',
             '-of', 'csv=p=0', path], check=False)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def probe_video(path):
    """取视频流编码信息。用 default=nw=1 拿「键=值」，csv 的字段顺序不保证是请求顺序。"""
    r = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0',
             '-show_entries', 'stream=codec_name,pix_fmt,width,height,bit_rate',
             '-of', 'default=nw=1', path], check=False)
    d = {}
    for line in (r.stdout or '').strip().splitlines():
        if '=' in line:
            k, v = line.split('=', 1)
            d[k.strip()] = v.strip()
    if 'codec_name' not in d or 'width' not in d:
        return None
    try:
        return {'codec': d['codec_name'], 'pix': d.get('pix_fmt', ''),
                'w': int(d['width']), 'h': int(d['height']),
                'kbps': int(d.get('bit_rate', 0) or 0) // 1000}
    except (ValueError, KeyError):
        return None


_FFMPEG_SCALE_OPTS = None


def _ffmpeg_scale_opts():
    global _FFMPEG_SCALE_OPTS
    if _FFMPEG_SCALE_OPTS is None:
        r = run(['ffmpeg', '-hide_banner', '-h', 'filter=scale'], check=False)
        _FFMPEG_SCALE_OPTS = 'force_divisible_by' in (r.stdout or '')
    return _FFMPEG_SCALE_OPTS


def box(p, info=None):
    """分辨率上限盒子（横屏 2560×1440）。
    竖屏素材自动对调成 1440×2560，让「长边 ≤ 2560、短边 ≤ 1440」对横竖两个方向都成立，
    免得竖屏片子只按 1440 高度被砍成 810×1440。
    """
    w, h = p.get('max_w'), p.get('max_h')
    if not w and not h:
        return None, None
    if info and info['h'] > info['w'] and w and h and w > h:
        return h, w
    return w, h


def scale_filter(p, info=None):
    """分辨率上限过滤链；不限分辨率时返回 None（连 scale 都不挂，绝不白吃一次缩放）。
    每个方向都取 min(上限, 原始)，再配 force_original_aspect_ratio=decrease 保持比例：
    超过上限的缩到盒子里，没超的一点不动。
    （只写 scale=W:H 再靠 decrease 是不行的 —— 那样小片会被放大到盒子尺寸。）"""
    w, h = box(p, info)
    if not w and not h:
        return None
    f = "scale=w='min(%s,iw)':h='min(%s,ih)':force_original_aspect_ratio=decrease" % (w or 'iw', h or 'ih')
    if _ffmpeg_scale_opts():
        f += ':force_divisible_by=2'
    return f


def can_stream_copy(info, p):
    """能否零重编码直接流复制：编码/色彩空间已经是网页能播的，且没超过分辨率上限。"""
    if not info or info['codec'] != 'h264' or info['pix'] != 'yuv420p':
        return False
    w, h = box(p, info)
    if w and info['w'] > w:
        return False
    if h and info['h'] > h:
        return False
    return True


# ======================================================================
# 断点续跑状态
# ======================================================================
def load_state():
    if not os.path.isfile(STATE):
        return {}
    try:
        return json.load(open(STATE, encoding='utf-8'))
    except (ValueError, OSError):
        return {}


def save_state(state):
    json.dump(state, open(STATE, 'w', encoding='utf-8'), ensure_ascii=False, indent=1, sort_keys=True)


def state_key(rel):
    return rel.replace('\\', '/')


def is_done(state, out, src, tag):
    """输出文件存在、且「源没动 + 画质参数没变」才算完成。"""
    ent = state.get(state_key(os.path.relpath(out, ROOT)))
    if not ent or not os.path.isfile(out) or os.path.getsize(out) == 0:
        return False
    st = os.stat(src)
    return (ent.get('tag') == tag and ent.get('src_size') == st.st_size
            and ent.get('src_mtime') == int(st.st_mtime))


def mark_done(state, out, src, tag):
    st = os.stat(src)
    state[state_key(os.path.relpath(out, ROOT))] = {
        'tag': tag, 'src_size': st.st_size, 'src_mtime': int(st.st_mtime),
        'out_size': os.path.getsize(out),
    }
    save_state(state)


# ======================================================================
# 1) 转码
# ======================================================================
def transcode(src, out, label, p, state):
    if not os.path.exists(src):
        print('  源文件不存在: %s' % src)
        return False
    tag = profile_tag(p)
    if is_done(state, out, src, tag):
        return False

    dur = probe_duration(src)
    src_size = os.path.getsize(src)
    info = probe_video(src)
    tmp = out + '.part.mp4'

    # --- 直接流复制：画质等于源，体积≈源 ---
    if can_stream_copy(info, p):
        cmd = ['ffmpeg', '-y', '-v', 'error', '-i', src, '-c:v', 'copy',
               '-movflags', '+faststart']
        if not p['audio']:
            cmd += ['-an']
        r = run(cmd + [tmp], check=False)
        if r.returncode != 0:
            print('  流复制失败: %s' % (r.stderr or '')[-200:])
            return False
        os.replace(tmp, out)
        print('  %-22s %6.1fs  %7.2f MB -> %6.2f MB  流复制，零重编码，画质等于源'
              % (label, dur, src_size / 1048576, os.path.getsize(out) / 1048576))
        mark_done(state, out, src, tag)
        return True

    vf = scale_filter(p, info)
    base = ['ffmpeg', '-y', '-v', 'error', '-i', src]
    if vf:
        base += ['-vf', vf]
    base += ['-c:v', 'libx264', '-preset', p['preset'], '-profile:v', 'high',
             '-pix_fmt', 'yuv420p', '-g', str(p['gop'])]
    if not p['audio']:
        base += ['-an']

    # --- 质量优先（CRF）：体积不设限，画质是唯一目标 ---
    if p['mode'] == 'crf':
        r = run(base + ['-crf', str(p['crf']), '-movflags', '+faststart', tmp], check=False)
        if r.returncode != 0:
            print('  编码失败: %s' % (r.stderr or '')[-200:])
            return False
        os.replace(tmp, out)
        o = probe_video(out) or {}
        print('  %-22s %6.1fs  %7.2f MB -> %6.2f MB  CRF%d %s  %dx%d -> %dx%d'
              % (label, dur, src_size / 1048576, os.path.getsize(out) / 1048576,
                 p['crf'], p['preset'], (info or {}).get('w', 0), (info or {}).get('h', 0),
                 o.get('w', 0), o.get('h', 0)))
        mark_done(state, out, src, tag)
        return True

    # --- 省流量（两遍 ABR）：按目标体积倒算码率 ---
    target_bytes = src_size * p['size_ratio']
    vkbps = max(p['min_kbps'], int(target_bytes * 8 / max(dur, 1) / 1000 * 0.985))
    log = os.path.join(tempfile.mkdtemp(prefix='x264pass_'), 'pass')
    # 两遍编码的参数必须完全一致（x264 的 stats 按同一套参数算），
    # 否则 pass2 会直接 -22 写出空文件。
    abr = base + ['-b:v', '%dk' % vkbps, '-maxrate', '%dk' % int(vkbps * 1.6),
                  '-bufsize', '%dk' % int(vkbps * 3), '-passlogfile', log]
    r1 = run(abr + ['-pass', '1', '-f', 'null', os.devnull], check=False)
    if r1.returncode != 0:
        print('  pass1 失败: %s' % (r1.stderr or '')[-200:])
        return False
    r2 = run(abr + ['-pass', '2', '-movflags', '+faststart', tmp], check=False)
    if r2.returncode != 0:
        print('  pass2 失败: %s' % (r2.stderr or '')[-200:])
        return False
    os.replace(tmp, out)
    print('  %-22s %6.1fs  %7.2f MB -> %6.2f MB (%4.1f%%)  %5d kbps'
          % (label, dur, src_size / 1048576, os.path.getsize(out) / 1048576,
             os.path.getsize(out) / src_size * 100, vkbps))
    mark_done(state, out, src, tag)
    return True


# ======================================================================
# 2) 封面
# ======================================================================
def poster(mp4, jpg, w, h, square=False):
    """严格取视频第一帧，禁止 -ss 偏移：全屏时先显示这张图、视频再从 0 秒开播。"""
    vf = 'crop=ih:ih,scale=%d:%d' % (w, h) if square else \
         'scale=%d:%d:force_original_aspect_ratio=increase,crop=%d:%d' % (w, h, w, h)
    run(['ffmpeg', '-y', '-v', 'error', '-i', mp4, '-frames:v', '1',
         '-vf', vf, '-q:v', str(POSTER_QUALITY), jpg], check=False)


def media(only=None, name=None):
    """1) 转码 + 封面。only 为空则全部。"""
    p = profile(name)
    state = load_state()
    only = set(only or ())
    done = 0

    if not only and not state:
        print('提示: 没有断点记录（_workflow_state.json），本次会把全部源片按「%s」重转一遍。'
              % (name or QUALITY))
        print('      只想试一条: python _workflow.py media 01')

    if os.path.isfile(CORGI_MAP):
        for line in open(CORGI_MAP, encoding='utf-8'):
            if not line.strip():
                continue
            num, src_name = line.rstrip('\n').split('\t')
            if only and num not in only:
                continue
            out = os.path.join(VID, 'corgi-%s.mp4' % num)
            if transcode(os.path.join(SRC, src_name), out, 'corgi-%s' % num, p, state):
                poster(out, os.path.join(VID, 'corgi-%s.jpg' % num), *POSTER_FULL)
                done += 1

    if not only:
        for key, src_name in MUSIC_MAP.items():
            out = os.path.join(VID, key + '.mp4')
            if transcode(os.path.join(SRC, src_name), out, key, p, state):
                poster(out, os.path.join(VID, key + '.jpg'), *POSTER_FULL)
                poster(out, os.path.join(VID, key + '-disc.jpg'), *POSTER_DISC, square=True)
                done += 1
    print('转码完成 %d 条' % done)
    return done


def posters():
    """2) 只重截封面，视频不动。"""
    done = missing = 0
    for jpg in sorted(glob.glob(os.path.join(VID, '*.jpg'))):
        if jpg.endswith('-disc.jpg'):
            mp4, spec = jpg[:-len('-disc.jpg')] + '.mp4', dict(square=True)
            size = POSTER_DISC
        else:
            mp4, spec = jpg[:-4] + '.mp4', {}
            size = POSTER_FULL
        if not os.path.exists(mp4):
            print('  没有视频: %s' % os.path.basename(jpg))
            missing += 1
            continue
        poster(mp4, jpg, size[0], size[1], **spec)
        done += 1
    print('重截 %d 张，缺视频 %d 张' % (done, missing))
    return done


# ======================================================================
# 3) 打版本号
# ======================================================================
_cache = {}
_missing = []


def digest(path):
    if path not in _cache:
        _cache[path] = hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]
    return _cache[path]


def resolve(base, rel):
    """先按所在目录解析，再退回站点根目录（js/ 里写 ../../vid/ 这种）"""
    p = os.path.normpath(os.path.join(base, rel))
    if os.path.isfile(p):
        return p
    stripped = re.sub(r'^(?:\.\./)+', '', rel.replace('\\', '/'))
    p = os.path.normpath(os.path.join(ROOT, stripped))
    return p if os.path.isfile(p) else None


def _note_missing(tag):
    if tag not in _missing:
        _missing.append(tag)


def _stamp_attr(fp, text):
    """html 里的 src=/href=/poster= 本地资源"""
    def repl(m):
        attr, rel = m.group(1), m.group(2)
        if rel.startswith(('http:', 'https:', '//', '/', 'data:')):
            return m.group(0)      # 外链与站点根绝对路径不打号
        target = resolve(os.path.dirname(fp), rel)
        if not target:
            _note_missing(os.path.relpath(fp, ROOT) + ' -> ' + rel)
            return m.group(0)
        return '%s="%s?v=%s"' % (attr, rel, digest(target))
    return ATTR_REF.sub(repl, text)


def _stamp_str(fp, text):
    """JS 字符串里的本地媒体路径（保留原来的引号风格）"""
    def repl(m):
        q, rel = m.group(1), m.group(2)
        target = resolve(os.path.dirname(fp), rel)
        if not target:
            _note_missing(os.path.relpath(fp, ROOT) + ' -> ' + rel)
            return m.group(0)
        return '%s%s?v=%s%s' % (q, rel, digest(target), q)
    return STR_REF.sub(repl, text)


def _stamp_abs(fp, text):
    """JS 字符串里的 R2 媒体地址：?v= 用本地同名文件哈希（本地没有就原样保留）"""
    def repl(m):
        rel = urllib.parse.unquote(m.group(1))
        target = os.path.normpath(os.path.join(ROOT, *rel.split('/')))
        if not os.path.isfile(target):
            return m.group(0)
        return '%s/%s?v=%s' % (MEDIA_BASE, m.group(1), digest(target))
    return ABS_REF.sub(repl, text)


def _write(fp, text):
    raw = open(fp, 'rb').read()
    bom = raw.startswith(b'\xef\xbb\xbf')
    new = text.encode('utf-8-sig' if bom else 'utf-8')
    if new == raw:
        return False
    open(fp, 'wb').write(new)
    return True


def _stamp_once():
    _cache.clear()      # 上一轮可能刚改过文件，缓存哈希必须失效
    changed = []
    for pat in STAMP_FILES:
        for fp in sorted(glob.glob(os.path.join(ROOT, pat.replace('/', os.sep)))):
            text = open(fp, encoding='utf-8').read()
            new = _stamp_abs(fp, _stamp_str(fp, _stamp_attr(fp, text)))
            if _write(fp, new):
                changed.append(os.path.relpath(fp, ROOT))
    return changed


def stamp():
    """3) 打版本号。改了 js 之后引用它的 html 哈希也会变，所以反复跑到稳定。"""
    _missing.clear()
    changed = []
    for _ in range(4):
        c = _stamp_once()
        if not c:
            break
        for x in c:
            if x not in changed:
                changed.append(x)
    print('已更新: %s' % (', '.join(changed) if changed else '无（都是最新）'))
    if _missing:
        print('找不到文件（未打号，检查路径）:')
        for m in _missing[:20]:
            print('  -', m)
        if len(_missing) > 20:
            print('  ... 共 %d 条' % len(_missing))
    return changed


# ======================================================================
# 4) 站点版本号
# ======================================================================
def read_version():
    m = VERSION_PAT.search(open(INDEX, encoding='utf-8').read())
    if not m:
        return None
    return 'V%d.%d.%02d' % (int(m.group(2)), int(m.group(3)), int(m.group(4)))


def bump(show=False):
    """4) 站点版本号 +1：末位满 VERSION_STEP 进次版本，主版本手动改。
    首页与放映室页同时改，避免两个页面版本号对不上。"""
    if not os.path.isfile(INDEX):
        print('找不到 index.html')
        return None
    cur = read_version()
    if not cur:
        print('没找到版本号标记 <span class="site-version" id="siteVersion">V1.10.00</span>')
        return None
    if show:
        print(cur)
        return cur
    major, minor, patch = (int(x) for x in cur[1:].split('.'))
    patch += 1
    if patch >= VERSION_STEP:
        patch, minor = 0, minor + 1
    new = 'V%d.%d.%02d' % (major, minor, patch)
    touched = []
    for name in VERSION_FILES:
        fp = os.path.join(ROOT, name)
        if not os.path.isfile(fp):
            continue
        text = open(fp, encoding='utf-8').read()
        if not VERSION_PAT.search(text):
            print('  跳过（页面里没有版本号标记）: %s' % name)
            continue
        new_text = VERSION_PAT.sub(lambda mm: '%s%s%s' % (mm.group(1), new, mm.group(5)), text, count=1)
        raw = open(fp, 'rb').read()
        bom = raw.startswith(b'\xef\xbb\xbf')
        open(fp, 'wb').write(new_text.encode('utf-8-sig' if bom else 'utf-8'))
        touched.append(name)
    print('%s → %s（%s）' % (cur, new, '、'.join(touched)))
    return new


# ======================================================================
# 5) 上传 R2（纯 HTTP，不需要装任何客户端）
# ======================================================================
def _secrets():
    """凭据来源：环境变量优先，其次 _r2_secret.py（本地文件，不进仓库）。"""
    env = dict(os.environ)
    fp = os.path.join(ROOT, '_r2_secret.py')
    if os.path.isfile(fp):
        ns = {}
        try:
            exec(open(fp, encoding='utf-8').read(), ns)
            for k, v in ns.items():
                if k.isupper() and isinstance(v, str) and v.strip():
                    env.setdefault(k, v.strip())
        except Exception as e:
            print('读 _r2_secret.py 出错: %s' % e)
    return env


def _pick_mode(env):
    if UPLOAD_MODE in ('worker', 's3', 'api'):
        return UPLOAD_MODE
    if env.get(ENV_WORKER_KEY):
        return 'worker'
    # s3 优先于 api：分片上传能绕开家宽单请求 ~20MB 超时的坑
    if env.get(ENV_S3_KEY) and env.get(ENV_S3_SECRET) and env.get(ENV_ACCOUNT_ID):
        return 's3'
    if env.get(ENV_API_TOKEN) and env.get(ENV_ACCOUNT_ID):
        return 'api'
    return ''


def _upload_worker(session, env, key, path, dry):
    """POST 到站点 Worker 的上传路由：凭据全在服务端，本地只有 key（和记录页同一套）。"""
    with open(path, 'rb') as fh:
        body = fh.read()
    if dry:
        print('  [dry] POST %s  %-34s %6.2f MB' % (UPLOAD_WORKER_URL, key, len(body) / 1048576))
        return True
    r = session.post(UPLOAD_WORKER_URL,
                     headers={'X-Records-Key': env[ENV_WORKER_KEY],
                              'X-Object-Key': key,
                              'Content-Type': 'video/mp4'},
                     data=body, timeout=(15, 600))
    if r.status_code not in (200, 201, 204):
        print('  %-34s 失败 %s %s' % (key, r.status_code, (r.text or '')[:120]))
        return False
    print('  %-34s OK   %6.2f MB' % (key, len(body) / 1048576))
    return True


def _md5(path):
    """整文件 md5（R2 单段上传的 etag 就是它，用来判断远端内容是否已是最新）。"""
    h = hashlib.md5()
    with open(path, 'rb') as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def _api_list(session, env, prefix):
    """列出桶里某前缀下的对象 -> {key: (size, etag)}，etag 就是单段上传内容的 md5。"""
    url = ('https://api.cloudflare.com/client/v4/accounts/%s/r2/buckets/%s/objects'
           % (env[ENV_ACCOUNT_ID], R2_BUCKET))
    h = {'Authorization': 'Bearer ' + env[ENV_API_TOKEN]}
    out, cursor = {}, None
    while True:
        params = {'prefix': prefix + '/', 'per_page': 1000}
        if cursor:
            params['cursor'] = cursor
        r = session.get(url, headers=h, params=params, timeout=60)
        if r.status_code != 200:
            print('列对象失败 %s: %s' % (r.status_code, (r.text or '')[:160]))
            return None
        d = r.json()
        for o in d.get('result') or []:
            out[o.get('key')] = (o.get('size') or 0, (o.get('etag') or '').strip('"'))
        cursor = (d.get('result_info') or {}).get('cursor')
        if not d.get('result') or not cursor:
            break
    return out


def _upload_api(session, env, key, path):
    """直传 Cloudflare REST API 写 R2：PUT /accounts/<id>/r2/buckets/<bucket>/objects/<key>。

    家宽上行 + Cloudflare 边缘偶尔会写超时，所以单个文件重试 3 次、逐次退避；
    R2 的 PUT 是原子的，失败重传不会留下半个对象。
    """
    url = ('https://api.cloudflare.com/client/v4/accounts/%s/r2/buckets/%s/objects/%s'
           % (env[ENV_ACCOUNT_ID], R2_BUCKET, key))
    with open(path, 'rb') as fh:
        body = fh.read()
    last = ''
    for attempt in range(5):
        try:
            r = session.put(url,
                            headers={'Authorization': 'Bearer ' + env[ENV_API_TOKEN],
                                     'Content-Type': 'video/mp4'},
                            data=body, timeout=(20, 900))
            if r.status_code in (200, 201):
                print('  %-34s OK   %6.2f MB%s'
                      % (key, len(body) / 1048576, '' if attempt == 0 else '（重试%d次）' % attempt))
                return True
            last = '%s %s' % (r.status_code, (r.text or '')[:120])
            if 400 <= r.status_code < 500:      # 鉴权/参数错，重试没用
                break
        except Exception as e:                  # 连接被重置、写超时等
            last = '%s: %s' % (type(e).__name__, str(e)[:100])
        time.sleep(5 * (2 ** attempt))          # 5/10/20/40 秒退避，家宽上行容易抖
    print('  %-34s 失败 %s' % (key, last))
    return False


# ---------------- S3 分片上传（SigV4，纯 Python，无需任何客户端） ----------------
def _aws_sign(key, msg):
    return hmac.new(key, msg.encode('utf-8'), hashlib.sha256).digest()


def _aws_sigkey(secret, datestamp, region, service):
    k = _aws_sign(('AWS4' + secret).encode('utf-8'), datestamp)
    k = _aws_sign(k, region)
    k = _aws_sign(k, service)
    return _aws_sign(k, 'aws4_request')


def _aws_enc(s):
    return urllib.parse.quote(s, safe='-_.~')


def _s3_request(session, env, method, path, query, body, headers=None):
    """构造并发送一个 SigV4 签名的 S3 请求。

    path  形如 /<bucket>/<key>；query 是 {name: value}，value 为 None 表示裸键（如 uploads）。
    body  bytes 或 b''（HEAD/空体用 b''）。
    """
    host = '%s.r2.cloudflarestorage.com' % env[ENV_ACCOUNT_ID]
    payload = body if body is not None else b''
    payload_hash = hashlib.sha256(payload).hexdigest()

    qitems = []
    for k in sorted(query):
        v = query[k]
        qitems.append(_aws_enc(k) if v is None else '%s=%s' % (_aws_enc(k), _aws_enc(str(v))))
    canonical_query = '&'.join(qitems)

    hdrs = {'host': host, 'x-amz-content-sha256': payload_hash,
            'x-amz-date': datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}
    for k, v in (headers or {}).items():
        hdrs[k.lower()] = v
    signed_names = ';'.join(sorted(hdrs))
    canonical_headers = ''.join('%s:%s\n' % (k, hdrs[k].strip()) for k in sorted(hdrs))

    now = datetime.now(timezone.utc)
    datestamp = now.strftime('%Y%m%d')
    scope = '%s/%s/%s/aws4_request' % (datestamp, S3_REGION, S3_SERVICE)
    canonical_request = '\n'.join([method, _aws_enc(path), canonical_query,
                                   canonical_headers, signed_names, payload_hash])
    string_to_sign = '\n'.join(['AWS4-HMAC-SHA256', hdrs['x-amz-date'], scope,
                                hashlib.sha256(canonical_request.encode('utf-8')).hexdigest()])
    sig = hmac.new(_aws_sigkey(env[ENV_S3_SECRET], datestamp, S3_REGION, S3_SERVICE),
                   string_to_sign.encode('utf-8'), hashlib.sha256).hexdigest()
    hdrs['authorization'] = ('AWS4-HMAC-SHA256 Credential=%s/%s, SignedHeaders=%s, Signature=%s'
                             % (env[ENV_S3_KEY], scope, signed_names, sig))

    url = 'https://%s%s' % (host, path)
    if canonical_query:
        url += '?' + canonical_query
    return session.request(method, url, headers=hdrs, data=body, timeout=(20, 300))


def _s3_head(session, env, key):
    """HEAD 对象，返回 (size, etag)；不存在返回 (None, None)。"""
    r = _s3_request(session, env, 'HEAD', '/%s/%s' % (R2_BUCKET, key), {}, b'')
    if r.status_code in (200, 201):
        return int(r.headers.get('Content-Length') or 0), (r.headers.get('ETag') or '').strip('"')
    return None, None


def _s3_multipart(session, env, key, path):
    """S3 分片上传一个文件：8MB 一块，每块独立重试，彻底绕开单请求超时。"""
    objpath = '/%s/%s' % (R2_BUCKET, key)
    size = os.path.getsize(path)

    # 1) 初始化
    r = _s3_request(session, env, 'POST', objpath, {'uploads': None}, b'',
                    {'content-type': 'video/mp4'})
    if r.status_code not in (200, 201):
        print('  %-34s 初始化分片失败 %s %s' % (key, r.status_code, (r.text or '')[:140]))
        return False
    m = re.search(r'<UploadId>([^<]+)</UploadId>', r.text)
    if not m:
        print('  %-34s 初始化分片失败：响应里没有 UploadId' % key)
        return False
    upload_id = m.group(1)

    with open(path, 'rb') as fh:
        data = fh.read()
    n = max(1, (len(data) + S3_CHUNK - 1) // S3_CHUNK)
    parts = []
    for i in range(n):
        chunk = data[i * S3_CHUNK:(i + 1) * S3_CHUNK]
        pn = i + 1
        etag = None
        for attempt in range(6):
            try:
                rr = _s3_request(session, env, 'PUT', objpath,
                                 {'partNumber': pn, 'uploadId': upload_id}, chunk)
                if rr.status_code in (200, 201):
                    etag = rr.headers.get('ETag', '')
                    break
            except Exception:
                pass
            time.sleep(2 * (attempt + 1))
        if etag is None:
            print('  %-34s 分片 %d/%d 失败，放弃' % (key, pn, n))
            return False
        parts.append((pn, etag))

    xml = '<CompleteMultipartUpload>' + ''.join(
        '<Part><PartNumber>%d</PartNumber><ETag>%s</ETag></Part>' % (pn, et)
        for pn, et in parts) + '</CompleteMultipartUpload>'
    r = _s3_request(session, env, 'POST', objpath, {'uploadId': upload_id},
                    xml.encode('utf-8'), {'content-type': 'application/xml'})
    if r.status_code not in (200, 201):
        print('  %-34s 合并分片失败 %s %s' % (key, r.status_code, (r.text or '')[:160]))
        return False
    print('  %-34s OK   %6.2f MB（分片 %d）' % (key, size / 1048576, n))
    return True


def upload(dry=False, only=None, jobs=4, force=False, proxy=None):
    """5) 把 vid/*.mp4 传到 Cloudflare R2（纯 HTTP，不装客户端）。

    ?v= 用的是本地文件 md5，只有「R2 上的字节 == 本地文件」时才成立，
    所以顺序是 转码 -> 上传 -> 打号(stamp) -> 版本号 -> push。
    api 模式会先按 etag（内容 md5）比对，内容一样的直接跳过，只传变化的。
    """
    try:
        import requests
    except ImportError:
        print('需要 requests（pip install requests）')
        return 1

    env = _secrets()
    mode = _pick_mode(env)
    if not mode:
        print('没有上传凭据。三选一：\n'
              '  A. 站点 Worker 加一条上传路由（它已经绑了 R2），然后把 key 放进来：\n'
              '       setx %s "<记录页那个 X-Records-Key>"\n'
              '  B. 推荐：R2 面板 -> Manage R2 API Tokens 建一对 S3 密钥（Object Read & Write），\n'
              '       我走分片上传，家宽再抖也稳。填进 _r2_secret.py：\n'
              '       %s = "<Access Key ID>"   %s = "<Secret>"   %s = "<账号ID>"\n'
              '  C. 直接给 Cloudflare API 写 R2（整块 PUT，大文件容易超时）：\n'
              '       %s = "<账号ID>"   %s = "<R2 写权限的 API Token>"\n'
              '  也可以写进 _r2_secret.py（已在 .gitignore 里，不进仓库）。'
              % (ENV_WORKER_KEY, ENV_S3_KEY, ENV_S3_SECRET, ENV_ACCOUNT_ID,
                 ENV_ACCOUNT_ID, ENV_API_TOKEN))
        return 1

    files = sorted(glob.glob(os.path.join(VID, '*.mp4')))
    if only:
        files = [f for f in files if os.path.splitext(os.path.basename(f))[0] in only]

    session = requests.Session()
    # requests 默认会读 Windows 系统代理（本机 10808 时好时坏，走它上传容易写超时），
    # 所以默认直连；要跟随系统代理就把 UPLOAD_PROXY 设成 'system'，要指定就写 URL。
    up = UPLOAD_PROXY if proxy is None else proxy
    session.trust_env = (up == 'system')
    if up and up != 'system':
        session.proxies = {'http': up, 'https': up}
    todo = []
    skipped = 0

    if not force:
        if mode == 'api':
            remote = _api_list(session, env, UPLOAD_PREFIX)
            if remote is None:
                return 1
            for f in files:
                key = '%s/%s' % (UPLOAD_PREFIX, os.path.basename(f))
                size, etag = remote.get(key, (0, ''))
                if size == os.path.getsize(f) and etag and etag == _md5(f):
                    skipped += 1
                    continue
                todo.append(f)
        elif mode == 's3':
            # 只跳「体积一致且 etag==本地 md5」的对象（= 单段上传、内容肯定一致）。
            # 分片上传的对象 etag 带 -N 后缀，这里不识别为相同，会重传——安全优先。
            for f in files:
                key = '%s/%s' % (UPLOAD_PREFIX, os.path.basename(f))
                size, etag = _s3_head(session, env, key)
                if size == os.path.getsize(f) and etag and etag == _md5(f):
                    skipped += 1
                    continue
                todo.append(f)
        else:
            todo = list(files)
    else:
        todo = list(files)

    total = sum(os.path.getsize(f) for f in todo)
    print('R2 桶 %s/%s（模式 %s%s）：待传 %d 个 / %.1f MB，内容未变的跳过 %d 个'
          % (R2_BUCKET, UPLOAD_PREFIX, mode, '，dry-run' if dry else '',
             len(todo), total / 1048576, skipped))

    if dry:
        for f in todo:
            print('  [dry] %-34s %6.2f MB' % ('%s/%s' % (UPLOAD_PREFIX, os.path.basename(f)),
                                             os.path.getsize(f) / 1048576))
        return 0

    ok = fail = 0
    done_bytes = [0]
    lock = threading.Lock()

    def one(f):
        key = '%s/%s' % (UPLOAD_PREFIX, os.path.basename(f))
        try:
            if mode == 'worker':
                good = _upload_worker(session, env, key, f, False)
            elif mode == 's3':
                good = _s3_multipart(session, env, key, f)
            else:
                good = _upload_api(session, env, key, f)
        except Exception as e:                  # 单个文件出错不能拖垮整批
            print('  %-34s 异常 %s: %s' % (key, type(e).__name__, str(e)[:100]))
            good = False
        with lock:
            if good:
                done_bytes[0] += os.path.getsize(f)
        return good

    with futures.ThreadPoolExecutor(max_workers=max(1, jobs)) as pool:
        for good in pool.map(one, todo):
            if good:
                ok += 1
            else:
                fail += 1
            if (ok + fail) % 5 == 0 or (ok + fail) == len(todo):
                print('  进度 %d/%d，已传 %.0f/%.0f MB'
                      % (ok + fail, len(todo), done_bytes[0] / 1048576, total / 1048576))

    print('完成: 成功 %d，失败 %d，跳过 %d' % (ok, fail, skipped))
    if fail:
        print('重跑一次会只补失败的那些（etag 比对会自动跳过已成功的）')
        return 1
    print('接着跑 python _workflow.py stamp && python _workflow.py push "..."')
    return 0


# ======================================================================
# 6) 发布
# ======================================================================
def git(*args, check=False):
    return run(['git'] + list(args), check=check)


def status():
    p = profile()
    print('画质策略: %s  %s' % (QUALITY, {k: p[k] for k in p if k in
                                       ('mode', 'crf', 'preset', 'max_w', 'max_h', 'size_ratio')}))
    print('站点版本: %s' % read_version())
    mp4 = glob.glob(os.path.join(VID, '*.mp4'))
    no_poster = [os.path.basename(x) for x in mp4
                 if not os.path.isfile(x[:-4] + '.jpg')]
    print('本地视频: %d 条，缺封面 %d 条%s' % (len(mp4), len(no_poster),
                                        ('（%s…）' % ', '.join(no_poster[:5])) if no_poster else ''))
    dirty = [l for l in (git('status', '--porcelain').stdout or '').splitlines() if l.strip()]
    print('待提交: %d 个文件' % len(dirty))
    for l in dirty[:10]:
        print('  ' + l)
    return 0


def push(msg):
    """5) 提交并推送。代理挂掉时 git 会死等 300 秒，这里自动改直连重试一次。"""
    git('add', '-A')
    r = git('commit', '-m', msg)
    if r.returncode != 0 and 'nothing to commit' not in (r.stdout or ''):
        print((r.stdout or '') + (r.stderr or ''))
        return 1
    print((r.stdout or '').strip())
    remotes = (git('remote').stdout or '').split()
    remote = 'origin' if 'origin' in remotes else (remotes[0] if remotes else 'origin')
    r = git('push', remote, 'HEAD')
    if r.returncode != 0:
        print('  推送失败，去掉代理配置（http.proxy）改直连重试 …')
        r = run(['git', '-c', 'http.proxy=', '-c', 'https.proxy=', 'push', remote, 'HEAD'])
        if r.returncode != 0:
            print((r.stderr or '').strip())
            return 1
    print(((r.stdout or '') + (r.stderr or '')).strip())
    return 0


def release(only=None, name=None):
    """转码 + 封面 + 打号 + 版本号 一条龙，不提交、不上传。"""
    media(only, name)
    posters()
    stamp()
    bump()
    print('本地准备完毕。剩下两步: python _workflow.py upload  →  python _workflow.py push "提交说明"')
    return 0


# ======================================================================
# CLI
# ======================================================================
def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    opts = dict(a[2:].split('=', 1) if '=' in a else (a[2:], True)
                for a in argv if a.startswith('--'))
    name = opts.get('profile') if isinstance(opts.get('profile'), str) else None
    cmd = args[0] if args else 'status'

    if cmd == 'status':
        return status()
    if cmd == 'media':
        media(args[1:], name)
        return 0
    if cmd == 'posters':
        posters()
        return 0
    if cmd == 'stamp':
        stamp()
        return 0
    if cmd == 'bump':
        bump(show='show' in opts)
        return 0
    if cmd == 'upload':
        return upload(dry='dry-run' in opts, only=set(args[1:]) or None,
                      jobs=int(opts.get('jobs')) if str(opts.get('jobs', '')).isdigit() else 1,
                      force='force' in opts,
                      proxy=opts.get('proxy') if isinstance(opts.get('proxy'), str) else None)
    if cmd == 'release':
        return release(args[1:], name)
    if cmd == 'push':
        if len(args) < 2:
            print('用法: python _workflow.py push "提交说明"')
            return 1
        return push(args[1])
    if cmd in ('-h', 'help'):
        print(__doc__)
        return 0
    print(__doc__)
    return 1


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
