# InstaBox 机器生命周期与唤醒机制（备忘）

> 目的：搞清楚 instabox 机器到底是"到点自动唤醒"还是"有请求就起来"，避免再靠定时保活把机器跑进 cooldown。
>
> 来源：instabox 官方文档 Lifecycle / Auto-pause and max-run / Ports 三页（2026-12 查阅）。
>
> 适用：`video.roci.qzz.io` 四部电影（`/r4/`、`/r5/` 路由）所在的两台 instabox 机器。

---

## 0. 一句话原则

**机器是"使用即唤醒"，不是"到点自动唤醒"。**

但有个关键前提：只有**空闲自动挂起（auto-pause）**的机器才"访问即唤醒"；**max-run 到点**挂起的机器会进 **cooldown**，期间怎么访问、怎么 start/resume 都唤不醒，只能等冷却结束。

文档原文：

> "A machine that paused **itself** when idle **wakes on use**."

instabox 文档里**没有任何定时/计划唤醒（scheduled wake、cron wake）的机制**。

---

## 1. 状态机

| 状态 | 内存与进程 | 文件（root disk / `/data`） | 计 runtime 费用 |
|---|---|---|---|
| **Running** | 保留 | 保留 | 是 |
| **Paused**（含空闲自动挂起） | 保留 | 保留 | 否 |
| **Stopped** | **已丢失** | 保留 | 否 |
| **Deleted** | 丢失 | **丢失** | 否 |

- `Paused → resume`：理论上接着上次内存/进程继续；恢复失败则降级为"带文件冷启动"。
- `Stopped → start`：全新引导，进程全新，会执行 boot hooks。
- `cooldown` 不是一个独立状态，而是 max-run 挂起后的一段"强制休息期"。

---

## 2. 什么会唤醒机器

| 操作 | 是否唤醒 |
|---|---|
| 访问**公网端口 URL**（如 `https://8081-xxx.instabox.tech/...`） | **会**，请求会等恢复完成 |
| 恢复中还没好 | 返回 `503 Sandbox is waking up` + `Retry-After` |
| 裸 TCP 连公网端口 | 会，最多等 45 秒 |
| `exec` / `ps` / 文件读写 | 会 |
| SSH（含证书申请） | 会 |
| `instabox wake` | 会（但对手动停机的机器无效） |
| MCP 工具 | 会 |
| 只读元数据（`get` / `ls` / `logs` / `history`） | **不唤醒** |
| **私有端口 + 无 token** | **不唤醒**，直接 `401` |
| **手动 pause/stop 的机器** | **不唤醒**，返回 `503 Sandbox offline`，必须 `resume`/`start`/`wake` |

> 只有 `autoSuspendedAt` 字段有值的"自挂起"机器才按需唤醒。手动停掉的机器，访问 URL 也不会自己起来。

---

## 3. 两种"挂起"必须分清

### 3.1 空闲自动挂起（auto-pause）

- 机器空闲一段时间后自动挂起，内存与进程保留。
- **没有 cooldown**。
- **访问公网端口 HTTP 请求即唤醒**，请求等待恢复后继续。
- "空闲"判定：没有 agent 在跑、无终端/SSH 流量、桌面无输入、CPU 无负载；**exec、读文件、端口请求、进行中的 task lease 都算忙碌**。
- 免费方案空闲时长固定、不可改；具体分钟数以控制台/`instabox get` 为准（文档抓取时数字缺失）。

### 3.2 max-run 到点挂起（会进 cooldown）

- `maxRunMinutes` 限制**单次连续运行**的最长时长，到点后**即使机器正忙也会被强制挂起**。
- 免费方案有 **cooldown**，且**连续触发会递增**：

| 连续第几次 max-run 挂起 | Cooldown |
|---|---|
| 第 1 次 | 5–20 分钟 |
| 第 2 次 | 60–75 分钟 |
| 第 3 次及以后 | 120–135 分钟 |

- cooldown 期间：`exec`、SSH、读文件、**公网 URL**、`wake`、`resume`、`start` **全部**返回 `409 machine_cooldown`，带 `Retry-After` 头、`retryAfterSeconds`、`cooldownUntil`。
- **手动 pause/stop 或改设置无法缩短已开始的 cooldown**。
- 递增计数归零条件：某次 run 以"不欠 cooldown"的方式结束（空闲挂起、手动 pause/stop），或新 run 在上次 cooldown 结束 ≥2 小时后才开始。
- 免费方案 max-run 会自动延长：距上限还剩 5 分钟时，统计**过去 30 分钟**实际使用时长——≥5 分钟 +120 分钟；1–4 分钟 +30 分钟；0 分钟不延长。计数口径：命令、文件访问、**端口请求**、桌面、终端/SSH、CPU ≥¼ vCPU 才算；activity lease 与 wake 调用不算。
- 安全检查触发的 lock 也算 cooldown，最长 24 小时。

---

## 4. 错误码速查

| 错误 | HTTP | 含义 | 处理 |
|---|---|---|---|
| `machine_cooldown` | 409 | 机器在 `cooldownUntil` 前强制休息，任何唤醒方式都被拒 | 读 `retryAfterSeconds` / `Retry-After`，到点重试；手动停机的改设置也缩不短 |
| `Sandbox is waking up` | 503 | 机器正在被唤醒 | 按 `Retry-After` 重试 |
| `Sandbox offline` | 503 | 机器被手动 pause/stop | 必须 `instabox resume` / `start` |
| `machine_not_running` | 409 | 机器 stopped/paused，请求需要它运行 | 先 start/resume；`wake=0` 的重连会故意不唤醒 |
| `max_run_disabled` | 409/400 | `maxRunMinutes=0` | 先改成非 0 再唤醒 |
| `restore_failed` | 500 | resume 失败，进程丢失、文件保留 | 改用 `instabox start` |
| `operation_conflict` | 409 | 同一台机器同时只能跑一个生命周期操作 | 等当前 operation 结束再试 |

---

## 5. 对本项目的落地结论

1. **不要用定时任务保活。** 定时 exec/端口请求会让机器一直跑，必然撞 `maxRunMinutes`，反而进 cooldown，而且连续触发 cooldown 越滚越长（120–135 分钟）。
2. **用户访问即唤醒。** 机器处于"空闲自动挂起"时，播放器访问 `/r4/`、`/r5/` → Worker 转发到 instabox 公网端口 → 机器自动唤醒 → nginx 起来后正常返回。
3. **Worker 不需要主动唤醒。** `/r4/`、`/r5/` 路由没有 `wake` 字段，遇到 409 直接透传，符合"平台自己恢复、Worker 不干预"的设计。
4. **当前星愿 / 你的婚礼返回 `409 machine_cooldown`**，说明是 max-run 到点进了 cooldown，不是空闲挂起，只能等冷却结束；情书 / 神话在线正常。
5. **机器恢复后服务要能自己起来。** 空闲挂起会保留内存与进程，nginx 一般还在；但若发生过 `restore_failed` 降级冷启动，需要机器自身保证 nginx 开机自启或由 boot hook 拉起。

---

## 6. 参考

- Lifecycle：https://instabox.sh/docs/machines/lifecycle
- Auto-pause and max-run：https://instabox.sh/docs/machines/auto-pause
- Public and private ports：https://instabox.sh/docs/access/ports
- Errors：https://instabox.sh/docs/errors
