const test = require('node:test');
const assert = require('node:assert/strict');
require('../app/core/transfer');
const {meter, schedule, budget} = DownGitTransfer;
test('rolling useful bytes, ETA and timer cleanup', t => {
    let sample, cleared = false, now = 0;
    t.mock.method(performance, 'now', () => now);
    t.mock.method(global, 'setInterval', fn => { sample = fn; return 123; });
    t.mock.method(global, 'clearInterval', id => { cleared = id === 123; });
    const job = {bytes:100, totalBytes:4100, failures:[]};
    const stop = meter(job, () => {});
    now = 500; job.bytes += 500; sample(); assert.equal(job.eta,null);
    now = 1000; job.bytes += 500; sample(); assert.equal(job.speed,1000); assert.equal(job.eta,3);
    now = 6000; sample(); assert.equal(job.speed,0); assert.equal(job.eta,null);
    job.totalBytes = 0; now = 7000; job.bytes += 500; sample(); assert.equal(job.eta,null);
    stop(); assert.ok(cleared);
});
test('network errors reduce parallelism, successes recover and large files travel alone', async () => {
    const job = {}, limits = new Set();
    const items = Array.from({length:50}, (_,i) => ({path:String(i), size:i===16 ? 32*1024**2 : 1}));
    await schedule(items, async item => {
        limits.add(job.limit);
        if (item.size > 1) assert.equal(job.active,1);
        assert.ok(job.active <= 6 && job.current);
        return item.path === '0' ? {ok:false,status:503} : {ok:true};
    }, job, new AbortController().signal, () => {});
    assert.deepEqual([...limits],[6,3,4,5]);
    assert.equal(job.limit,6); assert.equal(job.active,0);
    assert.equal(budget(4),256*1024**2); assert.equal(budget(8),512*1024**2);
});
