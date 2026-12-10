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

    function ($http, $q, $window, $timeout, netRoute) {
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
            var more = failures.length > 4 ? " 等" : "";
            return failures.length + " 个文件下载失败: " + shown + more;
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
                    toastr.warning("目录列表返回了意外的内容，可能触发了 GitHub API 限流。", {iconClass: 'toast-down'});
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
                toastr.error("读取目录失败"+(status ? " (HTTP "+status+")" : "")+
                    "，可能是 GitHub API 限流或网络问题，请稍后重试。",
                    {iconClass: 'toast-down'});
            });
        }

        var downloadFiles = function(files, failures, requestedPromises, progress, toastr){
            $q.all(requestedPromises).then(function() {
                progress.isProcessing.val = false;

                if (failures.length) {
                    toastr.warning(failureDescription(failures), {iconClass: 'toast-down', timeOut: 12000});
                }

                if (!files.length) {
                    toastr.error("没有文件下载成功，未生成压缩包。", {iconClass: 'toast-down'});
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

        var downloadFile = function (url, progress, toastr) {
            progress.isProcessing.val=true;
            progress.downloadedFiles.val = 0;
            progress.totalFiles.val = 1;

            netRoute.get(url, {responseType: "arraybuffer"}).then(function (result) {
                if (!result.ok) {
                    progress.isProcessing.val=false;
                    toastr.warning("下载失败: "+netRoute.describe(result), {iconClass: 'toast-down'});
                    return;
                }

                progress.downloadedFiles.val = 1;
                var zip = new JSZip();
                zip.file(repoInfo.rootName, result.data);

                progress.isProcessing.val=false;
                zip.generateAsync({type:"blob"}).then(function(content) {
                    saveAs(content, repoInfo.downloadFileName+".zip");
                });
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
