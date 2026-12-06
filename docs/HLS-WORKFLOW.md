# HLS 视频入库工作流（i-found / meimei.qzz.io）

> 这份文档的目的：以后拿到任何一部片，按这个流程走一遍，**一次做对**，不要再出现"转完发现画质差 / 时间轴断 / 传完发现索引丢了"这类返工。

---

## 0. 一句话原则

**H.264 源 → 直接切 ts；H.265/HEVC 源 → 直接切 fMP4（不转码）；AV1/VP9/MPEG-2/VC-1 才转 H.264。**

> **2026-12-03 规则更正（实测推翻 12-02 的结论）**
>
> 用 Chrome 158（Windows 官方版）实测：情书 `x265 10bit` 源直接 `-c copy` 切 **fMP4**（`init.mp4` + `seg_*.m4s`），窗口模式、全屏、播放中字幕均正常显示，控制台无报错、无解码失败。
>
> 此前「HEVC 帧走 GPU overlay plane 会盖住自绘字幕」的结论**在当前 Chrome 上已不复现**，不再因为字幕问题把 HEVC 全量转码。
>
> 唯一硬红线：**HEVC 不能用 ts 封装**。Chrome 不支持 ts 容器里的 HEVC，会转圈/黑屏，必须用 fMP4：
>
> ```bash
> ffmpeg -i in.mp4 -c copy -f hls -hls_segment_type fmp4 -hls_time 10 \
>   -hls_playlist_type vod -hls_segment_filename "seg_%04d.m4s" \
>   -hls_fmp4_init_filename "init.mp4" "index.m3u8"
> ```
>
> 生成物必须是 `init.mp4` + `seg_*.m4s`，m3u8 里有 `#EXT-X-MAP:URI="init.mp4"`。**务必在输出目录内执行 ffmpeg**，否则 `init.mp4` 会写到当前工作目录。
>
> 兼容性：iOS Safari 支持 HEVC；Android 与旧版浏览器支持参差。自用场景直接 fMP4；面向杂设备可退回 H.264 转码。

---

## 1. 第一步：先看编码，再决定做什么

拿到片源，第一件事不是切片，是取证。

```bash
ffprobe -v error -select_streams v:0 \
  -show_entries stream=codec_name,profile,width,height,pix_fmt \
  -of default=nw=1 seg_0000.ts
```

输出示例：

```
codec_name=hevc
profile=Main 10        <-- 10bit，关键信息
width=1920
height=1080
pix_fmt=yuv420p10le
```

同时看音频：

```bash
ffprobe -v error -select_streams a:0 \
  -show_entries stream=codec_name,channels,sample_rate \
  -of default=nw=1 seg_0000.ts
```

把结果记下来，对照下面的决策表。

---

## 2. 决策表：什么该转，什么不该转

| 源编码 | 说明 | 处理方式 | 画质 |
|---|---|---|---|
| **h264 (avc1)** | 浏览器全支持，ts/mp4 都行 | **不转码**，直接切 ts 或保持原分片 | 无损 |
| **hevc (h265) 8bit** | Chrome 158 实测可播、字幕正常 | **直接切 fMP4**（`-c copy`，须 `init.mp4`） | 无损 |
| **hevc (h265) 10bit** | 同上，10bit 也能直接播 | **直接切 fMP4**（`-c copy`） | 无损 |
| **av1 / vp9** | 浏览器支持但 HLS 链路不稳 | **统一转 H.264** | 有损失 |
| **mpeg2video / vc1 / wmv** | 浏览器不支持 | **必须转 H.264** | 有损失 |
| **vc1 / rmvb / 老片** | 必须转 | 转 H.264 | 有损失 |
| 音频 **ac3 / dts / eac3** | 浏览器不支持 | 单独转 AAC，画面可 copy | 画面无损 |

**判断口诀（2026-12-03 起）：**

- 源是 **H.264** → 直接切 ts
- 源是 **H.265/HEVC** → **直接切 fMP4**（不转码），见第 4 节
- 源是 **AV1 / VP9 / MPEG-2 / VC-1** → 转 H.264，见第 6 节
- HEVC **不能**切 ts（Chrome 不支持 ts 容器里的 HEVC）

---

## 3. 第二步：HEVC 直接切 fMP4

> **2026-12-03 更正**：此前"HEVC 一律转码"的结论已被实测推翻（见第 0 节）。HEVC 走 fMP4 可直接播放，自绘字幕正常，无需转码。

