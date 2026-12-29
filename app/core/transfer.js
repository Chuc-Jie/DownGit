(function (host) {
    'use strict';
    const MiB = 1024 * 1024;
    function budget(memory) {
        return (memory && memory <= 4 ? 256 : 512) * MiB;
    }

    // Five seconds of useful bytes. A stalled estimate is worse than no estimate.
    function meter(job, update) {
        const samples = [{time: performance.now(), bytes: job.bytes}];
        function sample() {
            const now = performance.now();
            samples.push({time: now, bytes: job.bytes});
            while (samples.length > 1 && samples[1].time <= now - 5000) samples.shift();
            const first = samples[0];
            const elapsed = now - first.time;
            const bytes = job.bytes - first.bytes;
            job.speed = elapsed >= 1000 && bytes > 0 ? Math.round(bytes * 1000 / elapsed) : 0;
            job.eta = job.speed && job.totalBytes > job.bytes && !job.failures.length ?
                Math.ceil((job.totalBytes - job.bytes) / job.speed) : null;
            update();
        }
        const timer = setInterval(sample, 500);
        return function stop() {
            clearInterval(timer);
            job.speed = 0; job.eta = null;
        };
    }

    async function schedule(items, visit, job, signal, update) {
        const active = new Set();
        let next = 0, wins = 0;
        job.limit = 6;
        function report() {
            job.active = active.size;
            const current = active.values().next().value;
            job.current = current ? current.path : '';
            update();
        }
        function feedback(result) {
            if (result.ok) {
                if (++wins >= 8) { job.limit = Math.min(6, job.limit + 1); wins = 0; }
            } else {
                wins = 0;
                const network = !result.reason || result.reason === 'lfs.download';
                if (network && (!result.status || [408, 429].includes(result.status) || result.status >= 500)) {
                    job.limit = Math.max(1, Math.floor(job.limit / 2));
                }
            }
        }
        // A single pump owns the queue. Lowering the limit never kills in-flight requests.
        return new Promise((resolve, reject) => {
            function pump() {
                while (!signal.aborted && next < items.length && active.size < job.limit) {
                    const item = items[next];
                    if (active.size && (item.size >= 32 * MiB || [...active].some(x => x.size >= 32 * MiB))) break;
                    next++; active.add(item); report();
                    visit(item).then(result => {
                        active.delete(item);
                        if (!signal.aborted) feedback(result);
                        report(); pump();
                    }).catch(reject);
                }
                if (!active.size) resolve();
            }
            pump();
        });
    }

    host.DownGitTransfer = {budget, meter, schedule};
})(typeof window === 'undefined' ? globalThis : window);
