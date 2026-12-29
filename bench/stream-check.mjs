// Offline, writes and removes a temporary 513 MiB ZIP. Node 22+.
import {mkdtemp, open, rm, stat} from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import {crc32} from 'node:zlib';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
globalThis.self = globalThis;
await import('../app/core/archive.js');
await import('../app/core/lfs.js');
await import('../app/core/stream.js');
const dir = await mkdtemp(join(tmpdir(), 'downgit-'));
const path = join(dir, 'payload.zip');
const chunk = new Uint8Array(1024 ** 2).fill(23);
let remaining = 513, expected = 0, pos = 0;
globalThis.fetch = async () => new Response(new ReadableStream({
    pull(c) {
        if (!remaining--) return c.close();
        expected = crc32(chunk, expected); c.enqueue(chunk);
    }
}));
let file;
try {
    file = await open(path, 'wx+');
    const writer = {
        async write(b) {
            const {bytesWritten} = await file.write(b, 0, b.length, pos);
            assert.equal(bytesWritten, b.length); pos += bytesWritten;
        },
        async seek(n) { pos = n; },
        async close() { await file.sync(); },
        async abort() {}
    };
    await DownGitStream.save({createWritable:async () => writer}, {
        items: [{path:'sample',url:'synthetic'}], zip:true, prefix:'',
        signal:new AbortController().signal, begin(){}, complete(){}, committing(){}, progress(){}
    });
    const header = Buffer.alloc(36); await file.read(header,0,36,0);
    const size = 513 * chunk.length;
    assert.equal(header.readUInt32LE(18),size); assert.equal(header.readUInt32LE(14),expected);
    let actual = 0;
    for await (const bytes of createReadStream(path,{start:36,end:35+size})) actual = crc32(bytes,actual);
    assert.equal(actual,expected);
    const total = (await stat(path)).size; assert.equal(total,size+36+52+22);
    console.log({payload:size,zip:total,crc:actual});
} finally {
    await file?.close(); await rm(dir,{recursive:true,force:true});
}