只需记住三点：

1. 必须 **fMP4**（`-hls_segment_type fmp4`），不能 ts
2. 必须有 `init.mp4`（`-hls_fmp4_init_filename init.mp4`，且要在输出目录内执行 ffmpeg）
3. m3u8 里要有 `#EXT-X-MAP:URI="init.mp4"`

直接进第 4 节执行，不需要转码，也不需要 `isTypeSupported` 探测。

---

## 4. HEVC → fMP4 无损切片（现用方案）

### 4.1 如果源是分片，先拼成一个文件

```bash
# list.txt 内容：每个 ts 一行，顺序必须正确
for f in $(ls seg_*.ts | sort); do echo "file '$PWD/$f'"; done > list.txt
```

### 4.2 remux 命令（今天验证过的完整版）

```bash
ffmpeg -hide_banner -loglevel error -y \
  -f concat -safe 0 -i list.txt \
  -c copy -tag:v hvc1 -bsf:a aac_adtstoasc \
  -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_segment_type fmp4 \
  -hls_fmp4_init_filename /绝对路径/init.mp4 \
  -hls_segment_filename "/绝对路径/seg_%04d.m4s" \
  /绝对路径/index.m3u8
```

### 4.3 四个必须注意的坑（都踩过）

| 坑 | 现象 | 解法 |
|---|---|---|
| 少了 `-bsf:a aac_adtstoasc` | `Malformed AAC bitstream detected`，直接失败 | 必须加，AAC 从 ADTS 转 ASC |
| 没加 `-tag:v hvc1` | ffmpeg 默认写 `hev1` | **Chrome 158 实测 `hev1` 也能播**；若遇黑屏再补 `-tag:v hvc1` |
| `-hls_fmp4_init_filename` 用相对路径 | **init.mp4 生成到当前工作目录**，输出目录里没有，播放器 404 | **先 `cd` 到输出目录再执行 ffmpeg**（推荐），或改用绝对路径 |
| init 用绝对路径后 | m3u8 里 `EXT-X-MAP:URI` 写成绝对路径，线上 404 | 改回相对 `init.mp4`，或直接用"输出目录内执行"的做法 |

修 m3u8 的这一行（Python）：

```python
import re
body = open(m3, encoding='utf-8').read()
body = re.sub(r'(#EXT-X-MAP:URI=")[^"]+(")', r'\1init.mp4\2', body)
open(m3, 'w', encoding='utf-8', newline='\n').write(body)
```

### 4.4 验证（不验证不许上传）

```bash
# init 段必须存在且标记正确
ls -l init.mp4
ffprobe -v error -show_entries stream=codec_name,codec_tag_string \
  -of default=nw=1 init.mp4
# 期望：codec_name=hevc / codec_tag_string=hvc1 / codec_name=aac / codec_tag_string=mp4a

# 索引头
head -7 index.m3u8
# 期望：EXT-X-VERSION:7 且 EXT-X-MAP:URI="init.mp4"（相对路径）

# 分片数
ls seg_*.m4s | wc -l
```

参考量级：星愿 559 段 ts → **873 个 m4s + init.mp4 + index.m3u8**，耗时 **42 秒**，总体积 1.45 GB。

---

## 5. H.264 源怎么处理（最省事的情况）

### 5.1 已经是 HLS 分片（ts）

**什么都不用做**，直接上传，用原 `index.m3u8`。

唯一要做的是**核对 m3u8 与分片是否匹配**：

```bash
# m3u8 里声明的段数
grep -c '\.ts' index.m3u8
# 实际文件数
ls *.ts | wc -l
# 两者必须相等，且末段文件名也要对得上
tail -3 index.m3u8
```

### 5.2 是整片 mp4/mkv

**不转码**，直接切 HLS（`-c copy`）：

```bash
ffmpeg -hide_banner -y -i input.mp4 \
  -c copy -bsf:a aac_adtstoasc \
  -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_segment_filename "seg_%04d.ts" \
  index.m3u8
```

- 画面零损失，只是重新封装
- `-hls_time 6` 建议 6 秒，切太碎请求数多，切太大首帧慢
- 如果源是 mp4 且音频是 AAC，`-bsf:a aac_adtstoasc` 依然要加

### 5.3 H.264 但音频是 AC3/DTS

