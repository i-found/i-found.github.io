# 项目约定（任何改动前先读这里）

本仓库是 `meimei.qzz.io` 的静态站点，影片播放页是 `video.html`，视频源全部存放在 Cloudflare R2，
经 Worker（`D:\_hls\hls-proxy.new.js`）的 `/n1/` 前缀读取；账号 A 桶里没有的，由 Worker 中继到
账号 B 的 `hls-r2b` 再读账号 B 的桶。**nodaroo 已弃用，instabox / Replicas 仅作历史备份。**

---

## ⚠️ 铁律：处理任何 HLS 视频之前，必须先读

**`docs/HLS-WORKFLOW.md`**

这是唯一权威流程。不要凭经验直接切片、转码或上传，历史上每一次返工都是跳过它导致的。

---

## 四条不可违反的前提

1. **先取证，再动手**
   拿到任何片源，第一件事是 `ffprobe` 查编码，不是切片：

   ```bash
   ffprobe -v error -select_streams v:0 \
     -show_entries stream=codec_name,profile,width,height,pix_fmt \
     -of default=nw=1 seg_0000.ts
   ```

   - `h264` → 不转码，直接切 ts
   - **非 h264（h265/hevc、av1、vp9、mpeg2、vc1…）→ 一律转 H.264**，命令见工作流第 6.3 节
   - ❌ 不要再走"HEVC remux 成 fMP4 追求无损"那条路

2. **能 remux 就不转码**
   HEVC 只要客户端支持，一律 `-c copy` 封成 fMP4，画质 100% 保留，耗时几十秒。
   转码只在浏览器确实解不了时才做，且必须 `-copyts`、`crf ≤ 21`。

3. **发布前必须确认对象真的进了桶**
   Cloudflare 会缓存一年，线上返回 200 不代表桶里有文件。
   上传后必须按 key 确认 R2 里的对象存在且字节数一致（比较 `size`），
   再用 Worker 域名验证 m3u8 / 首段 / 末段 / `Range` 206 四项，最后才改前端。
4. **R2 免费额度是 10 GB / 账号，账号 A 必须 < 9.9 GB**
   账号 A 现约 9.8934 GB，余量只剩约 6 MB。新片放不下就进账号 B，不要硬塞。
   上传并发只能是 3，超过会触发 `429 / 10429`。

---

## 目录速查

| 路径 | 作用 |
|---|---|
| `video.html` | 播放页，片源地址在 `MOVIES` 数组里 |
| `docs/HLS-WORKFLOW.md` | **HLS 处理完整流程（必读）** |
| `D:\_hls\hls-proxy.new.js` | Cloudflare Worker（账号 A），`/n1/` → 账号 A 桶 → 中继账号 B |
| `D:\_hls\hls-r2b.js` | 账号 B 的中继 Worker，只读账号 B 的桶 `vid`（绑定名 `BUCKET`） |
| `worker/`（本仓库） | 上面两个 Worker 源码的 git 镜像，**逐字节一致**，仅作版本留档 |
| `D:\_hls\deploy2.py` | Worker 部署脚本 |
| `D:\_hls\migrate_r2.py` | 上传到账号 A 桶（断点续传，并发 3） |
| `D:\_hls\migrate_r2_b.py` | 上传到账号 B 桶（同上） |
| `D:\_hls\remux.py` | HEVC → fMP4 无损重封装 |
| `D:\_hls\make_m3u8.py` | 按真实段时长重建索引 |

### 音乐卡片（和上面的 HLS 流程无关，别混）

- 主页卡片：`index.html` 里的 `bookmark3` 块 + `main.js` 的 `mePlayerNN({target:'.musicN'})`，
  同一首歌要成对配两条（卡片 `.musicN`、详情 `.detailMusicN`），详情按钮靠文件名去找主播放器。
- 音频：`https://media.meimei.qzz.io/Albums/others/<名字>.mp3|m4a`（音乐桶，用 `python _r2_put.py <仓库内路径>` 上传，
  本地文件放仓库里但被 `.gitignore` 排除）。
- MV 视频：R2 账号 B 的桶（key `mv/<名字>.mp4`），经 `https://video.roci.qzz.io/n1/mv/<名字>.mp4` 播放；
  上传用 `D:\_hls\migrate_r2_b.py` 的 `put()`，务必先 `-c copy -movflags +faststart` 重封装。
- 《First Love》这类带 MV 的卡片，**MV 只作全屏动态壁纸**：在 `index.html` 的 `MV_WALLPAPER` 里登记
  （`isMv:true`），点封面的全屏按钮进屏保后由 `screensaverVideo` 静音循环播放，并按正在响的 `<audio>`
  对齐进度（`syncMvWallpaper`）。**不要在详情页里另插一个 `<video>`**——详情小图永远是静态封面。
  歌词走 `js/first-love-lrc.js` → `js/detail-lyric.js` 的 LRC 字典，只认正在出声的 audio。
- 新增卡片后要跑 `python _stamp_version.py` 补 `?v=`，并升 `index.html` 的 `siteVersion`。
| `D:\_hls\up2.ps1` | 分片并发上传到 instabox（历史备用） |

Worker 改动的正确姿势：先改 `D:\_hls\` 里的文件 → 部署 → 验证 → 再原样复制到 `worker/` 提交。
`worker/` 只是镜像，**不要在这里直接改**，否则会和线上实际部署的代码脱节。

---

## 发布检查清单

```
[ ] ffprobe 确认编码，选对路线
[ ] 本地验证：init.mp4 存在、codec_tag=hvc1、段数正确
[ ] 本地验证：总时长误差 < 1%，0 秒与中段各解码 20 秒无报错
[ ] 选桶：新片字节数 + 9.8934 GB ≤ 9.9 GB 才放账号 A，否则放账号 B
[ ] 上传：先分片，最后 index.m3u8（并发 3，断点续传脚本）
[ ] 对象核对：R2 里 key 存在，size 与本地逐个一致
[ ] 线上验证：Worker 域名下 m3u8 / 首段 / 末段 全部 200，Range 返回 206
[ ] 放账号 B 的片额外确认：A 桶未命中但中继返回 200
[ ] 改前端 src（内容变了就升 ?v=N）
[ ] 提示用户 Ctrl+F5
```
