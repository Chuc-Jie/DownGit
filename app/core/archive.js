'use strict';

// Same packer in a dedicated Worker and in the compatibility path.
(function (host) {
    // ZIP32 STORE: only the CRC scan needs to read file bytes into JS memory.
    const chunkSize = 1024 * 1024;
    const crcTable = new Uint32Array(256);
    for (let i = 0; i < crcTable.length; i++) {
        let crc = i;
        for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
        crcTable[i] = crc;
    }

    function check(signal) {
        if (signal && signal.aborted) throw new Error('cancelled');
    }

    // Both headers share fields from version-needed through extra-length.
    function header(name, size, crc, offset) {
        const central = offset !== undefined;
        const fixed = central ? 46 : 30;
        const bytes = new Uint8Array(fixed + name.length);
        const view = new DataView(bytes.buffer);
        view.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
        if (central) {
            view.setUint16(4, 20, true); // made by DOS 2.0
            view.setUint32(42, offset, true);
        }
        const base = central ? 6 : 4;
        view.setUint16(base, 20, true);
        view.setUint16(base + 2, 0x0800, true); // UTF-8
        view.setUint16(base + 8, 0x0021, true); // 1980-01-01, no source timestamps
        view.setUint32(base + 10, crc, true);
        view.setUint32(base + 14, size, true);
        view.setUint32(base + 18, size, true);
        view.setUint16(base + 22, name.length, true);
        bytes.set(name, fixed);
        return bytes;
    }

    function crcUpdate(crc, bytes) {
        for (let i = 0; i < bytes.length; i++) {
            crc = (crc >>> 8) ^ crcTable[(crc ^ bytes[i]) & 255];
        }
        return crc;
    }

    function footer(count, size, offset) {
        const end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true);
        end.setUint16(8, count, true);
        end.setUint16(10, count, true);
        end.setUint32(12, size, true);
        end.setUint32(16, offset, true);
        return new Uint8Array(end.buffer);
    }

    function requireZip32(valid) {
        if (!valid) throw Object.assign(new RangeError('ZIP32 limit'), {code: 'zipLimit'});
    }

    // Caller owns the empty, seekable stream and must abort it on failure.
    // Only successful adds reopen the sink; a partial entry must never be finalized.
    host.createZipSink = function (writable, signal) {
        const encoder = new TextEncoder();
        const directory = [];
        let offset = 0, directorySize = 0, ready = true;
        function begin() {
            if (!ready) throw new Error('ZIP sink busy or closed');
            check(signal);
            ready = false;
        }
        async function add(path, chunks) {
            begin();
            const name = encoder.encode(path);
            requireZip32(directory.length + 1 < 0xffff && name.length > 0 && name.length <= 0xffff);
            const start = offset;
            const placeholder = header(name, 0, 0);
            offset += placeholder.length;
            directorySize += 46 + name.length;
            // Reserve the complete central directory and end record on every write.
            const limit = 0xffffffff - directorySize - 22;
            requireZip32(offset < limit);
            await writable.write(placeholder);
            check(signal);
            let size = 0, crc = -1;
            for await (const bytes of chunks) {
                check(signal);
                if (!(bytes instanceof Uint8Array)) throw new TypeError('Expected Uint8Array');
                requireZip32(offset + bytes.byteLength < limit);
                crc = crcUpdate(crc, bytes);
                size += bytes.byteLength;
                offset += bytes.byteLength;
                await writable.write(bytes);
                check(signal);
            }
            check(signal);
            await writable.seek(start);
            check(signal);
            await writable.write(header(name, size, ~crc));
            check(signal);
            await writable.seek(offset);
            check(signal);
            directory.push(header(name, size, ~crc, start));
            ready = true;
        }
        async function finish() {
            begin();
            for (const entry of directory) {
                check(signal);
                await writable.write(entry);
            }
            check(signal);
            await writable.write(footer(directory.length, directorySize, offset));
        }
        return {add, finish};
    };

    async function pack(entries, progress, signal) {
        check(signal);
        if (entries.length >= 0xffff) throw new RangeError('ZIP64 entry count');
        const encoder = new TextEncoder();
        let total = 0, directorySize = 0, directoryOffset = 0;
        const names = entries.map(({path, data}) => {
            const name = encoder.encode(path);
            if (!name.length || name.length > 0xffff) throw new RangeError('ZIP filename length');
            total += data.size;
            directoryOffset += 30 + name.length + data.size;
            directorySize += 46 + name.length;
            if (directoryOffset + directorySize + 22 >= 0xffffffff) throw new RangeError('ZIP64 size');
            return name;
        });

        const parts = [], directory = [];
        let offset = 0, done = 0, last = -1;
        for (const [index, {data}] of entries.entries()) {
            let crc = -1;
            for (let start = 0; start < data.size; start += chunkSize) {
                check(signal);
                const chunk = new Uint8Array(await data.slice(start, start + chunkSize).arrayBuffer());
                check(signal);
                crc = crcUpdate(crc, chunk);
                done += chunk.length;
                const percent = Math.floor(99 * done / total);
                if (percent !== last) progress(last = percent);
            }
            const local = header(names[index], data.size, ~crc);
            directory.push(header(names[index], data.size, ~crc, offset));
            parts.push(local, data); // Reuse immutable Blob parts, not copies of file contents.
            offset += local.length + data.size;
        }

        check(signal);
        const end = footer(entries.length, directorySize, directoryOffset);
        const blob = new Blob(parts.concat(directory, end), {type: 'application/zip'});
        progress(100);
        return blob;
    }

    if (typeof importScripts === 'function') {
        host.onmessage = async event => {
            try {
                const blob = await pack(event.data, percent => host.postMessage({percent}));
                host.postMessage({blob});
            } catch (error) {
                host.postMessage({failed: true});
            }
        };
        return;
    }

    host.packArchive = function (entries, signal, progress) {
        if (!host.Worker || signal.aborted) return pack(entries, progress, signal);
        return new Promise((resolve, reject) => {
            let worker;
            function close() {
                signal.removeEventListener('abort', cancel);
                if (worker) worker.terminate();
            }
            function cancel() {
                close();
                reject(new Error('cancelled'));
            }
            function fallback() {
                close();
                resolve(pack(entries, progress, signal));
            }
            try {
                worker = new host.Worker('app/core/archive.js?v=20261229k');
                signal.addEventListener('abort', cancel);
                worker.onerror = fallback;
                worker.onmessage = ({data}) => {
                    if (data.percent != null) return progress(data.percent);
                    close();
                    if (data.failed) reject(new Error('pack'));
                    else resolve(data.blob);
                };
                // Blob structured cloning avoids detaching buffers needed for retries.
                worker.postMessage(entries);
            } catch (error) {
                fallback();
            }
        });
    };
})(self);