```bash
# 画面 copy，只转音频
ffmpeg -y -i input.mp4 \
  -c:v copy -c:a aac -b:a 192k -ac 2 \
  -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_segment_filename "seg_%04d.ts" index.m3u8
```

---

## 6. 必须转码时的画质参数（不要为了快降质）

### 6.1 铁律

> **crf 是画质的唯一开关。宁可等，也不要调高 crf。**
> `ultrafast + crf32` 出来的东西肉眼可见糊，等于白做；`veryfast + crf18` 才接近原片。

### 6.2 参数对照（1080p 实测）

| 参数 | 码率 | 速度 | 评价 |
|---|---|---|---|
| `-preset ultrafast -crf 32` | ≈1.6 Mbps | 4× 实时 | ❌ 画质差，别用（2026-12-02 返工的就是这个） |
| `-preset ultrafast -crf 20` | ≈6 Mbps | 4× 实时 | ⚠️ 速度快但体积大 |
| `-preset veryfast -crf 20` | ≈4-5 Mbps | 1.4× 实时 | ✅ 够用 |
| `-preset veryfast -crf 18` | ≈6-8 Mbps | 1.3× 实时 | ✅ **默认选这个** |
| `-preset medium -crf 18` | ≈6 Mbps | 0.6× 实时 | ✅ 最好，但慢一倍 |

### 6.3 推荐命令（从整片 mp4 一次性转，不要逐段）

```bash
ffmpeg -hide_banner -loglevel error -y \
  -i "原片.mp4" \
  -c:v libx264 -preset veryfast -crf 18 \
  -pix_fmt yuv420p \
  -force_key_frames "expr:gte(t,n_forced*6)" -sc_threshold 0 \
  -c:a copy \
  -f hls -hls_time 6 -hls_playlist_type vod \
  -hls_segment_filename "seg_%04d.ts" index.m3u8
```

**关键点：从整片一次转，不要逐段转。** 逐段转会引入 PTS 断裂（必须 `-copyts` 兜底）和 EXTINF 失真（必须重建索引），从整片转则时间轴天然连续、EXTINF 天然准确，省掉整个第 7 节的麻烦。

`-force_key_frames` 让关键帧严格每 6 秒一个，配合 `hls_time 6` 才能切出整齐等长的分片；不加则会按 x264 默认的关键帧间隔切，出现 3-12 秒不等的碎段。

### 6.4 硬件编码

先检查可用性，**不要假设能用**：

```bash
ffmpeg -hide_banner -encoders | grep -E 'nvenc|qsv|amf'
```

即使列出了也不一定能跑。实测这台机器（MX450 + i5-1135G7）：

```
h264_nvenc   → OpenEncodeSessionEx failed: no encode device
h264_qsv     → Error creating a MFX session: -9
```

结论：**一定要先拿单段试跑，成功再批量**，不要直接上全量。

---

## 7. 分片衔接与时间轴（今天最大的坑）

### 7.1 逐段转码必须 `-copyts`

**错误做法**：`ffmpeg -i seg_0100.ts -c:v libx264 ...`
**结果**：每段的 PTS 都从 0 重新开始

```
原始 seg_0100  首包 PTS = 1005.3      转码后 = 1.48
原始 seg_0101  首包 PTS = 1015.7      转码后 = 1.65
```

hls.js 拿到这种流，会认为所有分片都在 0 秒附近，**整片被识别成一段**，表现就是：

> 播放时长显示 0:12 / 0:12，一拖进度条就变成小分段

**正确做法**：加 `-copyts`，转码后 PTS 与原始完全一致（实测 1005.33 ✅）。

### 7.2 验证时间轴连续性

```bash
for i in 100 101; do
  ffprobe -v error -select_streams v:0 \
    -show_entries packet=pts_time -of csv=p=0 \
    -read_intervals '%+#1' seg_0$i.ts
done
```

判断标准：**相邻两段的首包 PTS 之差 ≈ 该段时长**（不是 0，也不该是别的值）。

### 7.3 EXTINF 必须与真实时长一致

即使 PTS 连续，如果 m3u8 的 `#EXTINF` 抄的是原片的值，而转码后每段实际时长变了，仍然会 seek 错位。

**必须按实际时长重新生成 m3u8**：

