<h1> <img src="https://github.com/MinhasKamal/DownGit/raw/master/res/images/downgit.png" width="20" height=auto /> DownGit </h1>

#### Create GitHub Resource Download Link

With this tool you can directly download or create download link to any GitHub **public directory or file**.

### Website

[DownGit ↑](https://downgit.github.io)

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
- **整仓下载改打 codeload**：`github.com/<o>/<r>/archive/<ref>.zip` → `codeload.github.com/<o>/<r>/zip/<ref>`（无分支信息的链接用 `zip/HEAD` 让 GitHub 自己解析默认分支）。
- **单文件下载走对冲路由**（`app/shared/net.js`）：直连先发，1.5s 没拿到首字节或直接失败时，立刻用加速通道并发抢同一文件，先到先得、另一路取消；404/403 视为终态不重试；直连连续失败 3 次会进入 20s 跳闸期，期间直接双发。
- **失败不再静默**：`$q.all` 改为「全部落定」语义，成功的文件照常打包，失败的文件在右下角一次性列出。
- **加速通道地址**：页面输入框可填，留空 = 只用直连，填写后保存到 localStorage；代码里的默认值在 `app/shared/net.js` 的 `netRouteDefaults.xgetBase`。

自建 xget（可选，仅需 GitHub 通道）：按 [xixu-me/xget](https://github.com/xixu-me/xget) 的部署文档用 wrangler 部署，把 `ALLOWED_ORIGINS` 设成你放 DownGit 的域名（例如 `https://downgit.github.io`），再把实例地址填到页面输入框。公开实例 `xget.xi-xu.me` 有 Cloudflare 限流，只适合试用。

本地预览：

```bash
node bench/serve.mjs . 8899     # 然后打开 http://127.0.0.1:8899/#/home
```

### License
<a rel="license" href="https://opensource.org/licenses/MIT"><img alt="MIT License" src="https://cloud.githubusercontent.com/assets/5456665/18950087/fbe0681a-865f-11e6-9552-e59d038d5913.png" width="60em" height=auto/></a><br/><a href="https://github.com/MinhasKamal/DownGit">DownGit</a> is licensed under <a rel="license" href="https://opensource.org/licenses/MIT">MIT License</a>.
