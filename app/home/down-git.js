/***********************************************************
* Developer: Minhas Kamal (minhaskamal024@gmail.com)       *
* Website: https://github.com/MinhasKamal/DownGit          *
* License: MIT License                                     *
***********************************************************/

var downGitModule = angular.module('downGitModule', [
    'downGitNetModule',
]);

downGitModule.factory('downGitService', [
    '$http',
    '$q',
    '$window',
    '$timeout',
    'netRoute',
    'i18n',

    function ($http, $q, $window, $timeout, netRoute, i18n) {
        var repoInfo = {};

        var parseInfo = function(parameters) {
            var repoPath = new URL(parameters.url).pathname;
            var splitPath = repoPath.split("/");
            var info = {};

            info.author = splitPath[1];
            info.repository = splitPath[2];
            info.branch = splitPath[4];

            info.rootName = splitPath[splitPath.length-1];
            if(!!splitPath[4]){
                info.resPath = repoPath.substring(
                    repoPath.indexOf(splitPath[4])+splitPath[4].length+1
                );
            }
            info.urlPrefix = "https://api.github.com/repos/"+
                info.author+"/"+info.repository+"/contents/";
            info.urlPostfix = "?ref="+info.branch;

            info.ref = info.branch || "HEAD";
            info.rawBase = "https://raw.githubusercontent.com/"+
                info.author+"/"+info.repository+"/";
            info.archiveUrl = "https://github.com/"+info.author+"/"+info.repository+
                "/archive/"+info.ref+".zip";
            info.codeloadUrl = "https://codeload.github.com/"+info.author+"/"+
                info.repository+"/zip/"+info.ref;

            info.fileNameParam = parameters.fileName || "";

            if(!parameters.fileName || parameters.fileName==""){
                info.downloadFileName = info.rootName;
            } else{
                info.downloadFileName = parameters.fileName;
            }

            if(parameters.rootDirectory=="false"){
                info.rootDirectoryName = "";

            } else if(!parameters.rootDirectory || parameters.rootDirectory=="" ||
                parameters.rootDirectory=="true"){
                info.rootDirectoryName = info.rootName+"/";

            } else{
                info.rootDirectoryName = parameters.rootDirectory+"/";
            }

            return info;
        }

        var failureDescription = function (failures) {
            var shown = failures.slice(0, 4).map(function (f) {
                return f.path;
            }).join(", ");
            return i18n.t('toast.filesFailed', {
                count: failures.length,
                list: shown,
                more: failures.length > 4 ? i18n.t('toast.filesFailedMore') : ""
            });
        }

        var downloadDir = function(progress, toastr){
            progress.isProcessing.val = true;

            var dirPaths = [];
            var files = [];
            var failures = [];
            var requestedPromises = [];

            dirPaths.push(repoInfo.resPath);
            mapFileAndDirectory(dirPaths, files, failures, requestedPromises, progress, toastr);
        }

        var mapFileAndDirectory = function(dirPaths, files, failures, requestedPromises, progress, toastr){
            $http.get(repoInfo.urlPrefix+dirPaths.pop()+repoInfo.urlPostfix, {timeout: 12000}).then(function(response) {
                if (!angular.isArray(response.data)) {
                    progress.isProcessing.val = false;
                    toastr.warning(i18n.t('toast.dirUnexpected'), {iconClass: 'toast-down'});
                    return;
                }

                for(var i=response.data.length-1; i>=0; i--){
                    if(response.data[i].type=="dir"){
                        dirPaths.push(response.data[i].path);

                    } else{
                        if(response.data[i].download_url){
                            getFile(response.data[i].path,
                                response.data[i].download_url,
                                files, failures, requestedPromises, progress
                            );
                        } else {
                            failures.push({path: response.data[i].path, status: 0, error: "no download_url"});
                        }
                    }
                }

                if(dirPaths.length<=0){
                    downloadFiles(files, failures, requestedPromises, progress, toastr);
                } else{
                    mapFileAndDirectory(dirPaths, files, failures, requestedPromises, progress, toastr);
                }

            }, function(error) {
                progress.isProcessing.val = false;
                var status = error && error.status;
                toastr.error(i18n.t('toast.listFailed', {
                    status: status ? " (HTTP "+status+")" : ""
                }), {iconClass: 'toast-down'});
            });
        }

        var downloadFiles = function(files, failures, requestedPromises, progress, toastr){
            $q.all(requestedPromises).then(function() {
                progress.isProcessing.val = false;

                if (failures.length) {
                    toastr.warning(failureDescription(failures), {iconClass: 'toast-down', timeOut: 12000});
                }

                if (!files.length) {
                    toastr.error(i18n.t('toast.noFiles'), {iconClass: 'toast-down'});
                    return;
                }

                var zip = new JSZip();
                for(var i=files.length-1; i>=0; i--){
                    zip.file(
                        repoInfo.rootDirectoryName+files[i].path.substring(decodeURI(repoInfo.resPath).length+1),
                        files[i].data
                    );
                }

                zip.generateAsync({type:"blob"}).then(function(content) {
                    saveAs(content, repoInfo.downloadFileName+".zip");
                });
            });
        }

        var getFile = function (path, url, files, failures, requestedPromises, progress) {
            var promise = netRoute.get(url, {responseType: "arraybuffer"}).then(function (result) {
                if (result.ok) {
                    files.push({path: path, data: result.data});
                } else {
                    failures.push({path: path, status: result.status, error: result.error});
                }
                progress.downloadedFiles.val = files.length + failures.length;
            });

            requestedPromises.push(promise);
            progress.totalFiles.val = requestedPromises.length;
        }

        var baseNameOf = function (path) {
            var clean = String(path || "").split("/").pop();
            try { return decodeURIComponent(clean); } catch (e) { return clean; }
        }

        var guessMime = function (name) {
            var ext = (String(name).split(".").pop() || "").toLowerCase();
            var images = {png:1, jpg:1, jpeg:1, gif:1, webp:1, ico:1, bmp:1, avif:1};
            var texts = {txt:1, md:1, markdown:1, json:1, js:1, mjs:1, css:1, html:1, htm:1,
                xml:1, yml:1, yaml:1, toml:1, ini:1, cfg:1, conf:1, sh:1, py:1, rb:1, go:1,
                rs:1, c:1, h:1, cpp:1, hpp:1, java:1, kt:1, ts:1, tsx:1, jsx:1, vue:1,
                sql:1, csv:1, tsv:1, log:1, gitignore:1, gitattributes:1, editorconfig:1};
            if (texts[ext]) return "text/plain;charset=utf-8";
            if (images[ext]) return "image/" + (ext === "jpg" ? "jpeg" : ext);
            if (ext === "pdf") return "application/pdf";
            if (ext === "zip") return "application/zip";
            if (ext === "gz" || ext === "tgz") return "application/gzip";
            if (ext === "mp3" || ext === "wav" || ext === "ogg") return "audio/" + ext;
            if (ext === "mp4" || ext === "webm") return "video/" + ext;
            return "application/octet-stream";
        }

        /* 单文件默认直出原文件，不再包一层 zip；只有分享链接显式带了 .zip 的 fileName 时才打包。 */
        var downloadFile = function (url, progress, toastr) {
            progress.isProcessing.val=true;
            progress.downloadedFiles.val = 0;
            progress.totalFiles.val = 1;

            netRoute.get(url, {responseType: "arraybuffer"}).then(function (result) {
                if (!result.ok) {
                    progress.isProcessing.val=false;
                    toastr.warning(i18n.t('toast.downloadFailed', {reason: netRoute.describe(result)}), {iconClass: 'toast-down'});
                    return;
                }

                progress.downloadedFiles.val = 1;
                progress.isProcessing.val=false;

                var actualName = baseNameOf(repoInfo.resPath) || baseNameOf(repoInfo.rootName) || "download";
                var requestedZip = /\.zip$/i.test(repoInfo.fileNameParam || "");

                if (requestedZip) {
                    var zip = new JSZip();
                    zip.file(repoInfo.rootName, result.data);
                    zip.generateAsync({type:"blob"}).then(function(content) {
                        saveAs(content, repoInfo.downloadFileName.replace(/\.zip$/i, "")+".zip");
                    });
                    return;
                }

                var saveName = repoInfo.fileNameParam || actualName;
                var dot = saveName.lastIndexOf(".");
                var actualDot = actualName.lastIndexOf(".");
                if (dot <= 0 && actualDot > 0) {
                    saveName += actualName.substring(actualDot);
                }

                saveAs(new Blob([result.data], {type: guessMime(saveName)}), saveName);
            });
        }

        return {
            downloadZippedFiles: function(parameters, progress, toastr) {
                repoInfo = parseInfo(parameters);

                if(!repoInfo.resPath || repoInfo.resPath==""){
                    if (progress.fallback) {
                        progress.fallback.val = netRoute.toXget(repoInfo.archiveUrl) || "";
                    }

                    progress.isProcessing.val = true;
                    progress.downloadedFiles.val = 0;
                    progress.totalFiles.val = 1;

                    /* 浏览器下载整仓必须走跳转：codeload 不返回可用于本站的 CORS 头，
                       XHR 拿不到内容，也就无法在页面内做对冲。 */
                    $window.location = repoInfo.codeloadUrl;

                    $timeout(function () {
                        progress.isProcessing.val = false;
                        progress.downloadedFiles.val = 1;
                    }, 4000);

                }else{
                    $http.get(repoInfo.urlPrefix+repoInfo.resPath+repoInfo.urlPostfix, {timeout: 12000}).then(function(response) {
                        if(angular.isArray(response.data)){
                            downloadDir(progress, toastr);
                        }else{
                            downloadFile(response.data.download_url ||
                                (repoInfo.rawBase+repoInfo.ref+"/"+repoInfo.resPath),
                                progress, toastr);
                        }

                    }, function(error) {
                        console.log("contents API failed ("+(error && error.status)+"), falling back to raw url.");
                        downloadFile(repoInfo.rawBase+repoInfo.ref+"/"+repoInfo.resPath,
                            progress, toastr);
                    });
                }
            },
        };
    }
]);