```python
import subprocess, glob, os
files = sorted(glob.glob('seg_*.ts'))
lines = ['#EXTM3U', '#EXT-X-VERSION:3']
durs = []
for f in files:
    out = subprocess.run(['ffprobe','-v','error','-show_entries','format=duration',
                          '-of','default=nw=1:nk=1', f], capture_output=True)
    durs.append(float(out.stdout.decode().strip() or 0))
lines.append('#EXT-X-TARGETDURATION:%d' % (round(max(durs)) + 1))
lines += ['#EXT-X-MEDIA-SEQUENCE:0', '#EXT-X-PLAYLIST-TYPE:VOD']
for f, d in zip(files, durs):
    lines += ['#EXTINF:%.6f,' % d, os.path.basename(f)]
lines.append('#EXT-X-ENDLIST')
open('index.m3u8','w',encoding='utf-8',newline='\n').write('\n'.join(lines)+'\n')
```

### 7.4 验证总时长（发布前必做）

```bash
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 index.m3u8
```

与源片对比：

- 误差 **< 1%** → 通过
- 差几分钟 → 有内容丢失，重做

再抽两处解码：

```bash
ffmpeg -v error -ss 0    -t 20 -i index.m3u8 -f null -   # 空输出=正常
ffmpeg -v error -ss 3000 -t 20 -i index.m3u8 -f null -   # 空输出=正常
```

**这一步做过，就不用等用户反馈"拖进度卡住"再返工。**

---

## 8. 分片标记规则（命名与版本）

| 项 | 规则 | 原因 |
|---|---|---|
| 分片名 | `seg_%04d.ts` / `seg_%04d.m4s`，从 0000 开始，零填充 | 字典序 = 播放序，避免 seg_10 排在 seg_2 前 |
| init 段 | 固定 `init.mp4`，m3u8 内用相对路径引用 | 绝对路径会在客户端 404 |
| 目录 | 一部片一个目录，目录名 = 片名 slug | 便于 Worker 前缀路由 |
| 目录版本 | 内容有实质变化时**换目录名或换 query 版本号** | Cloudflare 缓存不认源站更新 |
| m3u8 版本 | `?v=N`，每次发布递增 | 见第 9 节 |

**分片内部不需要任何"接续标记"** —— HLS 的连续性由 PTS + `#EXTINF` 保证，不靠文件名。
所以只要做到"PTS 连续 + EXTINF 准确"，分片之间自然无缝。

---

## 9. 缓存策略（别让旧内容挡住新内容）

当前 Worker 的规则：

| 资源 | Cache-Control | 后果 |
|---|---|---|
| `.ts` / `.m4s` | `public, max-age=31536000, immutable` | 一年不动，改内容必须换 URL |
| `.m3u8` | `public, max-age=300, no-transform` | 5 分钟刷新；`no-transform` 防 br 压缩损坏 |
| `.vtt` | `public, max-age=3600` | — |

**关键结论：**

1. 分片内容一旦上传，**Cloudflare 会缓存一年**。想更新内容，只能：
   - 换目录名（如 `love-letter` → `love-letter-fmp4`），或
   - 在 m3u8 里给每段加 query（`seg_0000.ts?v=5`）
2. `m3u8` 必须带 `no-transform`，否则会被 CF 压缩成 brotli，浏览器解码失败直接致命错误
3. 浏览器侧也可能缓存，发布后提示用户 `Ctrl+F5`

---

## 10. 发布流程（照抄即可）

```
① 判定编码        ffprobe → 走决策表（第 2 节）
② 选路线          H.264 → 直接传；HEVC → 测客户端 → remux 或转码
③ 生成 m3u8       按真实时长生成，分片加 ?v=N
④ 本地验证        init 存在 + codec_tag=hvc1 + 段数对 + 总时长误差<1% + 抽两处解码
⑤ 上传分片        先传分片，最后传 index.m3u8
⑥ 源站验证        直连机器域名（绕过 CF）确认每个文件真的存在
⑥.5 字节核对      【必做】远端 ls -l 与本地逐个比大小，任何一段不等就重传
                  python D:\_hls\verify_remote.py（改里面的 slug 与远端列表）
                  背景：2026-12-06 人间交差点 seg_0028.ts 被截断成 480KB，
                       续传脚本数错一个文件把它跳过了，播到该段即爆破音
⑦ 线上验证        m3u8 200 + 首段 200 + 末段 200 + 拖动到中段能播
⑧ 改前端 + 推送    src 指向新目录/新版本号
⑨ 用户强刷         Ctrl+F5
```

