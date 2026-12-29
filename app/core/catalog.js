// Public GitHub URLs and file manifests. All paths stay decoded until a request is built.
(function (root) {
    'use strict';

    const encodePath = path => path.split('/').map(encodeURIComponent).join('/');
    const validPart = part => part && part !== '.' && part !== '..' && !/[\/\\\x00]/.test(part);

    function parse(value) {
        const url = new URL(value);
        const raw = url.hostname === 'raw.githubusercontent.com';
        if ((!raw && url.hostname !== 'github.com') || !/^https?:$/.test(url.protocol) ||
            url.port || url.username || url.password) throw new TypeError('Invalid GitHub URL');

        const parts = url.pathname.replace(/\/+$/, '').slice(1).split('/').map(decodeURIComponent);
        const owner = parts.shift();
        const repo = parts.shift();
        const route = raw ? 'raw' : parts.shift();
        const ref = route ? parts.shift() : 'HEAD';
        if (!validPart(owner) || !validPart(repo) || !ref || !ref.split('/').every(validPart) ||
            !parts.every(validPart) ||
            (route !== undefined && !['blob', 'raw', 'tree'].includes(route)) ||
            ((route === 'blob' || route === 'raw') && !parts.length)) {
            throw new TypeError('Invalid GitHub path');
        }

        const base = encodePath(owner + '/' + repo);
        return {
            kind: !parts.length ? 'repo' : route === 'tree' ? 'tree' : 'blob',
            name: parts[parts.length - 1] || (route ? ref.split('/').pop() : repo),
            ref, path: parts.join('/'),
            raw: 'https://raw.githubusercontent.com/' + base + '/',
            api: 'https://api.github.com/repos/' + base,
            archiveUrl: 'https://github.com/' + base + '/archive/' + encodePath(ref) + '.zip',
            codeloadUrl: 'https://codeload.github.com/' + base + '/zip/' + encodePath(ref)
        };
    }

    function incomplete() {
        throw Object.assign(new Error('Incomplete directory listing'), {code: 'incomplete'});
    }

    async function list(info, get) {
        let {ref, path} = info;
        const rawUrl = file => info.raw + encodePath(ref + '/' + file);
        if (info.kind === 'blob') return [{path: info.name, url: rawUrl(path), size: 0}];

        const contents = dir => get(info.api + '/contents/' + encodePath(dir) + '?ref=' + encodeURIComponent(ref));
        // A slash in an ordinary GitHub link may belong to the ref, not the path.
        let first;
        for (;;) {
            try {
                first = await contents(path);
                break;
            } catch (error) {
                if (error.status !== 404 || !path) throw error;
                const segments = path.split('/');
                ref += '/' + segments.shift();
                path = segments.join('/');
            }
        }

        const prefix = path ? path + '/' : '';
        const files = [];
        function add(full, item) {
            if (!full.startsWith(prefix) || !full.split('/').every(validPart) ||
                !['file', 'blob', 'symlink'].includes(item.type) || item.submodule_git_url ||
                (item.type === 'file' && item.download_url === null)) incomplete();
            files.push({path: full.slice(prefix.length), url: rawUrl(full), size: item.size || 0});
        }

        const canFallback = error => [0, 404, 409, 422, 500, 502, 503, 504].includes(error.status);

        async function fromTree(dir, sha) {
            if (!sha) return false;
            let result;
            try {
                result = await get(info.api + '/git/trees/' + encodeURIComponent(sha) + '?recursive=1');
            } catch (error) {
                // Never consume more API quota on a rate limit, or resume a cancelled job.
                if (!canFallback(error)) throw error;
                return false;
            }
            if (!result || result.truncated || !Array.isArray(result.tree)) return false;
            for (const entry of result.tree) {
                if (entry.type !== 'tree') add((dir ? dir + '/' : '') + entry.path, entry);
            }
            return true;
        }

        async function walk(dir, items) {
            if (!Array.isArray(items) || items.length >= 1000) incomplete();
            const parent = dir ? dir + '/' : '';
            for (const item of items) {
                if (!item.path || !item.path.startsWith(parent) || !validPart(item.path.slice(parent.length))) incomplete();
                if (item.type === 'dir') {
                    if (!await fromTree(item.path, item.sha)) await walk(item.path, await contents(item.path));
                } else {
                    add(item.path, item);
                }
            }
        }

        // Contents omits the directory’s own SHA. For wide roots fetch its parent once
        // rather than issue a separate Trees query per child. Never trust a capped page.
        if (Array.isArray(first) && (first.length >= 1000 || first.filter(i => i.type === 'dir').length > 2)) {
            let sha = ref;
            if (path) {
                const parent = path.split('/').slice(0, -1).join('/');
                let siblings;
                try {
                    siblings = await contents(parent);
                } catch (error) {
                    if (!canFallback(error)) throw error;
                }
                const target = Array.isArray(siblings) && siblings.find(item => item.path === path);
                sha = target && target.sha;
            }
            if (await fromTree(path, sha)) return files;
        }
        await walk(path, first);
        return files;
    }

    root.DownGitUrl = {parse, list};
})(typeof window === 'undefined' ? globalThis : window);
