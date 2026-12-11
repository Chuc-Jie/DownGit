/***********************************************************
* DownGit i18n                                             *
* 界面文案的唯一来源：中文（zh-CN）与英文（en）都在这里。     *
* 页面用 t / tHtml 取文案，切换语言即时生效并记住上次选择。   *
***********************************************************/

var downGitI18nModule = angular.module('downGitI18nModule', []);

downGitI18nModule.constant('i18nSettings', {
    storageKey: 'downgit.lang',
    defaultLocale: 'zh-CN',
    locales: [
        { id: 'zh-CN', label: '中文', htmlLang: 'zh-CN' },
        { id: 'en', label: 'EN', htmlLang: 'en' }
    ],
    messages: {
        'zh-CN': {
            'meta.title': 'DownGit · 一键下载 GitHub 文件与目录',
            'meta.description': '一键下载 GitHub 文件或整个目录：单个文件直接保存，多个文件打包成 ZIP，无需 clone、无需登录。',

            'brand.home': 'DownGit 首页',
            'lang.label': '切换语言',

            'hero.title1': '把 GitHub 文件与目录',
            'hero.title2': '一键保存到本地',
            'hero.sub': '粘贴链接即可下载，无需 clone，无需登录。支持任意公开仓库的单个文件与整个目录。',
            'hero.feature.files': '文件与目录',
            'hero.feature.failover': '失败自动换线',
            'hero.feature.zip': '浏览器内打包',
            'hero.repo': '源码在 GitHub',

            'form.label': 'GitHub 链接',
            'form.inputAria': 'GitHub 文件或目录链接',
            'form.clear': '清空链接',
            'form.paste': '粘贴',
            'form.hint': '支持 <code>tree</code> 目录与 <code>blob</code> 文件链接',
            'form.example': '用示例试一试',
            'form.submit': '开始下载',
            'form.share': '生成分享链接',

            'progress.downloading': '正在下载',
            'progress.files': '个文件',
            'progress.reading': '正在读取目录…',

            'result.label': '分享链接',
            'result.copy': '复制链接',
            'result.copied': '已复制',
            'result.aria': '生成的分享链接',

            'fallback.lead': '直连下载不通？',
            'fallback.link': '改走加速通道下载整仓',

            'card.note': '下载与打包都在浏览器内完成，文件不经服务器中转',

            'advanced.summary': '高级设置',
            'advanced.sub': '加速通道（xget）',
            'advanced.xgetAria': '加速通道地址',
            'advanced.save': '保存',
            'advanced.hint': '默认走上面的公共通道；改成自己的域名可更稳。文件直连超时或失败时自动改走这里，成功的文件照常打包；保存空值则只用直连。',

            'toast.invalidUrl': '链接无效：请使用 github.com 上的 tree（目录）或 blob（文件）链接。',
            'toast.clipboardBlocked': '浏览器不允许自动读取剪贴板，请用 Ctrl+V 粘贴',
            'toast.clipboardUnsupported': '当前浏览器不支持自动粘贴，请用 Ctrl+V 粘贴',
            'toast.copyFailed': '复制失败，请手动选中链接复制',
            'toast.xgetSaved': '加速通道已保存',
            'toast.xgetCleared': '已清空，只用直连',
            'toast.dirUnexpected': '目录列表返回了意外的内容，可能触发了 GitHub API 限流。',
            'toast.listFailed': '读取目录失败{status}，可能是 GitHub API 限流或网络问题，请稍后重试。',
            'toast.filesFailed': '{count} 个文件下载失败: {list}{more}',
            'toast.filesFailedMore': ' 等',
            'toast.noFiles': '没有文件下载成功，未生成压缩包。',
            'toast.downloadFailed': '下载失败: {reason}',

            'net.cancelled': '已取消',
            'net.connFailed': '连接失败',
            'net.timeout': '超时',
            'net.notFound': '文件不存在 (404)',
            'net.forbidden': '被拒绝 (403)',
            'net.rateLimited': '触发限流 (429)'
        },

        'en': {
            'meta.title': 'DownGit · Download GitHub files and folders',
            'meta.description': 'Download a single GitHub file or a whole folder in one click: files save directly, folders are zipped in the browser. No clone, no sign-in.',

            'brand.home': 'DownGit home',
            'lang.label': 'Switch language',

            'hero.title1': 'Save GitHub files & folders',
            'hero.title2': 'in one click',
            'hero.sub': 'Paste a link and download — no clone, no sign-in. Works with single files and whole folders in any public repository.',
            'hero.feature.files': 'Files & folders',
            'hero.feature.failover': 'Auto failover',
            'hero.feature.zip': 'Zipped in browser',
            'hero.repo': 'Source on GitHub',

            'form.label': 'GitHub link',
            'form.inputAria': 'GitHub file or folder link',
            'form.clear': 'Clear link',
            'form.paste': 'Paste',
            'form.hint': 'Works with <code>tree</code> folders and <code>blob</code> file links',
            'form.example': 'Try an example',
            'form.submit': 'Download',
            'form.share': 'Create share link',

            'progress.downloading': 'Downloading',
            'progress.files': 'files',
            'progress.reading': 'Reading the folder…',

            'result.label': 'Share link',
            'result.copy': 'Copy link',
            'result.copied': 'Copied',
            'result.aria': 'Generated share link',

            'fallback.lead': 'Direct download not working? ',
            'fallback.link': 'Download the whole repo through the accelerator',

            'card.note': 'Everything runs in your browser — files never pass through a server',

            'advanced.summary': 'Advanced',
            'advanced.sub': 'Accelerator (xget)',
            'advanced.xgetAria': 'Accelerator address',
            'advanced.save': 'Save',
            'advanced.hint': 'Uses the public accelerator above by default; a domain of your own is more reliable. A file that times out or fails on a direct connection retries through it, and successful files are still zipped. Save an empty value to use direct connections only.',

            'toast.invalidUrl': 'Invalid link: use a tree (folder) or blob (file) link on github.com.',
            'toast.clipboardBlocked': 'The browser blocked clipboard access — press Ctrl+V to paste',
            'toast.clipboardUnsupported': "This browser can't paste automatically — press Ctrl+V",
            'toast.copyFailed': 'Copy failed — select the link and copy it manually',
            'toast.xgetSaved': 'Accelerator saved',
            'toast.xgetCleared': 'Cleared — direct connections only',
            'toast.dirUnexpected': 'The folder listing returned unexpected content — the GitHub API may be rate-limiting.',
            'toast.listFailed': 'Failed to read the folder{status} — the GitHub API may be rate-limiting, or the network failed. Please try again later.',
            'toast.filesFailed.one': '1 file failed to download: {list}{more}',
            'toast.filesFailed': '{count} files failed to download: {list}{more}',
            'toast.filesFailedMore': ' and more',
            'toast.noFiles': 'No files were downloaded, so no ZIP was created.',
            'toast.downloadFailed': 'Download failed: {reason}',

            'net.cancelled': 'Cancelled',
            'net.connFailed': 'Connection failed',
            'net.timeout': 'Timed out',
            'net.notFound': 'File not found (404)',
            'net.forbidden': 'Forbidden (403)',
            'net.rateLimited': 'Rate limited (429)'
        }
    }
});