**第 ⑥ 步极其重要**：今天就是跳过了它，导致线上看着 200（其实是 CF 缓存），实际服务器上一个 `index.m3u8` 都没有，播到一半全挂。

源站直连格式：

```
机器1  https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech/hls/<dir>/<file>
机器2  https://8081-agrci27iqysoscycjk2kroljjm.instabox.tech/hls/<dir>/<file>
机器3  https://8081-agrcu3h45k3tpijtajll4ysnda.instabox.tech/hls/<dir>/<file>
```

上传用 `/_up/` 前缀（nginx 反代到 9001 的内部 PUT 服务）。

### 10.1 nodaroo 存储（2026-12 起，新片优先走这里）

50G、无流量限制的 Pterodactyl Nginx 容器，没有 instabox 的 `maxRunMinutes` 冷却，长期播放更稳。新片默认放这里，instabox 只做备用。

| 项 | 值 |
|---|---|
| SFTP | `nl1.nodaroo.fun:2022` |
| 用户名 | `free_1501589006574686310.c256893f`（后缀 = 服务器短 ID，**重建服务器后会变**） |
| 私钥 | `D:\_hls\.ssh\nodaroo_ed25519`（公钥挂在面板账号级，跨服务器通用，删服务器不失效） |
| 网站根 | `/webroot` |
| 片源目录 | `/webroot/hls/<slug>/` |
| 字幕 | `/webroot/<字幕名>.vtt` |
| 公网地址 | `http://nl1.nodaroo.fun:25770`（明文 HTTP，由 Worker 出 HTTPS） |
| Worker 前缀 | `/n1/` → `http://nl1.nodaroo.fun:25770`（已配好，**加新片不用改路由**） |

上传（3 路并行，脚本 `D:\_hls\upload_nl1.ps1`）：

```powershell
# 1) 先建目录（sftp 不自动建）
@('mkdir /webroot/hls','mkdir /webroot/hls/<slug>','exit') |
  Set-Content D:\_hls\.ssh\mk.txt -Encoding ASCII
sftp -i D:\_hls\.ssh\nodaroo_ed25519 -P 2022 -b D:\_hls\.ssh\mk.txt 用户名@nl1.nodaroo.fun

# 2) 3 路并行
0..2 | % { Start-Process powershell -ArgumentList '-NoProfile','-File','D:\_hls\upload_nl1.ps1','-Shard',"$_",'-Total','3' -WindowStyle Hidden }
```

前端两行：

```js
src: 'https://video.roci.qzz.io/n1/hls/<slug>/index.m3u8?v=1',
subFallback: 'https://video.roci.qzz.io/n1/<字幕名>.vtt',
```

校验（经 Worker）：

```bash
curl -H 'Referer: https://meimei.qzz.io/video' -o /dev/null -w '%{http_code}\n' \
  https://video.roci.qzz.io/n1/hls/<slug>/index.m3u8     # 期望 200
```

注意事项：

- 容器 `Offline` 时 nginx 不服务，需在面板点 **Start**；开机状态下可长期运行（除非故障）
- 50G 约可放 35 部 1080p（每部 1.3–1.5G）
- **Worker 实测能直连 `:25770`**，不要因"非标端口"误判去绕 Cloudflare Tunnel
- 上传播放路径与 instabox 的唯一区别就是前缀 `/n1/` + 目标目录 `/webroot/hls/`，切片参数、编码判定、校验规则完全不变

### 10.2 上传稳定性（2026-12-03 实测）

| 现象 | 原因 | 做法 |
|---|---|---|
| 多路并发 SFTP 在 1 分钟内全部 `Connection reset by peer` | nodaroo 的 Wings 拒绝并发 SFTP 连接 | **同时只开 1 个连接**，多部影片**串行**传 |
| 单路跑到 30–40 分钟报 `Broken pipe` | 长连接老化（NAT / 服务器超时） | 用**自动重试**：每轮先 `ls` 远端，只补缺失分片 |
| 上传日志显示 `files=0` 却"成功" | 上传脚本启动时切片还没跑完，扫到空目录 | **切片完成后再启动上传** |
| 新一轮上传写不进日志、进程秒退 | 上一轮 sftp 仍持有旧日志句柄 | 日志名带随机后缀 |

要点：

