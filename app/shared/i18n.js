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
            'engine.list': '无法读取文件清单，请检查路径和网络。',
            'engine.limit': 'GitHub API 请求已达限额，请稍后重试。',
            'engine.forbidden': 'GitHub 拒绝访问，请确认仓库和目录已公开。',
            'engine.missing': '未找到目录，请检查分支和路径。',
            'engine.retryAt': '建议重试时间（本地）：',
            'engine.cached': '已复用最近 30 秒内的清单',
            'engine.refresh': '刷新清单',
            'engine.empty': '没有可下载的文件。',
            'engine.pack': '打包或保存失败，请重试。',
            'engine.incomplete': '目录清单不完整，请改选较小的子目录。',
            'engine.failed': '文件下载失败，请重试或保存已下载的文件。',
            'lfs.pointer': 'Git LFS 指针格式无效或不支持',
            'lfs.download': '无法获取 Git LFS 原文件',
            'lfs.size': 'Git LFS 文件大小不匹配',
            'lfs.hash': 'Git LFS 文件 SHA-256 不匹配',
            'lfs.verify': 'Git LFS 校验失败',
            'lfs.unavailable': '需要 HTTPS 或 localhost 才能验证 Git LFS 文件',
            'lfs.unknown': '大小待确认',
            'phase.listing': '正在读取清单',
            'phase.preview': '选择要下载的文件',
            'phase.downloading': '正在下载',
            'phase.packing': '正在打包',
            'phase.done': '已交给浏览器保存',
            'phase.failed': '下载未完成',
            'phase.cancelled': '已取消',
            'phase.redirect': '已请求浏览器下载整仓',
            'ux.folder': '只需要部分文件？选择「预览并选择」。',
            'ux.file': '大文件建议流式保存，直接写入磁盘，不经过加速通道。',
            'ux.find': '搜索文件名或路径',
            'ux.type': '全部类型',
            'ux.noext': '无扩展名',
            'ux.sort': '排序方式',
            'ux.original': '原始顺序',
            'ux.name': '路径 A–Z',
            'ux.size': '大小从大到小',
            'ux.reset': '清除筛选',
            'ux.matches': '匹配',
            'ux.only': '仅选匹配项',
            'ux.all': '全选匹配项',
            'ux.none': '取消勾选匹配项',
            'ux.selected': '已选（含隐藏项）',
            'ux.empty': '没有匹配文件。',
            'ux.stream': '建议流式保存 ZIP：直连 GitHub，边下载边写入磁盘。',
            'ux.normal': '下载所选文件将生成一个 ZIP。',
            'ux.limit': '超出内存模式上限：',
            'ux.split': '请减少勾选数量，分批下载。',
            'ux.success': '成功',
            'ux.recover': '重试只下载失败项。保存成功项会生成不完整的 ZIP。',
            'ux.direct': '直连写入中断后需从头下载，请重新选择保存位置。',
            'job.all': '全选',
            'job.none': '全不选',
            'job.prev': '上一页',
            'job.next': '下一页',
            'job.large': '打包需要较多内存，建议分批下载。',
            'job.budget': '超出本次下载大小上限，请分批选择或单独获取大文件。',
            'job.eta': '预计还需',
            'job.active': '正在传输',
            'job.budgetLabel': '本次上限',
            'phase.picking': '请选择保存位置',
            'phase.committing': '正在完成写入',
            'job.streamFile': '流式保存（直连）',
            'job.streamZip': '流式保存 ZIP（直连）',
            'job.restart': '重新选择位置并从头下载',
            'job.writeFailed': '无法写入，请检查权限、文件名和磁盘空间。',
            'job.zipLimit': '超过 ZIP32 限制，请分批下载。',
            'job.changed': '文件大小与目录清单不符，请刷新目录后重新下载。',
            'job.streamNetwork': '直连传输失败，请重新下载。',
            'job.countLimit': '每个 ZIP 最多选择 65,534 个文件。',
            'job.failures': '失败文件',
            'job.copy': '复制失败清单',
            'job.start': '下载所选',
            'job.retry': '重试',
            'job.save': '保存成功项',
            'job.cancel': '取消',
            'job.name': '另存为',
            'job.nameHint': '留空使用原名；以 .zip 结尾时打包',
            'job.keep': '在 ZIP 中保留最外层目录',
            'job.root': '重命名最外层目录（可选）',
            'job.hint': '命名设置也会写入分享链接，不适用于整仓下载。分享链接不含勾选结果。',
            'job.history': '最近下载（仅本机）',
            'job.clear': '清空记录',
            'job.preview': '预览并选择',

            'meta.title': 'DownGit · 一键下载 GitHub 文件与目录',
            'meta.description': '一键下载 GitHub 文件或整个目录：单个文件直接保存，多个文件打包成 ZIP，无需 clone、无需登录。',

            'brand.home': 'DownGit 首页',
            'lang.label': '切换语言',

            'hero.title1': '把 GitHub 文件与目录',
            'hero.title2': '一键保存到本地',
            'hero.sub': '粘贴公开仓库链接，下载单个文件或挑选目录中的内容。无需登录或克隆仓库。',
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
            'form.whole': '下载整个目录',
            'ux.chosen': '已选',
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

            'card.note': '浏览器本地打包，可在高级设置中关闭加速通道',

            'advanced.summary': '高级设置',
            'advanced.sub': '命名、历史与加速',
            'advanced.xgetAria': '加速通道地址',
            'advanced.save': '保存',
            'advanced.hint': '默认走上面的公共通道；改成自己的域名可更稳。文件直连超时或失败时自动改走这里；保存空值则只用直连。',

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
            'engine.list': 'Cannot read the file list. Check the path and connection.',
            'engine.limit': 'GitHub API rate limit reached. Try again later.',
            'engine.forbidden': 'GitHub denied access. Check whether the repository and folder are public.',
            'engine.missing': 'Folder not found. Check the branch and path.',
            'engine.retryAt': 'Suggested retry time (local):',
            'engine.cached': 'Reused a listing from the last 30 seconds',
            'engine.refresh': 'Refresh list',
            'engine.empty': 'No files available to download.',
            'engine.pack': 'Could not package or save files. Please retry.',
            'engine.incomplete': 'Incomplete listing. Try a smaller folder.',
            'engine.failed': 'File download failed. Retry or save available files.',
            'lfs.pointer': 'Invalid or unsupported Git LFS pointer',
            'lfs.download': 'Git LFS object unavailable',
            'lfs.size': 'Git LFS size mismatch',
            'lfs.hash': 'Git LFS SHA-256 mismatch',
            'lfs.verify': 'Git LFS verification failed',
            'lfs.unavailable': 'Use HTTPS or localhost to verify Git LFS files',
            'lfs.unknown': 'Size unconfirmed',
            'phase.listing': 'Reading file list',
            'phase.preview': 'Choose files',
            'phase.downloading': 'Downloading',
            'phase.packing': 'Creating ZIP',
            'phase.done': 'Sent to browser for saving',
            'phase.failed': 'Download incomplete',
            'phase.cancelled': 'Cancelled',
            'phase.redirect': 'Repository download requested',
            'ux.folder': 'Use Preview & select to download specific files.',
            'ux.file': 'For large files, stream directly to disk without acceleration.',
            'ux.find': 'Search names or paths',
            'ux.type': 'All types',
            'ux.noext': 'No extension',
            'ux.sort': 'Sort by',
            'ux.original': 'Original order',
            'ux.name': 'Path A–Z',
            'ux.size': 'Largest first',
            'ux.reset': 'Clear filters',
            'ux.matches': 'Matching',
            'ux.only': 'Select only matches',
            'ux.all': 'Select matches',
            'ux.none': 'Deselect matches',
            'ux.selected': 'Selected incl. hidden',
            'ux.empty': 'No matching files.',
            'ux.stream': 'Recommended: stream the ZIP directly from GitHub to disk.',
            'ux.normal': 'Download the selection as one ZIP.',
            'ux.limit': 'In-memory limit exceeded:',
            'ux.split': 'Select fewer files and download in batches.',
            'ux.success': 'Succeeded',
            'ux.recover': 'Retry downloads only failed files. Saving successful files creates an incomplete ZIP.',
            'ux.direct': 'Streaming cannot resume. Choose a destination to restart.',
            'job.all': 'Select all',
            'job.none': 'Select none',
            'job.prev': 'Previous',
            'job.next': 'Next',
            'job.large': 'Packing may use a lot of memory. Consider smaller batches.',
            'job.budget': 'Download size limit exceeded. Choose a smaller batch or fetch large files separately.',
            'job.eta': 'Estimated time left:',
            'job.active': 'Transferring',
            'job.budgetLabel': 'Batch limit:',
            'phase.picking': 'Choose where to save',
            'phase.committing': 'Finishing write',
            'job.streamFile': 'Stream to disk (direct)',
            'job.streamZip': 'Stream ZIP to disk (direct)',
            'job.restart': 'Choose location and restart',
            'job.writeFailed': 'Unable to write. Check permissions, filename and disk space.',
            'job.zipLimit': 'ZIP32 limit exceeded. Choose smaller batches.',
            'job.changed': 'File size differs from the listing. Refresh the directory and download again.',
            'job.streamNetwork': 'Direct transfer failed. Please restart.',
            'job.countLimit': 'Select up to 65,534 files per ZIP.',
            'job.failures': 'Failed files',
            'job.copy': 'Copy failed paths',
            'job.start': 'Download selected',
            'job.retry': 'Retry',
            'job.save': 'Save available files',
            'job.cancel': 'Cancel',
            'job.name': 'Save as',
            'job.nameHint': 'Original name by default; end in .zip to archive',
            'job.keep': 'Keep top-level folder in ZIP',
            'job.root': 'Rename top-level folder (optional)',
            'job.hint': 'Names apply to share links too, except for whole repositories. File selections are not shared.',
            'job.history': 'Recent downloads (local)',
            'job.clear': 'Clear history',
            'job.preview': 'Preview & select',

            'meta.title': 'DownGit · Download GitHub files and folders',
            'meta.description': 'Download a single GitHub file or a whole folder in one click: files save directly, folders are zipped in the browser. No clone, no sign-in.',

            'brand.home': 'DownGit home',
            'lang.label': 'Switch language',

            'hero.title1': 'Save GitHub files & folders',
            'hero.title2': 'in one click',
            'hero.sub': 'Paste a public repository link and pick the files you need. No sign-in or clone required.',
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
            'form.whole': 'Download folder',
            'ux.chosen': 'Selected',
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

            'card.note': 'Pack locally in your browser. Disable the accelerator in Advanced.',

            'advanced.summary': 'Advanced',
            'advanced.sub': 'Names, history & routing',
            'advanced.xgetAria': 'Accelerator address',
            'advanced.save': 'Save',
            'advanced.hint': 'Uses the public accelerator above by default; a domain of your own is more reliable. A file that times out or fails on a direct connection retries through it. Save an empty value to use direct connections only.',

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
