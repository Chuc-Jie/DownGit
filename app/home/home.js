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
                templateUrl: 'app/home/home.html?v=20261229j',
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

                    var base = $window.location.origin + $window.location.pathname + '#/home?';
                    var historyKey = 'downgit.recent';
                    var source;
                    var root = typeof $routeParams.rootDirectory === 'string' ? $routeParams.rootDirectory : '';
                    $scope.options = {
                        fileName: typeof $routeParams.fileName === 'string' ? $routeParams.fileName : '',
                        keepRoot: root !== 'false',
                        rootName: root === 'true' || root === 'false' ? '' : root
                    };

                    function parse(url) {
                        try { return typeof url === 'string' && $window.DownGitUrl.parse(url); }
                        catch (e) { return null; }
                    }

                    function parameters() {
                        if (!parse($scope.url)) {
                            toastr.warning(i18n.t('toast.invalidUrl'), {iconClass: 'toast-down'});
                            return;
                        }
                        var opts = $scope.options;
                        var params = {url: $scope.url.trim()};
                        if (opts.fileName) params.fileName = opts.fileName;
                        if (!opts.keepRoot) params.rootDirectory = 'false';
                        else if (opts.rootName) params.rootDirectory = opts.rootName;
                        return params;
                    }

                    $scope.recent = [];
                    try {
                        var saved = JSON.parse($window.localStorage.getItem(historyKey));
                        if (Array.isArray(saved)) $scope.recent = saved.filter(parse).slice(0, 5);
                    } catch (e) { /* Private browsing or invalid storage. */ }

                    function remember(list) {
                        $scope.recent = list;
                        try {
                            if (list.length) $window.localStorage.setItem(historyKey, JSON.stringify(list));
                            else $window.localStorage.removeItem(historyKey);
                        } catch (e) { /* Keep session history only. */ }
                    }
                    $scope.clearRecent = function() { remember([]); };
                    $scope.useRecent = function(url) { $scope.url = url; };
                    $scope.$watchGroup(['url', 'options.fileName', 'options.keepRoot', 'options.rootName'], function() {
                        $scope.downUrl = '';
                        $scope.copied = false;
                        var info = parse($scope.url);
                        $scope.canPreview = info && info.kind === 'tree';
                        $scope.canStreamFile = info && info.kind === 'blob' &&
                            typeof $window.showSaveFilePicker === 'function' && !!$window.ReadableStream;
                    });

                    $scope.formatDuration = function(seconds) {
                        var pad = function(n) { return ('0' + n).slice(-2); };
                        return Math.floor(seconds / 3600) + ':' + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
                    };
                    $scope.formatSize = function(bytes) {
                        if (typeof bytes !== 'number') return '—';
                        var units = ['B', 'KiB', 'MiB', 'GiB'];
                        var n = 0;
                        while (bytes >= 1024 && n < units.length - 1) { bytes /= 1024; n++; }
                        return Number(bytes.toFixed(1)) + ' ' + units[n];
                    };
                    $scope.updateSelection = function() {
                        var count = 0, size = 0;
                        $scope.selectionUnknown = false;
                        $scope.job.items.forEach(function(item) {
                            if (!item.selected) return;
                            count++;
                            if (item.unknown) $scope.selectionUnknown = true;
                            size += item.size || 0;
                        });
                        $scope.selectedCount = count;
                        $scope.selectedBytes = size;
                        $scope.zipTooLarge = size >= 0xffffffff;
                        $scope.recommendStream = !!$scope.job.canStream && count < 65535 && !$scope.zipTooLarge &&
                            (size > $scope.job.budget || size >= 104857600 || $scope.selectionUnknown);
                    };
                    function extension(item) {
                        var name = (item.path || '').split('/').pop();
                        var dot = name.lastIndexOf('.');
                        return dot > 0 && dot < name.length - 1 ? name.slice(dot).toLowerCase() : '-';
                    }
                    $scope.filterPreview = function() {
                        var page = $scope.page, query = page.query.trim().toLowerCase();
                        page.offset = 0;
                        $scope.matches = $scope.job.items.filter(function(item) {
                            return (!page.type || page.type === extension(item)) &&
                                (!query || item.path.toLowerCase().includes(query));
                        });
                        $scope.pageCount = Math.ceil($scope.matches.length / page.size);
                        if (page.sort === 'size') $scope.matches.sort(function(a, b) {
                            return Number(!!a.unknown) - Number(!!b.unknown) || (b.size || 0) - (a.size || 0);
                        });
                        if (page.sort === 'path') $scope.matches.sort(function(a, b) {
                            return a.path.localeCompare(b.path);
                        });
                    };
                    $scope.resetPreview = function() {
                        $scope.page = {offset: 0, size: 50, query: '', type: '', sort: ''};
                        $scope.filterPreview();
                    };
                    $scope.onlyMatches = function() {
                        if (!$scope.matches.length) return;
                        $scope.job.items.forEach(function(item) { item.selected = false; });
                        $scope.selectAll(true);
                    };
                    $scope.selectAll = function(selected) {
                        $scope.matches.forEach(function(item) { item.selected = selected; });
                        $scope.updateSelection();
                    };
                    $scope.$watchGroup(['job', 'job.phase'], function(values) {
                        var phase = values[1];
                        if (phase === 'preview') {
                            $scope.types = Array.from(new Set($scope.job.items.map(extension))).sort();
                            $scope.resetPreview();
                            $scope.updateSelection();
                        } else {
                            $scope.matches = $scope.types = null;
                        }
                        if (phase === 'done' || phase === 'redirect') {
                            // Do not retain query parameters or fragments in local history.
                            var url = new URL(source);
                            var path = url.origin + url.pathname;
                            remember([path].concat($scope.recent.filter(function(x) { return x !== path; })).slice(0, 5));
                        }
                    });
                    $scope.$on('$destroy', function() {
                        if ($scope.job) $scope.job.cancel();
                    });

                    /* 只有加速通道那个输入框不在表单里，回车直接保存；主输入框靠表单提交。 */
                    $scope.saveXgetOnEnter = function(keyEvent) {
                        if (keyEvent.which == 13) {
                            $scope.saveXgetBase();
                        }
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
                                    if (!$scope.locked()) $scope.url = (text || "").trim();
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

                    $scope.copyFailures = function() {
                        copyText($scope.job.failures.map(function(f) { return f.path; }).join('\n')).then(function() {
                            toastr.info(i18n.t('result.copied'));
                        }, function() { toastr.info(i18n.t('toast.copyFailed')); });
                    };
                    $scope.locked = function() {
                        return $scope.isProcessing.val || !!($scope.job && $scope.job.phase === 'preview');
                    };

                    $scope.createDownLink = function() {
                        $scope.downUrl = '';
                        var params = parameters();
                        if (!params) return;
                        $scope.downUrl = base + Object.keys(params).map(function(key) {
                            return key + '=' + encodeURIComponent(params[key]);
                        }).join('&');
                    };

                    $scope.download = function(preview, stream) {
                        if ($scope.locked() || !$scope.url) return;
                        var params = parameters();
                        if (!params) return;
                        if ($scope.job && $scope.job.phase === 'failed') $scope.job.cancel();
                        params.preview = !!preview;
                        if (stream) params.stream = true;
                        source = params.url;
                        $scope.downloadedFiles.val = 0;
                        $scope.totalFiles.val = 0;
                        $scope.fallbackUrl.val = '';
                        $scope.job = downGitService.downloadZippedFiles(params, {
                            isProcessing: $scope.isProcessing,
                            downloadedFiles: $scope.downloadedFiles,
                            totalFiles: $scope.totalFiles,
                            fallback: $scope.fallbackUrl
                        }, toastr);
                    };

                    if ($routeParams.url) {
                        $scope.url = $routeParams.url;
                        $scope.download();
                    }

                }],
            });
    }
]);
