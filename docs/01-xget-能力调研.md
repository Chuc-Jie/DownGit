# DownGit × xget 提速可行性调研（只调研，未改代码）

日期：2026-12-10 ｜ 浏览器时区 Asia/Shanghai ｜ 网络：本机（中国移动）

**结论先行：xget 能用、也值得自建，但它不是 DownGit 的主要提速杠杆。真正的瓶颈是「请求次数 + api.github.com 未认证限流」，不是单文件带宽；而你现在「整仓下载」用的 github.com/archive 在本机 5/5 全部失败，那一行才是最大 bug。**

---

## 1. DownGit 现有请求模型（源码定位）

仓库：`DownGit/DownGit.github.io`，纯静态 AngularJS，无构建、无后端。

| 场景 | 当前实现 | 代码位置 | 请求数 |
|---|---|---|---|
| 整个仓库 | `window.location = https://github.com/<o>/<r>/archive/<branch>.zip` | `app/home/down-git.js:153` | 1（浏览器直下） |
| 目录 | 递归 `api.github.com/repos/<o>/<r>/contents/<path>?ref=<br>` 列目录，再对每个文件取 `download_url` 逐个 `$http.get({responseType:'arraybuffer'})` | `app/home/down-git.js:32`、`:111`、`:128` | 每目录 1 次 API + 每文件 1 次 GET |
| 单文件 | 先 API 取 download_url，失败回退 `raw.githubusercontent.com` | `app/home/down-git.js:167` | 1–2 |

打包在浏览器端用 JSZip（`jszip v3.0.0`，cdn.rawgit.com）+ FileSaver。

**三个结构性痛点**

1. `api.github.com` 未认证 **60 次/小时/IP**。取一个目录算一次，深层目录几十次调用就把配额烧完，之后整个功能 403。
2. 文件是一个一个 GET，浏览器同域并发上限 6；文件数一多，wall time 近似 `N/6 × 单请求延迟`。
3. 整仓下载依赖 `github.com` 主域（HTML 站），国内经常不可达（见 §3.1）。

---

## 2. xget 到底能代理什么（源码定论）

仓库 `xixu-me/xget`，AGPL-3.0，主体是 Cloudflare Worker（也有 Vercel/Netlify/Deno/Docker 适配）。

- URL 形如 `https://<host>/<prefix>/<rest>`，prefix 映射到上游 base URL。`src/config/platform-catalog.js` 里 `gh = https://github.com`，另有 gist/gl/gitea/codeberg/hf/npm/pypi/... 和 `ip-*`（AI）、`cr-*`（容器镜像）。
- 路由：`src/routing/resolve-target.js` 用 `SORTED_PLATFORMS` 匹配前缀，`transformPath` 只对 crates/fedora/jenkins 改写，其余原样拼；`src/upstream/fetch-upstream.js` 用 `redirect:'follow'` 跟随上游 302。
- **只有 github.com 一个 GitHub 前缀**：全仓 grep `api.github.com` / `raw.githubusercontent.com` 命中 0。所以：
  - `/gh/<o>/<r>/raw/<ref>/<path>` → github.com 302 → raw.githubusercontent.com → xget 跟随并缓存 ✅
  - `/gh/<o>/<r>/archive/<ref>.zip` → 302 → codeload.github.com ✅
  - **`api.github.com` 无法代理** ❌ → 目录列表这一步 xget 帮不上
- CORS：`src/app/handle-request.js:189` 对每个响应调 `addCorsHeaders`，`:40-60` 处理 OPTIONS；默认 `ALLOWED_ORIGINS=['*']`（`src/config/index.js:160-186`），实测响应带 `Access-Control-Allow-Origin: *`。静态站直接 fetch 没问题。
- 缓存：`src/upstream/cache-policy.js`，`METADATA_EDGE_TTL_SECONDS=60`、`MUTABLE_EDGE_TTL_SECONDS=300`、`IMMUTABLE_EDGE_TTL_SECONDS=86400`；普通分支文件/archive 走 300s 边缘缓存（实测 `CF-Cache-Status: HIT / REVALIDATED`）。
- 安全头：`src/utils/security.js` `addSecurityHeaders()` 会改写 Cache-Control 并加 HSTS / `X-Frame-Options: DENY` / `Content-Security-Policy: default-src 'none'`。作为 fetch/XHR 目标无影响，但**不要用它做 iframe 或页面内预览**。
- 限流：全仓 grep `429` / `Too Many Requests` / `rateLimit` 命中 0 → 公开实例的 429 来自 **Cloudflare 域名层规则**，不是 xget 代码。这也是公开实例不能商用的原因（README 亦写 "For evaluation and trial only"）。

