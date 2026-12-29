const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
global.self = global;
global.sha256 = require('../lib/js-sha256/build/sha256.min.js');
require('../app/core/lfs');
require('../app/core/archive');
require('../app/core/stream');
const url = 'https://raw.githubusercontent.com/o/r/main/file';
const data = Buffer.alloc(4096, 17);
const digest = createHash('sha256').update(data).digest('hex');
const pointer = Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${digest}\nsize 4096\n`);
function fixture(t, payload, zip = false, manifestSize) {
    const controller = new AbortController();
    const state = {pos:0, bytes:Buffer.alloc(8192), closed:false, aborted:false};
    t.mock.method(global, 'fetch', async u => {
        const b = u === url ? pointer : payload;
        return new Response(new ReadableStream({start(c) {
            c.enqueue(b.subarray(0, 15)); c.enqueue(b.subarray(15)); c.close();
        }}));
    });
    const sink = {
        async write(b) { state.bytes.set(b,state.pos); state.pos += b.length; },
        async seek(pos) { state.pos = pos; },
        async abort() { state.aborted = true; },
        async close() { state.closed = true; }
    };
    const run = () => DownGitStream.save({createWritable:async()=>sink}, {
        zip, prefix:'', signal:controller.signal, items:[{url,path:'file',size:manifestSize || 0,manifestSize}],
        begin(){}, complete(){}, committing(){}, progress(){}
    });
    return {run, controller, sink, state};
}
test('split LFS pointer resolves before direct or ZIP commit',async t=>{
    const {run,state} = fixture(t,data,true); await run();
    assert.ok(state.closed && !state.aborted);
    const z = await new (require('../lib/jszip.min.js'))().loadAsync(state.bytes.subarray(0,state.pos));
    assert.deepEqual(await z.file('file').async('nodebuffer'),data);
});
test('wrong digest, wrong length, cancellation and disk failure abort instead of closing',async t=>{
    for(const mode of ["hash","size","cancel","disk"]) {
        const {run,state,controller,sink} = fixture(t, mode==="size" ? data.subarray(1) : mode==="hash" ? Buffer.alloc(4096) : data);
        if(mode==="disk") sink.write = async()=>{ throw Error("disk"); };
        if(mode==="cancel") sink.write = async()=>controller.abort();
        await assert.rejects(run()); assert.ok(state.aborted && !state.closed);
        t.mock.restoreAll();
    }
});
test('plain direct output preserves the buffered prefix across 1 KiB and reports length', async t => {
    const {run,state} = fixture(t,data); t.mock.restoreAll();
    t.mock.method(global,'fetch',async () => new Response(new ReadableStream({start(c) {
        c.enqueue(data.subarray(0,1024)); c.enqueue(data.subarray(1024)); c.close();
    }}),{headers:{'content-length':'4096'}}));
    await run(); assert.ok(state.closed); assert.deepEqual(state.bytes.subarray(0,state.pos),data);
});
test('short ordinary response aborts ZIP before commit', async t => {
    const {run,state} = fixture(t,data,true,4096); t.mock.restoreAll();
    t.mock.method(global,'fetch',async () => new Response(data.subarray(0,3)));
    await assert.rejects(run(),{code:'changed'}); assert.ok(state.aborted && !state.closed);
});
test('cancellation stops central directory writes immediately', async () => {
    const controller = new AbortController(); let writes = 0;
    const zip = createZipSink({seek(){}, write(){ if (++writes === 5) controller.abort(); }},controller.signal);
    await zip.add('a',[]); await zip.add('b',[]);
    await assert.rejects(zip.finish(),/cancelled/); assert.equal(writes,5);
});