downGitI18nModule.factory('i18n', [
    '$rootScope',
    '$window',
    '$document',
    '$sce',
    'i18nSettings',

    function ($rootScope, $window, $document, $sce, SETTINGS) {
        var messages = SETTINGS.messages;
        var locales = SETTINGS.locales;
        var fallbackLocale = SETTINGS.defaultLocale;

        function isSupported(id) {
            for (var i = 0; i < locales.length; i++) {
                if (locales[i].id === id) {
                    return true;
                }
            }
            return false;
        }

        function htmlLangOf(id) {
            for (var i = 0; i < locales.length; i++) {
                if (locales[i].id === id) {
                    return locales[i].htmlLang || locales[i].id;
                }
            }
            return fallbackLocale;
        }

        function readStorage() {
            try {
                return $window.localStorage.getItem(SETTINGS.storageKey);
            } catch (e) {
                return null;
            }
        }

        function writeStorage(id) {
            try {
                $window.localStorage.setItem(SETTINGS.storageKey, id);
            } catch (e) {}
        }

        /* 分享链接支持 #/home?url=...&lang=en：带在 hash 的 query 里也能读到 */
        function readUrlLocale() {
            var sources = [];
            try {
                sources.push(($window.location.search || '').replace(/^\?/, ''));
                var hash = $window.location.hash || '';
                var mark = hash.indexOf('?');
                if (mark >= 0) {
                    sources.push(hash.slice(mark + 1));
                }
            } catch (e) {}

            for (var s = 0; s < sources.length; s++) {
                var pairs = sources[s].split('&');
                for (var i = 0; i < pairs.length; i++) {
                    var eq = pairs[i].indexOf('=');
                    var name = eq >= 0 ? pairs[i].slice(0, eq) : pairs[i];
                    if (name !== 'lang') {
                        continue;
                    }
                    var value = eq >= 0 ? pairs[i].slice(eq + 1) : '';
                    try {
                        value = decodeURIComponent(value.replace(/\+/g, ' '));
                    } catch (e) {}
                    if (isSupported(value)) {
                        return value;
                    }
                }
            }
            return null;
        }

        function detectFromNavigator() {
            var langs = ($window.navigator && $window.navigator.languages) ||
                [($window.navigator && $window.navigator.language) || ''];
            for (var i = 0; i < langs.length; i++) {
                var tag = String(langs[i] || '').toLowerCase();
                if (tag.indexOf('zh') === 0) {
                    return 'zh-CN';
                }
                if (tag.indexOf('en') === 0) {
                    return 'en';
                }
            }
            return fallbackLocale;
        }

        function resolveInitialLocale() {
            var fromUrl = readUrlLocale();
            if (fromUrl) {
                return fromUrl;
            }
            var saved = readStorage();
            if (saved && isSupported(saved)) {
                return saved;
            }
            return detectFromNavigator();
        }

        var state = { locale: resolveInitialLocale() };

        function interpolate(template, params) {
            if (!params) {
                return template;
            }
            return String(template).replace(/\{(\w+)\}/g, function (match, name) {
                return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match;
            });
        }

        function t(key, params) {
            var lookup = key;
            /* 英文需要区分单复数：params.count === 1 时优先用 <key>.one */
            if (params && params.count === 1) {
                lookup = key + '.one';
            }

            var table = messages[state.locale] || {};
            var fallback = messages[fallbackLocale] || {};
            var template = table[lookup];

            if (template === undefined) {
                template = fallback[lookup];
            }
            if (template === undefined && lookup !== key) {
                template = table[key];
                if (template === undefined) {
                    template = fallback[key];
                }
            }
            if (template === undefined) {
                template = key;
            }
            return interpolate(template, params);
        }

        function tHtml(key, params) {
            return $sce.trustAsHtml(t(key, params));
        }

        /* 标题、description、<html lang> 跟着语言走，分享出去的页面元信息也是对的 */
        function applyDocumentChrome() {
            var doc = $document[0];
            if (!doc) {
                return;
            }
            if (doc.documentElement) {
                doc.documentElement.setAttribute('lang', htmlLangOf(state.locale));
            }
            var title = t('meta.title');
            if (title) {
                doc.title = title;
            }
            var description = doc.querySelector('meta[name="description"]');
            if (description) {
                description.setAttribute('content', t('meta.description'));
            }
        }

        function setLocale(id) {
            if (!isSupported(id)) {
                return state.locale;
            }
            state.locale = id;
            writeStorage(id);
            applyDocumentChrome();
            $rootScope.$broadcast('i18n:locale-changed', id);
            return id;
        }

        function getLocale() {
            return state.locale;
        }

        applyDocumentChrome();

        return {
            locales: locales,
            t: t,
            tHtml: tHtml,
            getLocale: getLocale,
            setLocale: setLocale,
            isSupported: isSupported
        };
    }
]);
