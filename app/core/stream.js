(function (host) {
    'use strict';

    function fail(code) { throw Object.assign(new Error(code), {code}); }
    function check(signal) { if (signal.aborted) fail("cancelled"); }

    // Only network waits are timed: a slow disk must not trigger a network timeout.
    async function* bytes(url, signal, onLength) {
        const route = new AbortController();
        const abort = () => route.abort();
        check(signal);
        signal.addEventListener('abort', abort, {once: true});
        let reader, timer;
        try {
            timer = setTimeout(abort, 30000);
            const response = await host.fetch(url, {signal: route.signal, credentials: 'omit'});
            if (response.status !== 200 || !response.body) fail('streamNetwork');
            const length = Number(response.headers.get('content-length'));
            if (onLength && length > 0 && !response.headers.get('content-encoding')) onLength(length);
            reader = response.body.getReader();
            while (true) {
                check(signal);
                const {done, value} = await reader.read();
                clearTimeout(timer);
                if (done) break;
                if (value.length) yield value;
                timer = setTimeout(abort, 30000);
            }
        } catch (error) {
            fail(signal.aborted ? 'cancelled' : 'streamNetwork');
        } finally {
            clearTimeout(timer);
            signal.removeEventListener('abort', abort);
            abort();
            if (reader) reader.releaseLock();
        }
    }

    async function* content(item, signal, resize) {
        const lfs = host.DownGitLfs;
        let pointer = item.pointer;
        if (!pointer) {
            // A pointer can span multiple network chunks. Buffer only the first KiB.
            const prefix = new Uint8Array(1024);
            let length = 0;
            for await (const chunk of bytes(item.url, signal, size => {
                if (!item.size && size > 1024) resize(size);
            })) {
                if (length + chunk.length <= prefix.length) {
                    prefix.set(chunk, length);
                } else {
                    if (length && length <= prefix.length) yield prefix.subarray(0, length);
                    yield chunk;
                }
                length += chunk.length;
            }
            if (item.manifestSize != null && length !== item.manifestSize) fail('changed');
            if (length > prefix.length) return;
            const small = prefix.subarray(0, length);
            try { pointer = lfs.parse(small); }
            catch (error) { fail('pointer'); }
            if (!pointer) { if (length) yield small; return; }
        }
        resize(pointer.size);
        const hash = host.sha256.create();
        let length = 0;
        for await (const chunk of bytes(lfs.mediaUrl(item.url), signal)) {
            length += chunk.length;
            if (length > pointer.size) fail('size');
            hash.update(chunk);
            yield chunk;
        }
        if (length !== pointer.size) fail('size');
        if (hash.hex() !== pointer.oid) fail('hash');
    }

    async function save(handle, options) {
        const {items, zip, prefix, signal, progress, begin, complete, committing} = options;
        check(signal);
        const output = await handle.createWritable();
        try {
            const archive = zip && host.createZipSink(output, signal);
            for (const item of items) {
                check(signal);
                begin(item);
                let count = 0, expected = item.size;
                async function* chunks() {
                    const resize = size => { expected = size; progress(item, count, size); };
                    for await (const chunk of content(item, signal, resize)) {
                        check(signal);
                        yield chunk;
                        count += chunk.byteLength;
                        progress(item, count, expected);
                    }
                }
                if (archive) await archive.add(prefix + item.path, chunks());
                else for await (const chunk of chunks()) await output.write(chunk);
                check(signal);
                progress(item, count, count);
                complete(item);
            }
            check(signal);
            if (archive) await archive.finish();
            check(signal);
            committing();
            await output.close();
        } catch (error) {
            try { await output.abort(); } catch (_) { /* already closed by the browser */ }
            throw error;
        }
    }

    host.DownGitStream = {save};
})(typeof window === 'undefined' ? globalThis : window);
