/***********************************************************
* DownGit network route layer                              *
* Race stalled requests; temporarily prefer the winner.   *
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
            xgetOpenUntil: 0,
            xgetWins: 0,
            preferUntil: 0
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
            state.xgetWins = 0;
            state.preferUntil = 0;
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
            var idleTimer;
            var loaded = 0;

            // 只限制等待首字节和传输停滞的时间，不限制正常传输的总时长。
            function tooLarge(bytes) {
                if (opts.maxBytes == null || !(bytes > opts.maxBytes)) return false;
                finish({ok: false, oversize: true, status: 0, via: opts.via, url: url});
                xhr.abort();
                return true;
            }

            function watch(ms) {
                $window.clearTimeout(idleTimer);
                idleTimer = $window.setTimeout(function () {
                    finish({ok: false, status: 408, url: url, via: opts.via, ms: Date.now() - startedAt, error: "timeout"});
                    xhr.abort();
                }, ms);
            }

            function finish(result) {
                if (settled) {
                    return;
                }
                settled = true;
                $window.clearTimeout(idleTimer);
                deferred.resolve(result);
            }

            try {
                xhr.open('GET', url, true);
                xhr.responseType = opts.responseType || 'arraybuffer';
                xhr.onprogress = function (event) {
                    if (settled || event.loaded <= loaded || xhr.status < 200 || xhr.status >= 300) return;
                    if (tooLarge(event.loaded) || (event.lengthComputable && tooLarge(event.total))) return;
                    loaded = event.loaded;
                    watch(opts.stallTimeoutMs || opts.timeoutMs || DEFAULTS.timeoutMs);
                    opts.onProgress(event);
                };
                xhr.onload = function () {
                    var ok = xhr.status >= 200 && xhr.status < 300;
                    if (ok && xhr.response && tooLarge(xhr.response.byteLength)) return;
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
                watch(opts.timeoutMs || DEFAULTS.timeoutMs);
                xhr.send();
            } catch (e) {
                finish({ok: false, status: 0, url: url, via: opts.via, ms: 0, error: (e && e.message) || 'request failed'});
            }

            return {
                promise: deferred.promise,
                abort: function () {
                    if (!settled) {
                        xhr.onabort();
                        try { xhr.abort(); } catch (e) {}
                    }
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

        // 连续三次由加速线路胜出后短暂优先它，随后重新探测直连。
        function preferXget() {
            return state.preferUntil > Date.now() && !xgetCooling();
        }

        function runOnce(url, opts) {
            var deferred = $q.defer();
            var signal = opts.signal;
            var base = state.xgetBase;
            var proxy = opts.hedgeUrl !== undefined ? opts.hedgeUrl : toXget(url);
            var dual = !!proxy && opts.hedge !== false && !xgetCooling();
            var first = dual && preferXget() ? "xget" : "direct";
            var second = first === "direct" ? "xget" : "direct";
            var requests = {};
            var failures = {};
            var timer = null;
            var done = false;

            function stopTimer() {
                $window.clearTimeout(timer);
                timer = null;
            }

            function finish(result) {
                if (done) return;
                done = true;
                stopTimer();
                if (signal) signal.removeEventListener("abort", cancel);
                if (requests.direct) requests.direct.abort();
                if (requests.xget) requests.xget.abort();
                deferred.resolve(result);
            }

            function cancel() {
                finish({ok: false, aborted: true, status: 0, url: url, error: "aborted"});
            }

            function settle(result) {
                if (done) return;
                if (result.oversize) return finish(result);
                var direct = result.via === "direct";
                var terminal = isTerminal(result);
                if (!result.aborted) {
                    if (direct) noteDirect(result.ok || terminal);
                    else if (base === state.xgetBase) noteXget(result.ok || terminal);
                }
                if (result.ok || (direct && terminal) || !dual) {
                    if (result.ok && dual && base === state.xgetBase) {
                        if (direct) {
                            state.xgetWins = 0;
                            state.preferUntil = 0;
                        } else if (first === "direct" && ++state.xgetWins >= DEFAULTS.breakerThreshold) {
                            state.preferUntil = Date.now() + DEFAULTS.breakerCooldownMs;
                            state.xgetWins = 0;
                        }
                    }
                    finish(result);
                    return;
                }
                failures[result.via] = result;
                if (failures.direct && failures.xget) finish(failures.direct);
                else start(second);
            }

            function start(via) {
                if (done || requests[via]) return;
                var target = via === "direct" ? url : proxy;
                requests[via] = xhrGet(target, angular.extend({}, opts, {
                    via: via,
                    onProgress: function (event) {
                        if (done) return;
                        stopTimer();
                        if (opts.onProgress) opts.onProgress(event);
                    }
                }));
                requests[via].promise.then(settle);
            }

            if (signal && signal.aborted) {
                cancel();
                return deferred.promise;
            }
            if (signal) signal.addEventListener("abort", cancel);
            var raceNow = dual && directBroken();
            if (dual && !raceNow) {
                timer = $window.setTimeout(function () { start(second); }, DEFAULTS.hedgeDelayMs);
            }
            start(first);
            if (raceNow) start(second);
            return deferred.promise;
        }

        function get(url, opts) {
            var progress = opts && opts.onProgress;
            var highest = 0;
            opts = angular.extend({}, opts || {}, {
                // 同一文件各路对冲和重试只报告最大已下载量。
                onProgress: function (event) {
                    if (progress && event.loaded > highest) {
                        highest = event.loaded;
                        progress(event);
                    }
                }
            });
            var rounds = opts.rounds || DEFAULTS.maxRounds;

            function attempt(n) {
                return runOnce(url, opts).then(function (result) {
                    if (result.ok || result.aborted || result.oversize || isTerminal(result) || n >= rounds) {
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