- 限速用 `sftp -l <kbps>`，单位是 **Kbit/s**（800KB/s ≈ `-l 6400`，500KB/s ≈ `-l 4000`）；单路限速本身稳定，断线是并发导致
- 只有本机上网被上传挤占时才需要限速；不限速单路约 1.2–1.4MB/s
- 实际速率通常达不到限速值（500KB/s 档实测约 400–470KB/s 封顶），属服务端 IO 限制
- 现成脚本：`D:\_hls\upload_generic.ps1`（单部单路，`-Slug` / `-Shard` / `-Total` / `-Limit`）、`D:\_hls\fix_retry.ps1`（补传，自动重试最多 15 轮）

---

## 11. Worker 路由表（新增片源要改这里）

文件：`D:\_hls\hls-proxy.new.js`

```js
var ORIGINS = [
  { prefix: "/r4/hls/love-letter-fmp4/", base: "https://8081-agrcu.../hls/love-letter-fmp4" },
  { prefix: "/r4/hls/love-letter-h264/", base: "https://8081-agrcu.../hls/love-letter-h264" },
  { prefix: "/r4/hls/the-myth/",          base: "https://8081-agrcu.../hls/the-myth" },
  { prefix: "/n1/",                       base: "http://nl1.nodaroo.fun:25770" },   // nodaroo 存储（新片优先）
  { prefix: "/r5/",                       base: "https://8081-agraf.../hls" },
  { prefix: "/r4/",                       base: "https://8081-agraf..." },
  ...
];
```

**匹配是从上到下第一个命中**，所以专用前缀必须排在通用前缀（`/r4/`）之前。

部署：`python D:\_hls\deploy2.py`

---

## 12. 今天踩过的坑汇总（速查）

| # | 坑 | 症状 | 根因 | 正确做法 |
|---|---|---|---|---|
| 1 | 没查编码就切片 | HEVC 直接播，Chrome 转圈无提示 | Chrome 不支持 ts 容器里的 HEVC | 先 ffprobe + 测 isTypeSupported |
| 2 | 逐段转码没加 `-copyts` | 总时长只有 12 秒，拖进度崩溃 | 每段 PTS 重置为 0 | 加 `-copyts` |
| 3 | EXTINF 抄原片 | seek 偏移、结尾提前结束 | 转码后段时长变化 | 按实际时长重建 m3u8 |
| 4 | `-hls_fmp4_init_filename` 用相对路径 | init.mp4 不生成，404 | ffmpeg 写到 cwd | 用绝对路径，再改回相对 URI |
| 5 | 少了 `-tag:v hvc1` | Chrome 黑屏 | ffmpeg 默认写 hev1 | 显式 `-tag:v hvc1` |
| 6 | 少了 `-bsf:a aac_adtstoasc` | remux 直接失败 | ADTS 头不兼容 mp4 | 必须加 |
| 7 | 用 `ultrafast + crf32` 赶速度 | 画质明显糊 | crf 太高 | 最低 crf20 + veryfast |
| 8 | 假设 GPU 编码可用 | 转码立刻失败 | NVENC/QSV 会话建不起来 | 先单段试跑 |
| 9 | 索引文件最后传但没验证 | 线上 200 但实际 404 | 200 来自 CF 缓存 | 发布前直连源站核对 |
| 10 | 改内容没换 URL | 播放器还是旧内容 | CF 缓存 immutable 一年 | 换目录名或加 `?v=N` |
| 11 | HEVC 走 remux fMP4 求无损 | 全屏时字幕消失，动鼠标才闪一下 | Chrome 用 MF 硬件 overlay plane，DOM 叠不上去 | **非 H.264 一律转码**，别走 remux |
| 12 | 想用原生 `<track>` 救字幕 | 字体变成系统黑体 | Chrome `::cue` 不支持 `@font-face` | 不要依赖 `::cue` 保字体 |
| 13 | 用 `transform` / `z-index` 治字幕消失 | 对 H.264 有效，对 HEVC 无效 | overlay plane 不受 CSS 影响 | 从编码层面解决（转 H.264） |
| 14 | 逐段转码 | 3 小时，且要手工重建索引 | 段数多、启动开销大 | 从整片 mp4 一次转 |

---

## 13. 一句话总结

> **H.264 不动它；非 H.264（H.265/HEVC、AV1、VP9…）一律转码，命令照第 6.3 节从整片一次转，crf18 + veryfast；不要走 remux 求无损，那条路字幕会在全屏时消失；发布前先直连源站核对文件、再验证总时长和 seek；改内容必换 URL。**
