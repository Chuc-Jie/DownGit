const test = require('node:test');
const assert = require('node:assert/strict');
const tick = require('node:timers/promises').setImmediate;
global.self = global;
global.JSZip = require('../lib/jszip.min.js');
require('../app/core/archive');
require('../app/core/catalog');
require('../app/core/lfs');
require('../app/core/transfer');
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
    const host = {DownGitUrl, DownGitLfs, DownGitTransfer, packArchive, saveAs: (blob, name) => saved.push({blob, name})};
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
    const gate = Promise.withResolvers();
    s.host.packArchive = async (...args) => { await gate.promise; return packArchive(...args); };
    const p = s.progress();
    const job = s.begin({fileName: 'demo.zip'}, p);
    assert.equal(p.isProcessing.val, true);
    assert.equal(s.begin({}, p), job);
    await until(job, 'packing');
    assert.equal(p.isProcessing.val, true);
    gate.resolve();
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

const model = 'https://github.com/opencv/opencv_zoo/blob/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx';
const mediaUrl = model.replace('github.com/', 'media.githubusercontent.com/media/').replace('/blob/', '/');
const object = Buffer.alloc(232589, 7);
const oid = require('node:crypto').createHash('sha256').update(object).digest('hex');
const pointer = Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${object.length}\n`);
const response = data => ({ok: true, data: Uint8Array.from(data).buffer});
test('YuNet: a 200 pointer must resolve to the verified object', async () => {
    const calls = [];
    const s = setup(0, async u => { calls.push(u); return response(u === mediaUrl ? object : pointer); });
    const job = s.begin({url: model});
    await until(job, 'done');
    assert.equal(calls[1], mediaUrl);
    assert.equal(job.totalBytes, object.length);
    assert.equal(job.bytes, object.length);
    assert.equal(s.saved[0].blob.size, object.length);
});
test('preview resolves pointer size without downloading media; corrupt objects never save', async () => {
    for (const bad of [response(object.subarray(1)), response(Buffer.alloc(object.length)), {ok:false,status:404}]) {
        let requests = 0, valid = false;
        const s = setup(1, async u => {
            requests++;
            if (u.startsWith('https://raw.')) return response(pointer);
            return valid ? response(object) : bad;
        });
        s.api.get = async () => ({data:[{type:'file',path:'dir/example #.onnx',size:pointer.length}]});
        const job = s.begin({preview:true});
        await until(job, 'preview');
        assert.equal(requests, 1);
        assert.equal(job.items[0].size, object.length);
        job.start();
        await until(job, 'failed');
        assert.equal(s.saved.length, 0);
        assert.equal(job.bytes, 0);
        valid = true; job.retry();
        await until(job, 'done');
        assert.equal(requests, 3);
        assert.deepEqual(await paths(s.saved[0]), ['dir/example #.onnx']);
    }
});
test('cancelling media prevents late save', async () => {
    const gate = Promise.withResolvers();
    let signal;
    const s = setup(0, async (u, opts) => {
        if (u !== mediaUrl) return response(pointer);
        signal = opts.signal; return gate.promise;
    });
    const job = s.begin({url:model}); await tick();
    job.cancel(); gate.resolve(response(object)); await tick();
    assert.equal(signal.aborted, true);
    assert.equal(s.saved.length, 0);
});
test('preview keeps ordinary 131-byte files and rejects malformed LFS metadata', async () => {
    let calls = 0;
    const s = setup(1, async () => { calls++; return response(Buffer.alloc(131)); });
    s.api.get = async () => ({data:[{type:'file', path:'dir/normal', size:131}]});
    const job = s.begin({preview:true});
    await until(job, 'preview'); job.start(); await until(job, 'done');
    assert.equal(calls, 1);
    assert.throws(() => DownGitLfs.parse(Buffer.from('version https://git-lfs.github.com/spec/v1\noid sha256:invalid\nsize 10\n')));
    assert.equal(DownGitLfs.mediaUrl('https://raw.githubusercontent.com/a/b/main/a%20%23'), 'https://media.githubusercontent.com/media/a/b/main/a%20%23');
});
test('direct directory download corrects pointer totals without preview', async () => {
    const s = setup(1, async (u, opts) => {
        const data = u.startsWith('https://raw.') ? pointer : object;
        opts.onProgress({lengthComputable: true, loaded:data.length, total:data.length});
        return response(data);
    });
    s.api.get = async () => ({data:[{type:'file',path:'dir/model',size:pointer.length}]});
    const job = s.begin();
    await until(job, 'done');
    assert.equal(job.totalBytes, object.length);
    assert.equal(job.bytes, object.length);
});

test('preview cache isolates selections, bypasses on refresh and direct download', async () => {
    const s = setup(2), get = s.api.get;
    let calls = 0;
    s.api.get = () => { calls++; return get(); };
    const first = s.begin({preview:true});
    await until(first, 'preview'); first.items[0].selected = false; first.cancel();
    const next = s.begin({preview:true, url:url + '/?plain=1'});
    await until(next, 'preview'); assert.equal(calls, 1);
    assert.equal(next.items[0].selected, true); assert.equal(next.cached, true);
    next.refresh(); await until(next, 'preview'); assert.equal(calls, 2);
    assert.equal(next.cached, false); next.cancel(); await until(s.begin(), 'done');
    assert.equal(calls, 3);
});
test('403 without rate evidence is not quota exhaustion; 404 is not a network error', async () => {
    const s = setup(1);
    for (const [status,key] of [[403,'forbidden'],[404,'missing'],[500,'list']]) {
        s.api.get = async () => { throw {status}; };
        const job = s.begin(); await until(job, 'failed');
        assert.equal(job.error, 'engine.' + key);
    }
});
test('secondary rate limit honors retry-after, skips API calls but not raw', async t => {
    const s = setup(1), get = s.api.get;
    let now = Date.now(), calls = 0;
    t.mock.method(Date, 'now', () => now);
    s.api.get = async () => {
        if (++calls > 1) return get();
        throw {status:403, headers: k => ({'retry-after':'20', 'x-ratelimit-reset':String(Math.floor(now/1000)+600)})[k]};
    };
    const job = s.begin(); await until(job, 'failed');
    assert.equal(job.retryAt, now + 20000);
    job.retry(); await until(job, 'failed'); assert.equal(calls, 1);
    await until(s.begin({url:'https://github.com/a/b/blob/main/README.md'}), 'done');
    now += 20001;
    job.retry(); await until(job, 'done'); assert.equal(calls, 2);
});
test('preview expiry, selection on refresh and primary limit reset', async t => {
    let now = 1800000000000, calls = 0;
    t.mock.method(Date, 'now', () => now);
    const s = setup(2), get = s.api.get;
    s.api.get = async () => { calls++; return get(); };
    const first = s.begin({preview:true});
    await until(first, 'preview'); first.items[1].selected = false; first.refresh();
    await until(first, 'preview'); assert.equal(first.items[1].selected, false);
    now += 30001;
    await until(s.begin({preview:true}), 'preview'); assert.equal(calls, 3);
    s.api.get = async () => { throw {status:403, headers:k => ({'x-ratelimit-remaining':'0','x-ratelimit-reset':'1800000120'})[k]}; };
    const other = s.begin({url:url+'2'}); await until(other,'failed');
    assert.equal(other.retryAt,1800000120000);
    const cached = s.begin({preview:true}); await until(cached,'preview');
    assert.equal(cached.cached,true);
});
test('oversized directory returns to selection before issuing downloads', async () => {
    let requests = 0;
    const s = setup(2, async () => { requests++; return success; });
    s.api.get = async () => ({data:[{type:'file',path:'dir/big',size:600*1024**2},{type:'file',path:'dir/small',size:1}]});
    const job = s.begin(); await tick(); assert.equal(job.phase, 'preview');
    assert.equal(requests,0); job.items[0].selected = false; job.start();
    await until(job, 'done'); assert.equal(requests,1);
});
test('large LFS declaration stops before Media request', async () => {
    let calls = 0;
    const s = setup(0, async () => { calls++; return response(Buffer.from(pointer.toString().replace("232589", "1073741824"))); });
    const job = s.begin({url:model}); await until(job, 'failed');
    assert.equal(calls,1); assert.equal(job.failures[0].error,'job.budget');
});
test('1200-file tree: bounded peak, unique paths and full ZIP', async t => {
    let active = 0, peak = 0;
    const s = setup(0, async () => {
        peak = Math.max(peak, ++active); await tick(); active--; return success;
    });
    const tree = Array.from({length:1200}, (_,i) => ({type:"blob",path:`文件-${i}.txt`, size:1}));
    s.api.get = async url => ({data:url.includes('/git/trees/') ? {tree} : [{type:'dir',path:'dir/sub',sha:'abc'}]});
    const job = s.begin();
    await until(job,'done');
    const names = await paths(s.saved[0]);
    assert.equal(peak,6); assert.equal(names.length,1200); assert.equal(new Set(names).size,1200);
    assert.ok(names.includes('dir/sub/文件-1199.txt'));
    t.diagnostic(`peak=${peak}, entries=${names.length}, zip=${s.saved[0].blob.size}`);
});
test('stream picker is invoked in click turn and dismissing it sends no file requests', async () => {
    const s = setup(0, async () => { throw Error(); });
    let name;
    s.host.ReadableStream = ReadableStream;
    s.host.showSaveFilePicker = async opts => { name = opts.suggestedName; throw {name:"AbortError"}; };
    const job = s.begin({url:model,stream:true});
    assert.equal(name,'face_detection_yunet_2023mar.onnx');
    await until(job,'cancelled'); assert.equal(s.saved.length,0);
});
test('oversized directory streams only by user choice; picker cancellation retains selection', async () => {
    const s = setup(0);
    s.api.get = async () => ({data:[{type:'file',path:'dir/huge',size:700*1024**2},{type:'file',path:'dir/x',size:1}]});
    s.host.ReadableStream = ReadableStream;
    let picks = 0;
    s.host.showSaveFilePicker = async () => { if (++picks === 1) throw {name:'AbortError'}; return {}; };
    let options;
    s.host.DownGitStream = {save: async (_, opts) => { options = opts; opts.committing(); }};
    const job = s.begin(); await until(job,'preview'); assert.equal(picks,0);
    job.items[1].selected = false; await job.stream();
    assert.equal(job.phase,'preview'); await job.stream();
    assert.equal(job.phase,'done'); assert.equal(options.zip,true);
    assert.equal(options.prefix,'dir/'); assert.equal(options.items.length,1);
    assert.equal(s.saved.length,0);
});
test('manifest size mismatch cannot be saved as a complete ordinary file', async () => {
    const s = setup(1, async () => response(Buffer.alloc(2)));
    const job = s.begin(); await until(job,'failed');
    assert.equal(job.failures[0].error,'job.changed'); assert.equal(s.saved.length,0);
});
test('auto-preview refresh retry lists again and waits for confirmation', async () => {
    const s = setup(0); let calls = 0;
    s.api.get = async () => {
        if (++calls === 2) throw {status:503};
        return {data:[{type:'file',path:'dir/a',size:calls === 1 ? 700*1024**2 : 1}]};
    };
    const job = s.begin(); await until(job,'preview'); job.refresh();
    await until(job,'failed'); job.retry(); await until(job,'preview');
    assert.equal(calls,3); assert.equal(s.saved.length,0);
});
