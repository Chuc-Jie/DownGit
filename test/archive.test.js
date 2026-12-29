const test = require('node:test');
const assert = require('node:assert/strict');
const {Worker, isMainThread, parentPort} = require('node:worker_threads');
const JSZip = require('../lib/jszip.min.js');
global.self = global;
if (!isMainThread) {
    global.importScripts = path => {
        assert.equal(path, '../../lib/jszip.min.js');
        global.JSZip = JSZip;
    };
    global.postMessage = value => parentPort.postMessage(value);
    require('../app/core/archive');
    parentPort.on('message', data => global.onmessage({data}));
} else {
    require('../app/core/archive');
    let terminated = 0;
    global.Worker = class {
        constructor(url) {
            assert.match(url, /^app\/core\/archive.js/);
            this.worker = new Worker(__filename);
            this.worker.on('message', data => this.onmessage({data}));
            this.worker.on('error', error => this.onerror(error));
        }
        postMessage(data) { this.worker.postMessage(data); }
        terminate() { terminated++; this.worker.terminate(); }
    };
    const entries = [{path: '目录/示例.txt', data: new Blob(['example'])}];
    test('worker clones Blobs, emits progress and returns readable ZIP', async () => {
        const progress = [];
        const blob = await packArchive(entries, new AbortController().signal, n => progress.push(n));
        const zip = await new JSZip().loadAsync(await blob.arrayBuffer());
        assert.equal(await zip.file(entries[0].path).async('string'), 'example');
        assert.equal(progress.at(-1), 100);
        assert.equal(terminated, 1);
    });
    test('worker cancellation terminates packaging without a result', async () => {
        const before = terminated;
        const controller = new AbortController();
        const pending = packArchive(entries, controller.signal, () => {});
        controller.abort();
        await assert.rejects(pending, /cancelled/);
        assert.equal(terminated, before + 1);
    });
}
