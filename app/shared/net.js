/***********************************************************
* DownGit network route layer                              *
* Direct connection first; when a file is slow or failing, *
* the same file is raced through an xget instance.         *
***********************************************************/

var downGitNetModule = angular.module('downGitNetModule', [
    'downGitI18nModule',
]);

downGitNetModule.constant('netRouteDefaults', {
    /* 默认加速通道。换成自己的自建实例域名即可（例如 'https://xget.example.com'）。
       留空 = 默认不启用；页面上的输入框可以随时覆盖，保存空值 = 关闭。 */
    xgetBase: 'https://xget.xi-xu.me',
    storageKey: 'downgit.xgetBase',
    hedgeDelayMs: 1500,
    timeoutMs: 9000,
    maxRounds: 2,
    breakerWindowMs: 60000,
    breakerThreshold: 3,
    breakerCooldownMs: 20000,
    xgetCooldownMs: 300000
});

downGitNetModule.factory('netRoute', [
    '$q',
    '$window',
    'netRouteDefaults',
    'i18n',

    function ($q, $window, DEFAULTS, i18n) {
        var state = {
            xgetBase: normalizeBase(DEFAULTS.xgetBase),
            directFails: [],
            directOpenUntil: 0,
            xgetFails: 0,
            xgetOpenUntil: 0
        };

        try {
            var saved = $window.localStorage.getItem(DEFAULTS.storageKey);
            /* 有保存过就尊重保存值（保存空串 = 用户关掉了加速通道） */
            if (saved !== null) {
                state.xgetBase = normalizeBase(saved);
            }
        } catch (e) {}

        function normalizeBase(base) {
            return (base || '').toString().trim().replace(/\/+$/, '');
        }

        function getXgetBase() {
            return state.xgetBase;
        }

        function getDefaultXgetBase() {
            return normalizeBase(DEFAULTS.xgetBase);
        }

        function setXgetBase(base) {
            state.xgetBase = normalizeBase(base);
            state.xgetFails = 0;
            state.xgetOpenUntil = 0;
            try {
                $window.localStorage.setItem(DEFAULTS.storageKey, state.xgetBase);
            } catch (e) {}
            return state.xgetBase;
        }

        /* 把 GitHub 原始地址映射成 xget 的 /gh/ 网关地址，无法映射时返回 null */
        function toXget(url) {
            if (!state.xgetBase || !url) {
                return null;
            }
            var base = state.xgetBase;
            var m;
            if ((m = /^https?:\/\/raw\.githubusercontent\.com\/([^\/]+)\/([^\/]+)\/([^\/]+)\/(.+)$/.exec(url))) {
                return base + '/gh/' + m[1] + '/' + m[2] + '/raw/' + m[3] + '/' + m[4];
            }
            if ((m = /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/raw\/([^\/]+)\/(.+)$/.exec(url))) {
                return base + '/gh/' + m[1] + '/' + m[2] + '/raw/' + m[3] + '/' + m[4];
            }
            if ((m = /^https?:\/\/github\.com\/([^\/]+)\/([^\/]+)\/archive\/(.+)$/.exec(url))) {
                return base + '/gh/' + m[1] + '/' + m[2] + '/archive/' + m[3];
            }
            if ((m = /^https?:\/\/codeload\.github\.com\/([^\/]+)\/([^\/]+)\/zip\/(.+)$/.exec(url))) {
                return base + '/gh/' + m[1] + '/' + m[2] + '/archive/' + m[3] + '.zip';
            }
            return null;
        }

        function xhrGet(url, opts) {
            var deferred = $q.defer();
            var settled = false;
            var xhr = new $window.XMLHttpRequest();
            var startedAt = Date.now();

            function finish(result) {
                if (settled) {
                    return;
                }
                settled = true;
                deferred.resolve(result);
            }

            try {
                xhr.open('GET', url, true);
                xhr.responseType = opts.responseType || 'arraybuffer';
                xhr.timeout = opts.timeoutMs || DEFAULTS.timeoutMs;
                if (opts.onProgress) {
                    xhr.onprogress = opts.onProgress;
                }
                xhr.onload = function () {
                    var ok = xhr.status >= 200 && xhr.status < 300;
                    finish({
                        ok: ok,
                        status: xhr.status,
                        data: xhr.response,
                        url: url,
                        via: opts.via,
                        ms: Date.now() - startedAt,
                        error: ok ? null : ('HTTP ' + xhr.status)
                    });
                };
                xhr.onerror = function () {
                    finish({ok: false, status: 0, url: url, via: opts.via, ms: Date.now() - startedAt, error: 'network error'});
                };
                xhr.ontimeout = function () {
                    finish({ok: false, status: 408, url: url, via: opts.via, ms: Date.now() - startedAt, error: 'timeout'});
                };
                xhr.onabort = function () {
                    finish({ok: false, status: 0, aborted: true, url: url, via: opts.via, ms: Date.now() - startedAt, error: 'aborted'});
                };
                xhr.send();
            } catch (e) {
                finish({ok: false, status: 0, url: url, via: opts.via, ms: 0, error: (e && e.message) || 'request failed'});
            }

            return {
                promise: deferred.promise,
                abort: function () {
                    if (!settled) {
                        try {
                            xhr.abort();
                        } catch (e) {}
                    }
                },
                isSettled: function () {
                    return settled;
                }
            };
        }

        /* 404/403/410 是终态：重试或换通道都没有意义 */
        function isTerminal(result) {
            var s = result && result.status;
            return s === 401 || s === 403 || s === 404 || s === 410;
        }

        function isTransient(result) {
            if (!result || result.ok || result.aborted) {
                return false;
            }
            if (isTerminal(result)) {
                return false;
            }
            var s = result.status || 0;
            return s === 0 || s === 408 || s === 429 || s >= 500;
        }

        function noteDirect(ok) {
            var now = Date.now();
            if (ok) {
                state.directFails = [];
                state.directOpenUntil = 0;
                return;
            }
            state.directFails.push(now);
            state.directFails = state.directFails.filter(function (t) {
                return now - t < DEFAULTS.breakerWindowMs;
            });
            if (state.directFails.length >= DEFAULTS.breakerThreshold) {
                state.directOpenUntil = now + DEFAULTS.breakerCooldownMs;
                state.directFails = [];
            }
        }

        function directBroken() {
            return state.directOpenUntil > Date.now();
        }

        function noteXget(ok) {
            if (ok) {
                state.xgetFails = 0;
                return;
            }
            state.xgetFails++;
            if (state.xgetFails >= 2) {
                state.xgetOpenUntil = Date.now() + DEFAULTS.xgetCooldownMs;
                state.xgetFails = 0;
            }
        }

        function xgetCooling() {
            return state.xgetOpenUntil > Date.now();
        }

        function runOnce(url, opts) {
            var deferred = $q.defer();
            var hedgeUrl = (opts.hedgeUrl !== undefined) ? opts.hedgeUrl : toXget(url);
            if (opts.hedge === false) {
                hedgeUrl = null;
            }
            var canHedge = !!hedgeUrl && !xgetCooling();

            var primary = xhrGet(url, angular.extend({}, opts, {via: 'direct'}));
            var secondary = null;
            var hedgeTimer = null;
            var done = false;
            var primaryResult = null;
            var secondaryResult = null;

            function stopTimer() {
                if (hedgeTimer) {
                    $window.clearTimeout(hedgeTimer);
                    hedgeTimer = null;
                }
            }

            function winner(result) {
                if (done) {
                    return;
                }
                done = true;
                stopTimer();
                if (!primary.isSettled()) {
                    primary.abort();
                }
                if (secondary && !secondary.isSettled()) {
                    secondary.abort();
                }
                deferred.resolve(result);
            }

            function settlePrimary(result) {
                primaryResult = result;
                /* 404/403 之类的终态不算"直连坏了"，否则几次打错文件名就会触发跳闸 */
                if (result.ok || !result.aborted) {
                    noteDirect(result.ok || isTerminal(result));
                }
                if (result.ok || isTerminal(result) || !canHedge) {
                    winner(result);
                    return;
                }
                if (!secondary) {
                    startHedge();
                }
                if (secondaryResult) {
                    winner(result);
                }
            }

            function settleSecondary(result) {
                secondaryResult = result;
                if (result.ok || !result.aborted) {
                    noteXget(result.ok || isTerminal(result));
                }
                if (result.ok) {
                    winner(result);
                    return;
                }
                if (primaryResult) {
                    winner(primaryResult);
                }
            }

            function startHedge() {
                if (secondary || done) {
                    return;
                }
                secondary = xhrGet(hedgeUrl, angular.extend({}, opts, {via: 'xget'}));
                secondary.promise.then(settleSecondary);
            }

            if (canHedge) {
                if (directBroken()) {
                    startHedge();
                } else {
                    hedgeTimer = $window.setTimeout(startHedge, DEFAULTS.hedgeDelayMs);
                }
            }

            primary.promise.then(settlePrimary);

            return deferred.promise;
        }

        function get(url, opts) {
            opts = opts || {};
            var rounds = opts.rounds || DEFAULTS.maxRounds;

            function attempt(n) {
                return runOnce(url, opts).then(function (result) {
                    if (result.ok || result.aborted || isTerminal(result) || n >= rounds) {
                        return result;
                    }
                    return attempt(n + 1);
                });
            }

            return attempt(1);
        }

        function describe(result) {
            if (result.ok) {
                return 'OK';
            }
            if (result.status === 0) {
                return result.aborted ? i18n.t('net.cancelled') : i18n.t('net.connFailed');
            }
            if (result.status === 408) {
                return i18n.t('net.timeout');
            }
            if (result.status === 404) {
                return i18n.t('net.notFound');
            }
            if (result.status === 403) {
                return i18n.t('net.forbidden');
            }
            if (result.status === 429) {
                return i18n.t('net.rateLimited');
            }
            return 'HTTP ' + result.status;
        }

        return {
            get: get,
            toXget: toXget,
            getXgetBase: getXgetBase,
            getDefaultXgetBase: getDefaultXgetBase,
            setXgetBase: setXgetBase,
            isTerminal: isTerminal,
            isTransient: isTransient,
            describe: describe,
            stats: function () {
                return {
                    xgetBase: state.xgetBase,
                    directBroken: directBroken(),
                    xgetCooling: xgetCooling()
                };
            }
        };
    }
]);
