'use strict';

// Same packer in a dedicated Worker and in the compatibility path.
(function (host) {
    async function pack(entries, progress) {
        const zip = new host.JSZip();
        for (const entry of entries) {
            zip.file(entry.path, entry.data.arrayBuffer());
        }
        let last = -1;
        return zip.generateAsync({type: 'blob'}, meta => {
            const percent = Math.floor(meta.percent);
            if (percent !== last) progress(last = percent);
        });
    }

    if (typeof importScripts === 'function') {
        importScripts('../../lib/jszip.min.js');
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
        if (!host.Worker) return pack(entries, progress);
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
                if (!signal.aborted) resolve(pack(entries, progress));
            }
            try {
                worker = new host.Worker('app/core/archive.js?v=20261229a');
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
