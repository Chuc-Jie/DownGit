<h1> <img src="https://github.com/MinhasKamal/DownGit/raw/master/res/images/downgit.png" width="20" height=auto /> DownGit </h1>

#### Create GitHub Resource Download Link

With this tool you can directly download or create download link to any GitHub **public directory or file**.

### Website

[DownGit ↑](https://chuc-jie.github.io/DownGit/) —— 本仓库的在线站点（GitHub Pages）

### How to Use?

<table><tr><td> <img src="https://cloud.githubusercontent.com/assets/5456665/17822364/940bded8-6678-11e6-9603-b84d75bccec1.gif" /> </td></tr></table>

##### Advanced Usage

A typical download URL will look like this- `https://downgit.github.io/#/home?url=<link>&fileName=<name>&rootDirectory=<true or false or name>`

Now, if you want to download this directory- **`https://github.com/MinhasKamal/DownGit/tree/master/res/images`** with this file name- **`DownGit-Images.zip`** and this root directory name- **`ImagesOfDownGit`**, then the URL will be- https://downgit.github.io/#/home?url=https://github.com/MinhasKamal/DownGit/tree/master/res/images&fileName=DownGit-Images&rootDirectory=ImagesOfDownGit

In default, value of `fileName` and `rootDirectory` is set to the name of the downloading file or directory. If you do not want to add the directory itself in the zip, then set `rootDirectory=false`. Like: this link- https://downgit.github.io/#/home?url=https://github.com/MinhasKamal/DownGit/tree/master/res/images&rootDirectory=false, will download a file named **`images.zip`**; however the root directory- `"images"`, will not be included in the zip.

If you want to download file- **`https://github.com/MinhasKamal/DownGit/blob/master/res/images/downgit.png`** with name- **`DownGitIcon.zip`**, then the link will be- https://downgit.github.io/#/home?url=https://github.com/MinhasKamal/DownGit/blob/master/res/images/downgit.png&fileName=DownGitIcon

### 本地改动：加速通道（xget）

本仓库在 Upstream 基础上做了以下改动，目标是让国内网络下的下载更稳：

- **依赖全部本地化**：bootstrap / jQuery / AngularJS / JSZip 已放进 `lib/`，不再依赖 `cdn.rawgit.com`（已停服）、`ajax.googleapis.com`、`cdn.jsdelivr.net`（国内常不可达）。
- **整仓下载改打 codeload**：`github.com/<o>/<r>/archive/<ref>.zip` → `codeload.github.com/<o>/<r>/zip/<ref>`（无分支信息的链接用 `zip/HEAD` 让 GitHub 自己解析默认分支）。codeload 不允许跨域读取，所以整仓仍是浏览器跳转下载，页面会额外给出加速通道链接。
- **单文件下载走对冲路由**（`app/shared/net.js`）：直连先发，1.5s 没拿到首字节或直接失败时，立刻用加速通道并发抢同一文件，先到先得、另一路取消；404/403 视为终态不重试；直连连续失败 3 次会进入 20s 跳闸期，期间直接双发。
- **单文件直出**：只选一个文件时不再打 zip，直接保存原文件（文件名取自原路径，MIME 按扩展名推断）；只有分享链接的 `fileName` 显式以 `.zip` 结尾才沿用旧的打包行为。目录下载仍是 zip。
- **失败不再静默**：`$q.all` 改为「全部落定」语义，成功的文件照常打包，失败的文件在右下角一次性列出。
- **加速通道地址**：默认 `https://xget.xi-xu.me`，可在页面「高级设置 → 加速通道」改成自建实例并存进 localStorage；保存空值 = 只用直连。默认值在 `app/shared/net.js` 的 `netRouteDefaults.xgetBase`。
- **界面重排**：首页改成左侧标题、右侧表单的双栏布局（窄屏退回单列），去掉底部作者与 safebrowsing 署名；MIT 只要求在分发副本里保留版权与许可声明，本仓库的 `LICENSE` 已满足，署名统一放在文末「致谢」。

自建 xget（可选，仅需 GitHub 通道）：按 [xixu-me/xget](https://github.com/xixu-me/xget) 的部署文档用 wrangler 部署，把 `ALLOWED_ORIGINS` 设成站点域名（`https://chuc-jie.github.io`）；公开实例 `xget.xi-xu.me` 有 Cloudflare 限流，只适合试用。

### 在线地址与部署

- 站点：<https://chuc-jie.github.io/DownGit/>，GitHub Pages 从 `main` 分支根目录直接发布，没有构建步骤。
- 分享链接前缀按当前部署地址自动生成（`window.location.origin + pathname`），换域名或挂到 `/<repo>/` 子路径都不用改代码。

### 本地预览

```bash
node bench/serve.mjs . 8899        # 根路径：http://127.0.0.1:8899/#/home
node bench/serve.mjs .. 8898       # 模拟 Pages 子路径：http://127.0.0.1:8898/DownGit/
```

### 文档

| 文档 | 内容 |
|---|---|
| [docs/01-xget-能力调研.md](docs/01-xget-能力调研.md) | DownGit 请求模型、xget 能代理什么、本机网络实测 |
| [docs/02-润滑方案评估.md](docs/02-润滑方案评估.md) | 「直连主力 + xget 兜底」的数据依据、三个机制 |
| [docs/03-落地规格.md](docs/03-落地规格.md) | 分层架构、单文件状态机、错误分类/超时/跳闸参数 |
| [docs/04-实现记录.md](docs/04-实现记录.md) | 已落地改动、验证结果、P2 未做项 |

### License
<a rel="license" href="https://opensource.org/licenses/MIT"><img alt="MIT License" src="https://cloud.githubusercontent.com/assets/5456665/18950087/fbe0681a-865f-11e6-9552-e59d038d5913.png" width="60em" height=auto/></a><br/><a href="https://github.com/MinhasKamal/DownGit">DownGit</a> is licensed under <a rel="license" href="https://opensource.org/licenses/MIT">MIT License</a>.

### 致谢

本项目的界面与实现来自 [Minhas Kamal](https://github.com/MinhasKamal) 的 [DownGit](https://github.com/MinhasKamal/DownGit)，在其基础上做了本地化与体验改动。原仓库以 MIT 协议发布，版权声明与许可全文见 [LICENSE](LICENSE)。
