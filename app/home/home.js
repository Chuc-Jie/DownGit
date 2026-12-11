/***********************************************************
* Developer: Minhas Kamal (minhaskamal024@gmail.com)       *
* Website: https://github.com/MinhasKamal/DownGit          *
* License: MIT License                                     *
***********************************************************/

var homeModule = angular.module('homeModule', [
    'ngRoute',
    'downGitI18nModule',
    'downGitModule',
]);

homeModule.config([
    '$routeProvider',

    function ($routeProvider) {
        $routeProvider
            .when('/home', {
                templateUrl: 'app/home/home.html?v=20261211a',
                controller: [
                '$scope',
                '$routeParams',
                '$location',
                '$timeout',
                '$window',
                'toastr',
                'downGitService',
                'netRoute',
                'i18n',

                function($scope, $routeParams, $location, $timeout, $window, toastr, downGitService, netRoute, i18n) {
                    $scope.downUrl = "";
                    $scope.url = "";
                    $scope.isProcessing = {val: false};
                    $scope.downloadedFiles = {val: 0};
                    $scope.totalFiles = {val: 0};
                    $scope.fallbackUrl = {val: ""};
                    $scope.xgetBase = netRoute.getXgetBase();
                    $scope.xgetDefaultBase = netRoute.getDefaultXgetBase();
                    $scope.locales = i18n.locales;
                    $scope.locale = i18n.getLocale();
                    $scope.t = function (key, params) {
                        return i18n.t(key, params);
                    };
                    $scope.tHtml = function (key, params) {
                        return i18n.tHtml(key, params);
                    };
                    $scope.setLocale = function (locale) {
                        i18n.setLocale(locale);
                    };
                    $scope.copied = false;
                    $scope.$on('i18n:locale-changed', function (event, locale) {
                        $scope.locale = locale;
                        $scope.copied = false;
                    });
                    $scope.exampleUrl = "https://github.com/github/gitignore/tree/main/Global";
                    $scope.repoUrl = "https://github.com/Chuc-Jie/DownGit";
                    $scope.openRepo = function () {
                        $window.open($scope.repoUrl, '_blank', 'noopener');
                    };

                    var templateUrl = "https?://github.com/.+/.+";
                    var downloadUrlInfix = "#/home?url=";
                    /* 分享链接跟着部署地址走：GitHub Pages 项目站是 /<repo>/ 子路径，
                       本地预览是 /，写死域名会让分享链接跳到别人的站点。 */
                    var siteBase = window.location.origin + window.location.pathname;
                    var downloadUrlPrefix = siteBase + downloadUrlInfix;

                    if ($routeParams.url) {
                        $scope.url = $routeParams.url;
                    }

                    if ($scope.url.match(templateUrl)) {
                        var parameter = {
                            url: $routeParams.url,
                            fileName: $routeParams.fileName,
                            rootDirectory: $routeParams.rootDirectory
                        };
                        var progress = {
                            isProcessing: $scope.isProcessing,
                            downloadedFiles: $scope.downloadedFiles,
                            totalFiles: $scope.totalFiles,
                            fallback: $scope.fallbackUrl
                        };
                        downGitService.downloadZippedFiles(parameter, progress, toastr);

                    } else if ($scope.url != "") {
                        toastr.warning(i18n.t('toast.invalidUrl'), {iconClass: 'toast-down'});
                    }

                    /* 只有加速通道那个输入框不在表单里，回车直接保存；主输入框靠表单提交。 */
                    $scope.saveXgetOnEnter = function(keyEvent) {
                        if (keyEvent.which == 13) {
                            $scope.saveXgetBase();
                        }
                    };

                    $scope.progressPercent = function() {
                        var total = $scope.totalFiles.val;
                        if (!total) {
                            return 0;
                        }
                        return Math.min(100, Math.round($scope.downloadedFiles.val * 100 / total));
                    };

                    $scope.clearUrl = function() {
                        $scope.url = "";
                        $scope.downUrl = "";
                    };

                    $scope.useExample = function() {
                        $scope.url = $scope.exampleUrl;
                    };

                    $scope.pasteUrl = function() {
                        if (navigator.clipboard && navigator.clipboard.readText) {
                            navigator.clipboard.readText().then(function(text) {
                                $timeout(function() {
                                    $scope.url = (text || "").trim();
                                });
                            }, function() {
                                toastr.info(i18n.t('toast.clipboardBlocked'), {iconClass: 'toast-down'});
                            });
                        } else {
                            toastr.info(i18n.t('toast.clipboardUnsupported'), {iconClass: 'toast-down'});
                        }
                    };

                    var copyText = function(text) {
                        if (navigator.clipboard && window.isSecureContext) {
                            return navigator.clipboard.writeText(text);
                        }
                        return new Promise(function(resolve, reject) {
                            var field = document.createElement("textarea");
                            field.value = text;
                            field.setAttribute("readonly", "");
                            field.style.position = "fixed";
                            field.style.top = "-1000px";
                            field.style.opacity = "0";
                            document.body.appendChild(field);
                            field.select();
                            var ok = false;
                            try {
                                ok = document.execCommand("copy");
                            } catch (error) {
                                ok = false;
                            }
                            document.body.removeChild(field);
                            if (ok) {
                                resolve();
                            } else {
                                reject(new Error("copy failed"));
                            }
                        });
                    };

                    $scope.copyDownLink = function() {
                        copyText($scope.downUrl).then(function() {
                            $timeout(function() {
                                $scope.copied = true;
                            });
                            $timeout(function() {
                                $scope.copied = false;
                            }, 1800);
                        }, function() {
                            $timeout(function() {
                                toastr.info(i18n.t('toast.copyFailed'), {iconClass: 'toast-down'});
                            });
                        });
                    };

                    $timeout(function() {
                        var input = document.getElementById("repoUrl");
                        if (input) {
                            input.focus();
                        }
                    });

                    $scope.saveXgetBase = function() {
                        $scope.xgetBase = netRoute.setXgetBase($scope.xgetBase);
                        if ($scope.xgetBase) {
                            toastr.info(i18n.t('toast.xgetSaved'), {iconClass: 'toast-down'});
                        } else {
                            toastr.info(i18n.t('toast.xgetCleared'), {iconClass: 'toast-down'});
                        }
                    };

                    $scope.createDownLink = function() {
                        $scope.downUrl="";

                        if (!$scope.url) {
                            return;
                        }

                        if ($scope.url.match(templateUrl)) {
                            $scope.downUrl = downloadUrlPrefix + $scope.url;
                        } else {
                            toastr.warning(i18n.t('toast.invalidUrl'), {iconClass: 'toast-down'});
                        }
                    };

                    /* 以前这里改成 #/home?url=…，ngRoute 会重建整个视图：卡片入场动画重播、
                       输入框失焦、滚动条忽隐忽现，观感就是"整页跳一下"。现在直接起下载，
                       页面保持原样，只有结果面板平滑展开。分享链接仍由上面的按钮生成。 */
                    $scope.download = function() {
                        if ($scope.isProcessing.val) {
                            return;
                        }
                        if (!$scope.url) {
                            return;
                        }
                        if (!$scope.url.match(templateUrl)) {
                            toastr.warning(i18n.t('toast.invalidUrl'), {iconClass: 'toast-down'});
                            return;
                        }

                        $scope.downloadedFiles.val = 0;
                        $scope.totalFiles.val = 0;
                        $scope.fallbackUrl.val = "";

                        downGitService.downloadZippedFiles({
                            url: $scope.url
                        }, {
                            isProcessing: $scope.isProcessing,
                            downloadedFiles: $scope.downloadedFiles,
                            totalFiles: $scope.totalFiles,
                            fallback: $scope.fallbackUrl
                        }, toastr);
                    };

                }],
            });
    }
]);
