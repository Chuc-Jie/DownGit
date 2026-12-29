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
    'netRoute', 'i18n', '$rootScope',
    function ($http, $q, $window, netRoute, i18n, $rootScope) {
        'use strict';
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

        function clean(value) {
            const name = String(value || '').replace(/[\\/]/g, '_').trim();
            return /^\.{1,2}$/.test(name) ? '' : name;
        }

        // Only this page shares quota hints and small, successful preview manifests.
        const previews = new Map();
        let blockedUntil = 0;

        function limited(error) {
            if (error.status !== 403 && error.status !== 429) return false;
            const header = name => typeof error.headers === 'function' ? error.headers(name) : null;
            const retry = header('retry-after');
            const exhausted = header('x-ratelimit-remaining') === '0';
            const message = error.data && error.data.message;
            if (error.status === 403 && !exhausted && !retry && !/rate limit/i.test(message)) return false;
            const deadline = retry ? (/^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry)) : 0;
            const reset = exhausted ? Number(header('x-ratelimit-reset')) * 1000 : 0;
            const until = deadline || reset;
            if (Number.isFinite(until) && until > Date.now()) blockedUntil = Math.max(blockedUntil, until);
            return true;
        }

        function downloadZippedFiles(parameters, progress) {
            const params = Object.assign({}, parameters);
            const controller = new AbortController();
            const signal = controller.signal;
            const transfer = $window.DownGitTransfer;
            const job = {
                budget: transfer.budget($window.navigator && $window.navigator.deviceMemory),
                speed: 0, eta: null, active: 0, current: "",
                items: [], failures: [], bytes: 0, totalBytes: 0, percent: 0, error: '',
                canStream: typeof $window.showSaveFilePicker === 'function' && !!$window.ReadableStream,
                cancel, start, retry, refresh, stream, savePartial: () => {
                    if (job.phase === 'failed' && files.size) save();
                }
            };
            const lfs = $window.DownGitLfs;
            const files = new Map();
            const loaded = new Map();
            let info, chosen;
            let excluded = new Set();
            const busy = progress.isProcessing;
            if (busy.val && progress.job) return progress.job;
            if (progress.job) progress.job.cancel();
            progress.job = job;
            progress.downloadedFiles.val = progress.totalFiles.val = 0;
            if (progress.fallback) progress.fallback.val = '';
            list();
            return job;

            function update() {
                $rootScope.$applyAsync();
            }

            function phase(value, error) {
                job.phase = value;
                job.error = error || '';
                busy.val = ['listing', 'downloading', 'packing', 'picking', 'committing'].includes(value);
                update();
            }

            function cancel() {
                if (['done', 'redirect', 'cancelled', 'committing'].includes(job.phase)) return;
                controller.abort();
                files.clear();
                phase('cancelled');
            }

            async function get(url) {
                if (signal.aborted) throw new Error('cancelled');
                if (blockedUntil > Date.now()) throw {limited: true};
                const timeout = $q.defer();
                const abort = () => timeout.resolve();
                signal.addEventListener('abort', abort);
                const timer = setTimeout(abort, 12000);
                try {
                    const result = await $http.get(url, {timeout: timeout.promise});
                    return result.data;
                } catch (error) {
                    if (!signal.aborted && limited(error)) throw {limited: true};
                    throw error;
                } finally {
                    signal.removeEventListener('abort', abort);
                    clearTimeout(timer);
                }
            }

            function refresh() {
                if (job.phase !== 'preview') return;
                params.preview = true;
                excluded = new Set(job.items.filter(item => !item.selected).map(item => item.path));
                list(true);
            }

            async function list(fresh = false) {
                job.retryAt = 0;
                phase('listing');
                try {
                    info = $window.DownGitUrl.parse(params.url);
                    if (info.kind === 'repo') {
                        if (progress.fallback) progress.fallback.val = netRoute.toXget(info.archiveUrl) || '';
                        $window.location = info.codeloadUrl;
                        phase('redirect');
                        return;
                    }
                    if (params.stream && info.kind === 'blob' && job.canStream) {
                        // Open synchronously inside the click, before any network work.
                        job.items = [{path: info.name, url: info.raw + (info.ref + '/' + info.path)
                            .split('/').map(encodeURIComponent).join('/'), size: 0, selected: true}];
                        phase('preview');
                        return stream();
                    }
                    const key = JSON.stringify([info.api, info.ref, info.path]);
                    const cacheable = params.preview && info.kind === 'tree';
                    const entry = cacheable && !fresh && previews.get(key);
                    job.cached = !!entry && entry.expires > Date.now();
                    if (job.cached) {
                        job.items = entry.items.map(item => ({...item, selected: true}));
                    } else {
                        if (info.kind === 'tree') previews.delete(key);
                        const items = await $window.DownGitUrl.list(info, get);
                        if (signal.aborted) return;
                        if (!items.length) return phase('failed', i18n.t('engine.empty'));
                        job.items = items.map(item => ({...item,
                            manifestSize: info.kind === 'tree' ? item.size : undefined,
                            selected: !excluded.has(item.path)}));
                        if (info.kind === 'tree' && job.items.length < 65535 && size(job.items) <= job.budget) {
                            await pool(job.items.filter(item => lfs.candidate(item.size)), inspectPointer);
                            if (signal.aborted) return;
                            if (cacheable && items.length <= 2000 && !job.items.some(item => item.unknown)) {
                                const snapshot = job.items.map(({path, url, size, pointer, manifestSize}) =>
                                    ({path, url, size, pointer, manifestSize}));
                                previews.set(key, {items: snapshot, expires: Date.now() + 30000});
                                if (previews.size > 8) previews.delete(previews.keys().next().value);
                            }
                        }
                    }
                    excluded.clear();
                    job.totalBytes = size(job.items);
                    phase('preview');
                    if (!params.preview) start();
                } catch (error) {
                    if (signal.aborted) return;
                    const key = error.limited ? 'limit' : error.status === 403 ? 'forbidden' :
                        error.status === 404 ? 'missing' : error.code === 'incomplete' ? 'incomplete' : 'list';
                    job.retryAt = error.limited && blockedUntil > Date.now() ? blockedUntil : 0;
                    phase('failed', i18n.t('engine.' + key));
                }
            }

            function size(items) {
                return items.reduce((sum, item) => sum + (item.size || 0), 0);
            }

            function start() {
                if (job.phase !== 'preview') return;
                const selected = job.items.filter(item => item.selected);
                if (!selected.length || selected.length >= 65535 || size(selected) > job.budget) return;
                chosen = selected;
                job.totalBytes = size(chosen);
                progress.totalFiles.val = chosen.length;
                download(chosen);
            }

            function retry() {
                if (job.phase !== 'failed') return;
                if (job.streaming) return stream();
                if (!chosen) return list(true);
                const missing = chosen.filter(item => !files.has(item));
                if (missing.length) download(missing);
                else save();
            }

            function record(item, bytes) {
                job.bytes += bytes - (loaded.get(item) || 0);
                loaded.set(item, bytes);
                job.percent = job.totalBytes ? Math.min(99, Math.floor(100 * job.bytes / job.totalBytes)) :
                    Math.floor(100 * files.size / chosen.length);
                update();
            }

            async function pool(items, visit) {
                let next = 0;
                async function consume() {
                    while (!signal.aborted && next < items.length) await visit(items[next++]);
                }
                await Promise.all(Array.from({length: Math.min(6, items.length)}, consume));
            }

            async function inspectPointer(item) {
                try {
                    const result = await netRoute.get(item.url, {responseType: 'arraybuffer', signal, maxBytes: 1024});
                    if (!result.ok) { item.unknown = true; return; }
                    if (result.data.byteLength !== item.manifestSize) { item.unknown = true; return; }
                    item.pointer = lfs.parse(result.data);
                    if (item.pointer) item.size = item.pointer.size;
                    else item.cached = result.data;
                } catch (error) {
                    item.unknown = true;
                }
            }

            async function fetchFile(item) {
                function resize(bytes) {
                    job.totalBytes += bytes - item.size;
                    item.size = bytes;
                }
                function onProgress(event) {
                    if (signal.aborted || job.phase !== 'downloading') return;
                    if (!item.pointer && lfs.candidate(item.size || event.total)) return;
                    if (!item.pointer && event.lengthComputable) {
                        if (!item.size) resize(event.total);
                    }
                    record(item, event.loaded);
                }
                const excess = {ok: false, reason: 'job.budget'};
                const available = job.budget - job.totalBytes + item.size;
                const options = {responseType: 'arraybuffer', signal, onProgress, maxBytes: available};
                if (item.size > available) return excess;
                if (!item.pointer) {
                    const raw = item.cached ? {ok: true, data: item.cached} : await netRoute.get(item.url, options);
                    if (raw.oversize) return excess;
                    if (!raw.ok || signal.aborted) return raw;
                    if (item.manifestSize != null && raw.data.byteLength !== item.manifestSize) {
                        return {ok: false, reason: 'job.changed'};
                    }
                    try { item.pointer = lfs.parse(raw.data); }
                    catch (error) { return {ok: false, reason: 'lfs.pointer'}; }
                    resize(item.pointer ? item.pointer.size : raw.data.byteLength);
                    if (job.totalBytes > job.budget) return excess;
                    if (!item.pointer) return raw;
                    record(item, 0);
                }
                const media = await netRoute.get(lfs.mediaUrl(item.url), {
                    ...options, hedge: false, maxBytes: Math.min(available, item.pointer.size)
                });
                if (media.oversize) return {ok: false, reason: 'lfs.size'};
                if (!media.ok || signal.aborted) return {...media, reason: 'lfs.download'};
                const error = await lfs.verify(media.data, item.pointer);
                return error ? {ok: false, reason: 'lfs.' + error} : media;
            }

            async function download(pending) {
                phase('downloading');
                job.failures = [];
                progress.downloadedFiles.val = files.size;
                const stop = transfer.meter(job, update);
                signal.addEventListener('abort', stop, {once: true});
                async function visit(item) {
                    let result;
                    try {
                        result = await fetchFile(item);
                    } catch (error) {
                        result = {ok: false, status: 0, error: error.message, reason: item.pointer ? 'lfs.verify' : null};
                    }
                    if (signal.aborted) return;
                    if (result.ok) {
                        files.set(item, new Blob([result.data]));
                        record(item, files.get(item).size);
                    } else {
                        job.failures.push({path: item.path, status: result.status || 0,
                            error: result.reason ? i18n.t(result.reason) : netRoute.describe(result)});
                        record(item, 0);
                    }
                    progress.downloadedFiles.val = files.size + job.failures.length;
                    return result;
                }
                try {
                    await transfer.schedule(pending, visit, job, signal, update);
                } finally {
                    stop();
                    signal.removeEventListener('abort', stop);
                }
                if (signal.aborted) return;
                if (job.failures.length) phase('failed', i18n.t('engine.failed'));
                else save();
            }

            function outputSpec() {
                const custom = clean(params.fileName);
                const directory = info.kind === 'tree';
                const base = clean(info.name) || 'download';
                let name = custom || base;
                const zip = directory || /\.zip$/i.test(custom);
                if (zip) {
                    if (!/\.zip$/i.test(name)) name += '.zip';
                } else {
                    const dot = base.lastIndexOf('.');
                    if (name.lastIndexOf('.') <= 0 && dot > 0) name += base.slice(dot);
                }
                const root = params.rootDirectory;
                const folder = !root || root === 'true' ? base : clean(root);
                const prefix = directory && root !== 'false' && folder ? folder + '/' : '';
                return {name, zip, prefix};
            }

            async function stream() {
                if (!['preview', 'failed'].includes(job.phase) || !job.canStream) return;
                const preview = job.phase === 'preview' && info.kind === 'tree';
                const selected = preview ? job.items.filter(item => item.selected) : (chosen || job.items);
                if (!selected.length || selected.length >= 65535) return;
                const spec = outputSpec();
                if (spec.zip && size(selected) >= 0xffffffff) {
                    phase(preview ? 'preview' : 'failed', i18n.t('job.zipLimit'));
                    return;
                }
                phase('picking');
                let handle;
                try {
                    handle = await $window.showSaveFilePicker({suggestedName: spec.name});
                } catch (error) {
                    if (signal.aborted) return;
                    if (preview) phase('preview', error.name === 'AbortError' ? '' : i18n.t('job.writeFailed'));
                    else if (error.name === 'AbortError') cancel();
                    else { job.streaming = true; phase('failed', i18n.t('job.writeFailed')); }
                    return;
                }
                if (signal.aborted) return;
                chosen = selected;
                files.clear(); loaded.clear();
                job.streaming = true; job.failures = [];
                job.limit = 1; job.bytes = job.percent = 0; job.totalBytes = size(chosen);
                progress.totalFiles.val = chosen.length; progress.downloadedFiles.val = 0;
                phase('downloading');
                const stop = transfer.meter(job, update);
                try {
                    await $window.DownGitStream.save(handle, {
                        ...spec, signal, items: chosen,
                        begin(item) { job.current = item.path; job.active = 1; update(); },
                        progress(item, count, expected) {
                            job.totalBytes += expected - item.size;
                            item.size = expected;
                            record(item, count);
                        },
                        complete() { progress.downloadedFiles.val++; },
                        committing() { phase('committing'); }
                    });
                    job.percent = 100; phase('done');
                } catch (error) {
                    if (signal.aborted) return;
                    const code = error.code;
                    const key = ['size', 'hash', 'pointer'].includes(code) ? 'lfs.' + code :
                        code === 'changed' ? 'job.changed' : code === 'zipLimit' ? 'job.zipLimit' : code === 'streamNetwork' ? 'job.streamNetwork' : 'job.writeFailed';
                    phase('failed', i18n.t(key));
                } finally {
                    stop(); job.active = 0; update();
                }
            }

            async function save() {
                phase('packing');
                job.percent = 0;
                try {
                    const {name, zip, prefix} = outputSpec();
                    let blob;
                    if (zip) {
                        const entries = chosen.filter(item => files.has(item)).map(item => ({
                            path: prefix + item.path, data: files.get(item)
                        }));
                        blob = await $window.packArchive(entries, signal, percent => {
                            if (!signal.aborted) { job.percent = percent; update(); }
                        });
                    } else {
                        blob = new Blob([files.get(chosen[0])], {type: guessMime(name)});
                    }
                    if (signal.aborted) return;
                    $window.saveAs(blob, name);
                    files.clear();
                    job.percent = 100;
                    phase('done');
                } catch (error) {
                    if (!signal.aborted) phase('failed', i18n.t('engine.pack'));
                }
            }
        }

        return {downloadZippedFiles};
    }
]);
