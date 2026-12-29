<h1> <img src="res/images/downgit.png" width="22" height="auto" alt="DownGit 图标" /> DownGit </h1>

#### 一键生成 GitHub 资源下载链接

不用 clone、不用装客户端：粘贴一个 GitHub 链接，就能把仓库里的**单个文件或整个目录**直接下载到本地，或者生成一条可分享的下载地址（只支持公开仓库）。

### 在线地址

**<https://chuc-jie.github.io/DownGit/>**

本站由 GitHub Pages 直接托管，没有构建步骤，推送 `main` 分支即发布。

![DownGit 首页：粘贴 GitHub 链接，一键下载或生成分享链接](docs/images/screenshot-home.jpg)

### 使用方法

1. 打开站点，把 GitHub 的 `tree`（目录）或 `blob`（文件）链接粘进输入框，例如
   `https://github.com/github/gitignore/tree/main/Global`；
2. 点 **开始下载**：单个文件直接保存原文件（`Archives.gitignore`），目录则打包成 ZIP（`Global.zip`）；
3. 或者点 **生成分享链接**，得到形如
   `https://chuc-jie.github.io/DownGit/#/home?url=...` 的地址，复制发给别人即可。

支持仓库首页、`tree`、`blob`、Raw 地址。目录可按路径搜索、按扩展名筛选、按大小或路径排序。筛选不改变勾选，点击「仅选匹配项」才会取消隐藏项并选中所有匹配文件；分享的是原始目标和命名选项，不包含勾选结果。下载时可取消；部分文件失败时，可仅重试失败项或手动保存成功项。离开页面或开始新任务会丢弃未保存内容。

### 分享链接参数

```
https://chuc-jie.github.io/DownGit/#/home?url=<链接>&fileName=<文件名>&rootDirectory=<true|false|目录名>
```

| 参数 | 作用 | 默认值 |
|---|---|---|
| `url` | 必填，GitHub 的 `tree` / `blob` 链接 | — |
| `fileName` | 下载后的文件名。以 `.zip` 结尾时强制打包 | 取原始文件 / 目录名 |
| `rootDirectory` | ZIP 里是否保留最外层目录；给名字则重命名该目录 | `true` |
| `lang` | 界面语言，`zh-CN` 或 `en`；只影响这一次访问 | 浏览器语言 |

示例：

- 下载目录 `res/images`，命名为 `DownGit-Images`，ZIP 内根目录叫 `ImagesOfDownGit`：
  `https://chuc-jie.github.io/DownGit/#/home?url=https://github.com/MinhasKamal/DownGit/tree/master/res/images&fileName=DownGit-Images&rootDirectory=ImagesOfDownGit`
- 同一目录不要外层目录（直接 `images.zip`）：把 `rootDirectory` 设为 `false`。
- 下载单个文件并强制打包成 `DownGitIcon.zip`：`...&fileName=DownGitIcon.zip`。

### 界面

右上角切换中文 / English。高级设置可配置加速通道、保存名称、ZIP 根目录，查看或清除最近 5 条本地记录（含交给浏览器的整仓请求，不含查询参数和片段）。整仓下载由浏览器接管，不应用自定义 ZIP 设置。

![填入链接生成分享链接，展开高级设置可修改加速通道](docs/images/screenshot-usage.jpg)

手机上介绍区折到表单上方，两个按钮仍在同一行：下载按钮撑满，分享按钮保持正方形。

![手机窄屏：单列布局，下载与分享按钮同行](docs/images/screenshot-mobile.jpg)

### 本地改动（相对上游）

