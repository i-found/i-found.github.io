# 项目约定（任何改动前先读这里）

本仓库是 `meimei.qzz.io` 的静态站点，影片播放页是 `video.html`，视频源经 Cloudflare Worker
（`D:\_hls\hls-proxy.new.js`）转发到三台 instabox 沙箱。

---

## ⚠️ 铁律：处理任何 HLS 视频之前，必须先读

**`docs/HLS-WORKFLOW.md`**

这是唯一权威流程。不要凭经验直接切片、转码或上传，历史上每一次返工都是跳过它导致的。

---

## 三条不可违反的前提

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

3. **发布前必须直连源站核对**
   Cloudflare 会缓存一年，线上返回 200 不代表服务器上有文件。
   上传后必须用机器域名（`https://8081-xxx.instabox.tech/hls/...`）确认文件真实存在，
   再验证总时长误差 < 1%、抽两处解码无报错，最后才改前端。

---

## 目录速查

| 路径 | 作用 |
|---|---|
| `video.html` | 播放页，片源地址在 `MOVIES` 数组里 |
| `docs/HLS-WORKFLOW.md` | **HLS 处理完整流程（必读）** |
| `D:\_hls\hls-proxy.new.js` | Cloudflare Worker，路由与缓存策略 |
| `D:\_hls\deploy2.py` | Worker 部署脚本 |
| `D:\_hls\remux.py` | HEVC → fMP4 无损重封装 |
| `D:\_hls\make_m3u8.py` | 按真实段时长重建索引 |
| `D:\_hls\up2.ps1` | 分片并发上传（支持 `/_up/` 写入） |

---

## 发布检查清单

```
[ ] ffprobe 确认编码，选对路线
[ ] 本地验证：init.mp4 存在、codec_tag=hvc1、段数正确
[ ] 本地验证：总时长误差 < 1%，0 秒与中段各解码 20 秒无报错
[ ] 上传：先分片，最后 index.m3u8
[ ] 源站验证：直连机器域名，m3u8 / init / 首段 / 末段 全部 200
[ ] 线上验证：Worker 域名同四项
[ ] 改前端 src（内容变了就升 ?v=N）
[ ] 提示用户 Ctrl+F5
```
