const test = require('node:test');
const assert = require('node:assert/strict');
const {Worker, isMainThread, parentPort} = require('node:worker_threads');
global.self = global;
if (!isMainThread) {
    global.importScripts = () => { throw new Error('No external scripts expected'); };
    global.postMessage = value => parentPort.postMessage(value);
    require('../app/core/archive');
    parentPort.on('message', data => global.onmessage({data}));
} else {
    require('../app/core/archive');
    let terminated = 0;
    global.Worker = class {
        constructor(url) {
            const html = require('node:fs').readFileSync(require.resolve('../index.html'), 'utf8');
            assert.match(url, /^app\/core\/archive\.js\?v=\w+$/);
            assert.ok(html.includes(`src="${url}"`));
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
        const zip = await new JSZip().loadAsync(await blob.arrayBuffer(), {checkCRC32: true});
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

    const JSZip = require('../lib/jszip.min.js');
    function fallback(t) {
        const previous = global.Worker;
        global.Worker = undefined;
        t.after(() => { global.Worker = previous; });
    }
    test('STORE scans 1 MiB slices sequentially, preserves empty files and CRC', async t => {
        fallback(t);
        const chunk = 1024 * 1024;
        const sizes = [];
        let reading = false;
        class TrackedBlob extends Blob {
            arrayBuffer() { assert.fail('full Blob read'); }
            slice(...args) {
                const piece = super.slice(...args);
                sizes.push(piece.size);
                return {async arrayBuffer() {
                    assert.equal(reading, false);
                    reading = true;
                    const buf = await piece.arrayBuffer();
                    reading = false;
                    return buf;
                }};
            }
        }
        const input = Buffer.alloc(2 * chunk + 1, 89);
        input[chunk] = 0; input[2 * chunk] = 255;
        const progress = [];
        const blob = await packArchive([
            {path: '空.txt', data: new TrackedBlob()},
            {path: 'a/图.bin', data: new TrackedBlob([input])},
            {path: 'b.bin', data: new TrackedBlob([input.subarray(0, chunk)])}
        ], new AbortController().signal, n => progress.push(n));
        assert.deepEqual(sizes, [chunk, chunk, 1, chunk]);
        assert.deepEqual(progress, [...new Set(progress)].sort((x,y) => x-y));
        assert.equal(progress.at(-1), 100);
        assert.equal(blob.type, 'application/zip');
        const bytes = await blob.arrayBuffer();
        // Bundled JSZip rejects even a valid zero CRC for empty files. Check all
        // CRCs against node:zlib here, then independently extract with JSZip.
        const {crc32} = require('node:zlib');
        const view = new DataView(bytes);
        let local = 0, central = view.getUint32(bytes.byteLength - 6, true);
        for (const payload of [Buffer.alloc(0), input, input.subarray(0, chunk)]) {
            assert.equal(view.getUint32(local + 14, true), crc32(payload));
            assert.equal(view.getUint32(central + 16, true), crc32(payload));
            assert.equal(view.getUint32(central + 42, true), local);
            local += 30 + view.getUint16(local + 26, true) + payload.length;
            central += 46 + view.getUint16(central + 28, true);
        }
        assert.equal(central, bytes.byteLength - 22);
        const zip = await new JSZip().loadAsync(bytes);
        assert.equal(await zip.file('空.txt').async('string'), '');
        assert.deepEqual(Buffer.from(await zip.file('a/图.bin').async('uint8array')), input);
        assert.deepEqual(Buffer.from(await zip.file('b.bin').async('uint8array')), input.subarray(0, chunk));
    });
    test('fallback abort interrupts the scan and rejects pre-cancelled work', async t => {
        fallback(t);
        const controller = new AbortController();
        let calls = 0;
        const large = [{path:'data', data:new Blob([Buffer.alloc(2 * 1024 * 1024)])}];
        const stop = () => { calls++; controller.abort(); };
        await assert.rejects(packArchive(large, controller.signal, stop), /cancelled/);
        await assert.rejects(packArchive(large, controller.signal, stop), /cancelled/);
        assert.equal(calls, 1);
    });
    test('ZIP32 rejects reserved count, overflowing UTF-8 names and offsets before reading', async t => {
        fallback(t);
        const pack = files => packArchive(files, new AbortController().signal, () => {});
        await assert.rejects(pack(Array(65535)), /ZIP64 entry count/);
        await assert.rejects(pack([{path:'中'.repeat(21846), data:new Blob()}]), /filename length/);
        await assert.rejects(pack([{path:'a', data:{size:0xffffffff - 50}}]), /ZIP64 size/);
        const exact = await pack([{path:'中'.repeat(21845), data:new Blob()}]);
        assert.equal(exact.size, 30 + 46 + 22 + 2 * 65535);
    });
}