---

## 3. 本机实测（2026-12-10，各端点 5 次探测，间隔 1s）

### 3.1 可靠性（成功率比速度更重要）

| 目标 | 成功 | 延迟 |
|---|---|---|
| `github.com/<o>/<r>/archive/<br>.zip`（**DownGit 现状**） | **0/5** | 连不上：connect 超时 15–40s，`code=000` / `UND_ERR_CONNECT_TIMEOUT` |
| `codeload.github.com/<o>/<r>/zip/refs/heads/<br>` | **5/5** | ttfb p50 684ms / p95 828ms |
| `api.github.com/repos/<o>/<r>` | 5/5 | p50 106ms（列目录 JSON 时 0.8–1.1s） |
| `raw.githubusercontent.com` 单文件 | 5/5 | p50 166ms（warm 70ms，`CF-Cache-Status: HIT`，Fastly SIN） |
| `xget.xi-xu.me` raw | 2/5 | 其余 429（17 字节纯文本 "Too Many Requests" / CF error 1015） |
| `xget.xi-xu.me` archive | 1/5 | 其余 429 |

> 同一次采样里 `github.com` 不可达，而 codeload / api / raw 全部 200。这不是偶发：github.com 主站在国内被干扰是常态，Fastly/Azure 边缘（raw/api/codeload）走的是另一套链路。

### 3.2 吞吐（codeload 直连）

| 目标 | 体积 | 耗时 | 速率 |
|---|---|---|---|
| reveal.js zip | 8.2 MB | 1.18s | ~7.0 MB/s |
| bootstrap zip | 15.6 MB | 6.46s | ~2.4 MB/s |
| github/gitignore zip | 141 KB | 0.33–1.29s | — |

### 3.3 逐文件 vs archive（github/gitignore `Global/`，77 个小文件 / 共 19KB，并发 6）

| 方式 | 耗时 | 备注 |
|---|---|---|
| 逐文件 N=10 | 424–985ms | 含 API 列目录 0.8–1.1s |
| 逐文件 N=40 | 988–1541ms | |
| 逐文件 N=77 | 918–3061ms | 冷/热差 3× |
| archive（codeload） | 0.33–1.29s（3 次） | 141KB，一次请求 |
| archive 后本地重打包 | unzip 10ms；fflate(store) 2ms/28KB；JSZip(DEFLATE) 64ms/19KB | 开销可忽略 |

冷启动的差异非常真实：`per-file` 首次 3.1s vs archive 1.3s。热缓存下两者接近。

---

## 4. 交叉点：什么时候该用 archive？

近似模型（本机实测拟合）：

- 逐文件：`T ≈ ceil(N/6) × 0.15s + 1.0s`（1.0s 是列目录 API）
- archive：`T ≈ Z / 2.5MB/s + 0.5s + 重打包 0.1s`

两者相等时 **`Z ≈ 64KB × N + 1.25MB`**。

| 子目录文件数 N | archive 更快的整仓 zip 上限 |
|---|---|
| 20 | ≈ 2.5 MB |
| 100 | ≈ 7.5 MB |
| 500 | ≈ 33 MB |

即：**多数"下一整个小目录"的请求，走 archive 一次拉全量更快**（bootstrap 15MB、reveal.js 8MB 都在阈值内），只有超大仓库（vscode 级）才需要退回逐文件。代价是**多下整仓流量**（手机流量/弱网用户不友好），所以要么按仓库白名单/阈值切换，要么给用户一个"完整下载"选项。

