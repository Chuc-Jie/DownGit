const test = require('node:test');
const assert = require('node:assert/strict');
require('../app/core/catalog.js');
const {parse, list} = globalThis.DownGitUrl;
const repo = 'https://github.com/demo/main-tools';
const raw = 'https://raw.githubusercontent.com/demo/main-tools/';
const tree = parse(repo + '/tree/main/dir/');
const file = path => ({type: 'file', path, size: 5});
const dir = path => ({type: 'dir', path, sha: path.split('/').pop()});

test('repository, explicit ref and invalid URLs', () => {
    assert.equal(parse(repo + '/').codeloadUrl, 'https://codeload.github.com/demo/main-tools/zip/HEAD');
    assert.equal(parse(repo + '/tree/feat%2Fv2').archiveUrl, repo + '/archive/feat/v2.zip');
    for (const bad of ['https://github.com.example.org/a/b', repo + '/pull/1', repo + '/blob/HEAD',
        repo + '/tree/', repo + '/tree/main/a%2Fb', repo + '/tree/main/%zz']) assert.throws(() => parse(bad));
});

test('blob and raw bypass API; decode once, drop query and fragment', async () => {
    for (const base of [repo + '/blob/', repo + '/raw/', raw]) {
        const info = parse(base + 'feature/login/中文%20%2523%23.txt?plain=1#L1');
        assert.deepEqual(await list(info), [{path: '中文 %23#.txt', size: 0,
            url: raw + 'feature/login/%E4%B8%AD%E6%96%87%20%2523%23.txt'}]);
    }
});

test('flat directory lists once even when ref appears in repo name', async () => {
    const requests = [];
    const files = await list(tree, async url => {
        requests.push(url);
        return Array.from({length: 100}, (_, i) => file('dir/' + i));
    });
    assert.deepEqual(requests, ['https://api.github.com/repos/demo/main-tools/contents/dir?ref=main']);
    assert.equal(files.length, 100);
    assert.deepEqual(files[0], {path: '0', size: 5, url: raw + 'main/dir/0'});
});

test('slash branch and recursive tree entries produce relative, decoded names', async () => {
    const calls = [];
    const files = await list(parse(repo + '/tree/feature/login/dir'), async url => {
        calls.push(url);
        if (calls.length === 1) throw {status: 404};
        if (calls.length === 2) return [dir('dir/sub')];
        return {truncated: false, tree: [{type: 'tree', path: 'nest'}, {type: 'blob', path: 'nest/a #.txt', size: 2}]};
    });
    assert.ok(calls[1].endsWith('/contents/dir?ref=feature%2Flogin'));
    assert.ok(calls[2].endsWith('/git/trees/sub?recursive=1'));
    assert.deepEqual(files, [{path: 'sub/nest/a #.txt', url: raw + 'feature/login/dir/sub/nest/a%20%23.txt', size: 2}]);
});

test('truncated or unavailable tree falls back without mixing partial entries', async () => {
    for (const status of [503, null]) {
        const files = await list(tree, async url => {
            if (url.includes('/git/trees/')) {
                if (status) throw {status};
                return {truncated: true, tree: [{type: 'blob', path: 'partial'}]};
            }
            if (url.endsWith('/contents/dir?ref=main')) return [dir('dir/#')];
            assert.ok(url.endsWith('/contents/dir/%23?ref=main'));
            return [file('dir/#/ok')];
        });
        assert.deepEqual(files.map(f => f.path), ['#/ok']);
    }
});

test('wide directory resolves one tree for the whole target', async () => {
    const replies = [[dir('dir/a'), dir('dir/b'), dir('dir/c')], [dir('dir')],
        {truncated: false, tree: [{type: 'blob', path: 'a/x'}]}];
    const files = await list(tree, async () => replies.shift());
    assert.equal(files[0].path, 'a/x');
    assert.equal(replies.length, 0);
});

test('capped pages, malformed paths and submodules never silently succeed', async () => {
    for (const entries of [Array(1000).fill(file('dir/f')), [file('else/f')], [file('dir/..')],
        [{type: 'file', path: 'dir/submodule', download_url: null}]]) {
        await assert.rejects(list(tree, async () => entries), {code: 'incomplete'});
    }
});

test('quota and cancellation are not retried as missing refs or trees', async () => {
    for (const status of [403, 429, -1]) {
        let count = 0;
        await assert.rejects(list(tree, async () => {
            if (++count === 1) return [dir('dir/sub')];
            throw {status};
        }), {status});
        assert.equal(count, 2);
    }
});
