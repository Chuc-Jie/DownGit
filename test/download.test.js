const test = require('node:test');
const assert = require('node:assert/strict');
const tick = require('node:timers/promises').setImmediate;
global.self = global;
global.JSZip = require('../lib/jszip.min.js');
require('../app/core/archive');
require('../app/core/catalog');
let factory;
global.angular = {module: () => ({factory: (_, args) => { factory = args.at(-1); }})};
require('../app/home/down-git');
const url = 'https://github.com/demo/main-tools/tree/main/dir';
const success = {ok: true, data: new Uint8Array([42])};
function setup(count, download = async () => success) {
    const saved = [];
    const api = {get: async () => ({data: Array.from({length: count}, (_, i) => ({
        type: 'file', path: 'dir/' + i, size: 1
    }))})};
    const host = {DownGitUrl, packArchive, saveAs: (blob, name) => saved.push({blob, name})};
    const service = factory(api, {defer: Promise.withResolvers.bind(Promise)}, host,
        {get: download, describe: () => 'error', toXget: u => u}, {t: k => k}, {$applyAsync() {}});
    const progress = () => ({isProcessing: {}, totalFiles: {}, downloadedFiles: {}, fallback: {}});
    return {saved, api, host, progress, begin: (opts = {}, p = progress()) =>
        service.downloadZippedFiles({url, ...opts}, p)};
}
async function until(job, phase) {
    for (let n = 0; n < 2000 && job.phase !== phase; n++) await tick();
    assert.equal(job.phase, phase, job.error || undefined);
}
async function paths(saved) {
    const zip = await new JSZip().loadAsync(await saved.blob.arrayBuffer());
    return Object.keys(zip.files).filter(p => !p.endsWith('/'));
}

test('100 files: six active tasks, lock through save, one zip suffix', async () => {
    let active = 0, peak = 0;
    const s = setup(100, async () => {
        peak = Math.max(++active, peak); await tick(); active--; return success;
    });
    const p = s.progress();
    const job = s.begin({fileName: 'demo.zip'}, p);
    assert.equal(p.isProcessing.val, true);
    assert.equal(s.begin({}, p), job);
    await until(job, 'packing');
    assert.equal(p.isProcessing.val, true);
    await until(job, 'done');
    assert.equal(p.isProcessing.val, false);
    assert.equal(peak, 6);
    assert.equal(job.bytes, 100);
    assert.equal(s.saved[0].name, 'demo.zip');
    assert.equal((await paths(s.saved[0])).length, 100);
});
test('independent jobs retain their file names and UTF-8 ZIP entry', async () => {
    const s = setup(0);
    const tasks = ['first.txt', 'second.txt', '中文.txt'].map((name, i) => s.begin({
        url: 'https://github.com/a/b/blob/main/' + name, fileName: i === 2 ? 'one.zip' : ''
    }));
    await Promise.all(tasks.map(job => until(job, 'done')));
    assert.deepEqual(s.saved.map(x => x.name).sort(), ['first.txt', 'one.zip', 'second.txt']);
    assert.deepEqual(await paths(s.saved.find(x => x.name === 'one.zip')), ['中文.txt']);
});
test('preview filters entries; retry keeps successes; partial save is explicit', async () => {
    for (const partial of [false, true]) {
        let calls = 0;
        const s = setup(3, async () => ++calls === 1 ? {ok: false, status: 503} : success);
        const job = s.begin({preview: true, rootDirectory: 'false'});
        await until(job, 'preview');
        assert.equal(calls, 0);
        job.items[1].selected = false; job.start();
        await until(job, 'failed');
        assert.equal(s.saved.length, 0);
        if (partial) job.savePartial(); else job.retry();
        await until(job, 'done');
        assert.equal(calls, partial ? 2 : 3);
        assert.deepEqual(await paths(s.saved[0]), partial ? ['2'] : ['0', '2']);
    }
});
test('single file uses transfer length; redirect does not simulate completion', async () => {
    const gate = Promise.withResolvers();
    const s = setup(0, (_, opts) => {
        opts.onProgress({loaded: 4, total: 10, lengthComputable: true});
        return gate.promise;
    });
    const job = s.begin({url: 'https://github.com/a/b/blob/main/file'});
    await until(job, 'downloading');
    assert.equal(job.percent, 40);
    job.cancel(); gate.resolve(success); await tick();
    const repo = s.begin({url: 'https://github.com/a/b'});
    assert.equal(repo.phase, 'redirect');
    assert.equal(s.host.location, 'https://codeload.github.com/a/b/zip/HEAD');
    assert.equal(s.saved.length, 0);
});
test('cancellation stops queue and ignores late results', async () => {
    const gate = Promise.withResolvers();
    let calls = 0;
    const s = setup(20, () => { calls++; return gate.promise; });
    const job = s.begin();
    await until(job, 'downloading');
    job.cancel(); gate.resolve(success); await tick();
    assert.equal(calls, 6);
    assert.equal(job.phase, 'cancelled');
    assert.equal(s.saved.length, 0);
});
test('rate limit, failed pack and retry recover without re-downloading', async () => {
    let count = 0;
    const s = setup(1, async () => { count++; return success; });
    const get = s.api.get;
    s.api.get = async () => { throw {status: 429}; };
    const job = s.begin();
    await until(job, 'failed'); assert.equal(job.error, 'engine.limit');
    s.api.get = get; s.host.packArchive = async () => { throw Error(); }; job.retry();
    await until(job, 'failed'); assert.equal(job.error, 'engine.pack');
    s.host.packArchive = packArchive; job.retry();
    await until(job, 'done'); assert.equal(count, 1);
});
