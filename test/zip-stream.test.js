'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {crc32} = require('node:zlib');
const JSZip = require('../lib/jszip.min.js');
global.self = global;
require('../app/core/archive');

test('streaming ZIP stops at every cancellation boundary before patching or seeking again', async () => {
    for (let stop = 0; stop <= 5; stop++) {
        const controller = new AbortController();
        let calls = 0;
        async function operation() {
            if (++calls === stop) controller.abort();
        }
        const zip = createZipSink({write: operation, seek: operation}, controller.signal);
        if (!stop) controller.abort();
        await assert.rejects(zip.add('a.txt', [Buffer.from('hello')]), /cancelled/);
        assert.equal(calls, stop);
    }
});

function memoryFile() {
    const bytes = Buffer.alloc(4096);
    let pos = 0;
    return {
        async write(data) {
            assert.ok(data instanceof Uint8Array);
            bytes.set(data, pos);
            pos += data.byteLength;
        },
        async seek(offset) { pos = offset; },
        data: () => bytes.subarray(0, pos)
    };
}

test('streaming STORE patches local records, preserves UTF-8 names, offsets and empty files', async () => {
    const file = memoryFile();
    const zip = createZipSink(file);
    const name = '中文/名字.txt';
    await zip.add(name, (async function* () {
        yield Buffer.from('0123').subarray(1);
        yield new Uint8Array();
        yield Buffer.from('456');
    })());
    await zip.add('empty', []);
    const body = file.data();
    assert.equal(body.readUInt32LE(14), crc32(Buffer.from('123456')));
    assert.equal(body.readUInt32LE(18), 6);
    assert.equal(body.readUInt32LE(22), 6);
    assert.equal(body.length, 30 + Buffer.byteLength(name) + 6 + 30 + 5);
    await zip.finish();
    const bytes = file.data();
    assert.equal(bytes.readUInt32LE(bytes.length - 6), body.length);
    const result = await new JSZip().loadAsync(bytes);
    assert.equal(await result.file(name).async('string'), '123456');
    assert.equal(await result.file('empty').async('string'), '');
    await assert.rejects(zip.finish());
    await assert.rejects(zip.add('extra', []));
});

test('streaming STORE applies backpressure and propagates a failed write to the producer', async () => {
    const gate = Promise.withResolvers();
    const started = Promise.withResolvers();
    let pulled = 0, stopped = false;
    const zip = createZipSink({
        async write(data) {
            if (data.byteLength === 1) { started.resolve(); await gate.promise; }
        }
    });
    async function* chunks() {
        try {
            while (pulled < 2) yield Uint8Array.of(++pulled);
        } finally { stopped = true; }
    }
    const adding = zip.add('first', chunks());
    await started.promise;
    assert.equal(pulled, 1);
    await assert.rejects(zip.add('second', []));
    await assert.rejects(zip.finish());
    gate.reject(new Error('disk full'));
    await assert.rejects(adding, /disk full/);
    assert.ok(stopped);
    await assert.rejects(zip.finish());
});

test('ZIP32 streaming rejects name and size overflow before forwarding excess bytes', async () => {
    const limit = {code:'zipLimit'};
    for (const name of ['', '字'.repeat(21846)]) {
        const file = memoryFile();
        await assert.rejects(createZipSink(file).add(name, []), limit);
        assert.equal(file.data().length, 0);
    }
    // Model the 32-bit sentinel without allocating or processing 4 GiB.
    class Oversize extends Uint8Array {
        get byteLength() { return 0xffffffff - (30 + 1 + 46 + 1 + 22); }
    }
    const file = memoryFile();
    await assert.rejects(createZipSink(file).add('x', [new Oversize()]), limit);
    assert.equal(file.data().length, 31);
});

test('ZIP32 streaming accepts 513 MiB with just one reusable block in a counting sink', async () => {
    const block = new Uint8Array(1024 * 1024);
    let position = 0, crc = 0, size = 0;
    const zip = createZipSink({
        async write(data) {
            if (position === 0) {
                const view = new DataView(data.buffer);
                crc = view.getUint32(14, true);
                size = view.getUint32(18, true);
            }
            position += data.byteLength;
        },
        async seek(offset) { position = offset; }
    });
    await zip.add('x', Array(513).fill(block));
    await zip.finish();
    assert.equal(size, 513 * block.length);
    assert.equal(position, size + 100);
    let expected = 0;
    for (let i = 0; i < 513; i++) expected = crc32(block, expected);
    assert.equal(crc, expected);
});