---

## 5. xget 在本项目里能起到的作用（分级）

| 作用 | 是否成立 | 说明 |
|---|---|---|
| 解决 github.com 主域不可达 | ✅ | `/gh/.../archive/...` 由 CF 出口回源，绕开你本机到 github.com 的阻断 |
| 边缘缓存热门仓库 archive/raw | ✅ | 实测 HIT/REVALIDATED，s-maxage 300 |
| 给静态站统一 CORS | ✅ | `ALLOWED_ORIGINS=['*']`，无需改 DownGit 跨域策略 |
| 加速单文件 raw | ⚠️ 有限 | 直连 raw 已经 166ms、warm 70ms；经 xget 反而多一跳（实测 0.99–1.32s ttfb），只有缓存命中且回源慢时才划算 |
| 替代 api.github.com 列目录 | ❌ | xget 没有 api 前缀，架构上做不到 |
| 直接当生产后端 | ❌ | 公开实例 CF 限流 429 严重，必须自建 |

---

## 6. 三条可选路线

**A. 最小改动（强烈建议先做）**
把 `down-git.js:153` 的 `https://github.com/<o>/<r>/archive/<br>.zip` 换成 `https://codeload.github.com/<o>/<r>/zip/refs/heads/<br>`。0/5 → 5/5，2.4–7 MB/s，不改架构、不加依赖。

**B. archive-first 重构（真正的提速）**
目录下载改为：一次取 archive（codeload 或你自建的 xget）→ 浏览器内解压 → 只保留目标子目录重新打包。请求数从 `1+ceil(N/6)` 降到 **1**，同时彻底摆脱 60 次/小时 API 限流。实测重打包只需 2–64ms。触发条件用 §4 的阈值或仓库白名单，超大仓库回退逐文件。

**C. 自建 xget 作为可选 CDN 前缀**
`wrangler deploy` 到你自己的 CF 账号（`xget.xi-xu.me` 只能试用），给 DownGit 加一个"加速线路"开关：`--xget https://x.your-domain`，优先走 `/gh/...`，失败/超时回落直连。收益是缓存 + 统一 CORS + 绕开主域阻断；代价是多一个运维点（AGPL-3.0，Worker 免费额度 10 万次/天）。

**B+C 组合**才是"用 xget 优化速度"的正确形态：xget 只负责"把 archive 那一次请求送到用户手里"，提速来自**减少请求数**，不是来自 xget 本身。

---

## 7. 风险与注意

- xget 是 AGPL-3.0：自建自用没问题；如果二次分发/托管服务，注意网络服务条款。
- 公开实例的 429 不可控，不要写进 DownGit 的默认路径。
- `Content-Security-Policy: default-src 'none'`、`X-Frame-Options: DENY` 是 xget 给响应加的：XHR/fetch/下载链接无影响，iframe/页面嵌入会挂。
- archive 方案会把整仓流量推给用户，弱网/移动端体验可能更差 —— 需要阈值或选项。
- 分支名含 `/` 时要 encode（`refs/heads/feature/x`）；codeload 对 tag/SHA 用 `/zip/<ref>` 形式，DownGit 目前只取 `splitPath[4]`，多级分支会解析错（既有 bug，与 xget 无关）。
- jsDelivr 备选：`data.jsdelivr.com/v1/packages/gh/<o>/<r>@<ref>` 能直接给文件树（可替代 API 列表，实测 200/1.68s/44KB），但 `cdn.jsdelivr.net` 在本机 `code=000`（连不上）。可作为"免 API 列目录"的备选，不建议作主路径。

---

## 8. 待确认

- 是否有 GitHub Personal Access Token 可用？（有则 API 限流从 60/h → 5000/h，B 路线的紧迫性下降）
- 目标用户主要是国内还是全球？（决定 xget 自建节点的必要性和 CF 边缘的选择）
- 能否接受"多下载整仓流量"换往返次数？（决定 B 路线默认开还是做成选项）
