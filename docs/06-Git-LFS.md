# Git LFS 对象下载（P0）

复现：[OpenCV YuNet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet)。基线 d93ad0d 在 Raw 返回 200 时保存了 6 份指针，ZIP 只有 23,701 字节。不能用 HTTP 成功判定对象完整。

- 独立文件、目录和选择下载共用检测。标准 v1 指针按原路径请求 GitHub Media；仅当长度和 Web Crypto SHA-256 都匹配才允许保存。对象不可达、校验不可用或不匹配时进入失败清单，不回退保存指针。
- 预览按典型指针长度筛选，再读取小文件确认，不预取模型。未知时标明大小未确认。下载阶段以实际内容识别，不依赖扩展名。沿用 6 路池、取消和仅重试失败项。
- 验收：离线覆盖普通文件、错误对象、取消及重试；Chrome 下载该目录，用独立 ZIP 读取器校验 CRC，检查 12 项、4 个模型和 2 个媒体文件，与远端指针逐项比对。整仓 codeload 不在浏览器端改写。