本仓库基于 [MinhasKamal/DownGit](https://github.com/MinhasKamal/DownGit)（MIT），为国内网络与日常使用做了下面这些改动：

- **依赖本地化**：AngularJS、Bootstrap CSS、FileSaver、js-sha256 等均从 `lib/` 加载，不依赖第三方脚本 CDN。JSZip 仅用于测试解包。
- **整仓下载改打 codeload**：`github.com/<o>/<r>/archive/<ref>.zip` → `codeload.github.com/<o>/<r>/zip/<ref>`（链接里没写分支时用 `zip/HEAD` 让 GitHub 自己解析默认分支）。codeload 不允许跨域读取，所以整仓仍是浏览器直接跳转下载；如果直连不通，页面会给出一条加速通道链接。
- **按资源调度**：单文件直取 Raw；目录复用首次 Contents 清单，对子目录用递归 Trees，截断时回退，不能确认完整则提示。最多同时处理 6 个文件，每个文件最多直连与加速两路。
- **Git LFS**：单文件和目录支持标准 Git LFS v1 指针。预览会探测典型大小的小文件，识别后标出 LFS 和对象大小。GitHub Media 直连获取的对象必须通过长度与 SHA-256 验证（需 HTTPS 或 localhost），失败可重试。整仓跳转不适用。
- **单文件直出**：输入单文件链接时不再套一层 ZIP，直接保存原文件（文件名取自原路径，MIME 按扩展名推断）；只有 `fileName` 显式以 `.zip` 结尾才走打包。目录即使只勾选一项也保存为 ZIP。
- **传输与打包**：进度面板显示估算速度、剩余时间和活动文件。临时故障时并发降低，连续成功后恢复。ZIP32 STORE 分块计算 CRC，不压缩；内存模式组装完成后保存。最多 65,534 个文件，内存模式单次文件总量上限 512 MiB（浏览器报告设备内存不超过 4 GiB 时为 256 MiB）。单文件也受限；过大目录请分批勾选，整仓跳转除外。
- **流式保存**：支持 `showSaveFilePicker` 的 HTTPS / localhost 浏览器可在单文件链接下选择「流式保存（直连）」；目录先预览再点「流式保存 ZIP（直连）」。不受内存模式容量限制，目录 ZIP 含元数据必须小于 4 GiB，最多 65,534 项。仅直连，失败需从头重试。没有该按钮时请使用内存模式或分批下载。
- **加速通道可配置**：默认 `https://xget.xi-xu.me`，可在「高级设置 → 加速通道」换成自建实例并存进 localStorage；**保存空值 = 只用直连**。默认值在 `app/shared/net.js` 的 `netRouteDefaults.xgetBase`。
- **界面重排**：左侧标题、右侧表单的双栏布局，窄屏退回单列。
- **多语言界面**：所有界面文案集中到 `app/shared/i18n.js`（中文 / English），品牌行右侧一键切换；初始语言按 `?lang=` → 本地保存 → 浏览器语言 → 中文 依次决定。
- **分享按钮收成正方形**：「生成分享链接」只留链环图标（`title` / `aria-label` 仍是「生成分享链接」），与「开始下载」同高、宽度等于高度，不再抢下载按钮的视觉；手机上两个按钮排在同一行。
- **源码入口**：左栏底部有一个「源码在 GitHub」按钮，点击在新标签打开本仓库（<https://github.com/Chuc-Jie/DownGit>）。

### 加速通道（xget）

加速通道基于 [xixu-me/xget](https://github.com/xixu-me/xget)。通常先直连，1.5 秒未收到正文进度或发生临时故障时启用另一路；持续传输不再受 9 秒总时长限制。直连多次失败可触发双发，加速多次胜出后会短暂优先。启用时，第三方实例可能收到公开文件路径；保存空地址可关闭。

公开实例 `xget.xi-xu.me` 有 Cloudflare 限流（短时间内连续请求会 429），仅适合试用。长期使用建议自建：按 xget 的文档用 wrangler 部署，把 `ALLOWED_ORIGINS` 设成 `https://chuc-jie.github.io`，再把部署好的域名填进页面「高级设置 → 加速通道」。

> 注意：xget 只代理 `github.com` 域，不代理 `api.github.com`。所以「列目录」这一步仍然直连 GitHub API（未认证时每小时 60 次），加速通道只负责文件本体。

### 本地预览

没有构建步骤，用任意静态服务器即可；仓库自带一个：

```bash
node bench/serve.mjs . 8899        # 根路径：http://127.0.0.1:8899/#/home
node bench/serve.mjs .. 8898       # 模拟 Pages 子路径：http://127.0.0.1:8898/DownGit/
```

发布后浏览器可能还在用旧脚本（Pages 的静态资源 `max-age=600`）。改了 `app/` 下的脚本时，同步把 `index.html` 里的 `?v=` 版本号递增，刷新就能拿到新逻辑。

### 目录结构

| 路径 | 内容 |
|---|---|
| `index.html` | 单页入口，引入 `lib/` 下的本地依赖 |
| `app/home/` | 路由、表单、下载任务与并发控制 |
| `app/core/` | URL 解析、目录清单及 Worker 打包 |
| `test/` | Node.js 22+ 离线回归，根目录运行 `node --test` |
| `app/shared/net.js` | 直连/加速通道的对冲路由、超时、跳闸 |
| `app/shared/i18n.js` | 中文 / English 文案表与语言切换 |
| `lib/` | 本地化的第三方库 |
| `res/images/` | 站点图标与提示图 |
| `docs/` | 调研、方案、规格、实现记录，以及本文的界面截图 |
| `bench/` | 压测脚本（`bench.mjs`）与本地预览服务器（`serve.mjs`） |

### 文档

| 文档 | 内容 |
|---|---|
| [docs/01-xget-能力调研.md](docs/01-xget-能力调研.md) | DownGit 请求模型、xget 能代理什么、本机网络实测 |
| [docs/02-润滑方案评估.md](docs/02-润滑方案评估.md) | 「直连主力 + xget 兜底」的数据依据、三个机制 |
| [docs/03-落地规格.md](docs/03-落地规格.md) | 分层架构、单文件状态机、错误分类/超时/跳闸参数 |
| [docs/04-实现记录.md](docs/04-实现记录.md) | 早期实现与验证记录 |
| [docs/05-下载引擎优化.md](docs/05-下载引擎优化.md) | 本轮设计、验收与限制 |
| [docs/06-Git-LFS.md](docs/06-Git-LFS.md) | Git LFS 处理、YuNet 验收及限制 |
| [docs/07-P1-目录请求.md](docs/07-P1-目录请求.md) | 预览缓存及限流处理 |
| [docs/08-P2-大目录与进度.md](docs/08-P2-大目录与进度.md) | 任务预算、进度估算和大目录压力测试 |
| [docs/09-P3-流式保存.md](docs/09-P3-流式保存.md) | 浏览器兼容性、增量校验和磁盘验收 |
| [docs/10-发布前审查.md](docs/10-发布前审查.md) | 候选版本更新日志、回归证据、人工验收与回退方案 |
| [docs/11-目录选择与保存引导.md](docs/11-目录选择与保存引导.md) | 跨页选择、模式推荐与窄屏验证 |

### License

[DownGit](https://github.com/MinhasKamal/DownGit) 以 [MIT License](LICENSE) 发布，本仓库沿用同一协议并保留原版权声明。

### 致谢

界面与原始实现来自 [Minhas Kamal](https://github.com/MinhasKamal) 的 [DownGit](https://github.com/MinhasKamal/DownGit)；加速通道由 [xixu-me/xget](https://github.com/xixu-me/xget) 提供。版权与许可全文见 [LICENSE](LICENSE)。
