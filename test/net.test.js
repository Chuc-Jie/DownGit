const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const source = readFileSync(require.resolve("../app/shared/net.js"), "utf8");
const url = "https://raw.githubusercontent.com/a/b/main/c";
const flush = () => new Promise(resolve => setImmediate(resolve));

function fixture() {
    let factory, defaults, now = 0;
    const angular = { extend: Object.assign, module: () => ({
        constant(name, value) { defaults = value; },
        factory(name, args) { factory = args.at(-1); }
    }) };
    runInNewContext(source, { angular, Date: { now: () => now } });
    const requests = [], timers = new Map();
    const win = {
        setTimeout(fn, ms) { timers.set(fn, now + ms); return fn; },
        clearTimeout(fn) { timers.delete(fn); },
        XMLHttpRequest: class {
            open(method, target) { this.url = target; }
            send() { requests.push(this); }
            abort() { this.aborted = true; this.onabort(); }
            load(status = 200) { this.status = status; this.onload(); }
            progress(loaded) { this.status = 200; this.onprogress({loaded}); }
        }
    };
    function tick(ms) {
        const end = now + ms;
        while (timers.size) {
            const [fn, time] = [...timers].sort((a, b) => a[1] - b[1])[0];
            if (time > end) break;
            now = time;
            timers.delete(fn);
            fn();
        }
        now = end;
    }
    const q = { defer() {
        let resolve;
        const promise = new Promise(r => { resolve = r; });
        return {promise, resolve};
    }};
    return { route: factory(q, win, defaults, {}), requests, tick, timers };
}

test("active transfer past 9s does not hedge or time out", async () => {
    const {route, requests, tick, timers} = fixture();
    const bytes = [];
    const pending = route.get(url, {onProgress: e => bytes.push(e.loaded)});
    requests[0].progress(1);
    tick(8000);
    requests[0].progress(5);
    tick(8000);
    assert.equal(requests.length, 1);
    assert.ok(!requests[0].aborted && !requests[0].timeout);
    requests[0].load();
    assert.equal((await pending).ok, true);
    assert.deepEqual(bytes, [1, 5]);
    assert.equal(timers.size, 0);
});

test("stalled transfer aborts, falls back and does not double-count bytes", async () => {
    const {route, requests, tick} = fixture();
    const bytes = [];
    const pending = route.get(url, {onProgress: e => bytes.push(e.loaded)});
    requests[0].progress(4);
    tick(9000);
    await flush();
    assert.equal(requests[0].aborted, true);
    requests[1].progress(2);
    requests[1].progress(8);
    requests[1].load();
    assert.equal((await pending).via, "xget");
    assert.deepEqual(bytes, [4, 8]);
});

test("abort before send or during a race cleans both routes without retry", async () => {
    const {route, requests, tick, timers} = fixture();
    const controller = new AbortController();
    const opts = {signal: controller.signal};
    const pending = route.get(url, opts);
    tick(1500);
    assert.equal(requests.length, 2);
    controller.abort();
    assert.ok(requests.every(r => r.aborted));
    for (const result of [await pending, await route.get(url, opts)]) {
        assert.equal(result.ok, false);
        assert.equal(result.aborted, true);
    }
    assert.equal(requests.length, 2);
    assert.equal(timers.size, 0);
});

test("direct terminal errors do not retry; disabled acceleration stays off", async () => {
    const {route, requests, tick} = fixture();
    const pending = route.get(url);
    requests[0].load(404);
    assert.equal((await pending).status, 404);
    route.setXgetBase("");
    const timeout = route.get(url, { rounds: 1 });
    tick(9000);
    assert.equal(requests.length, 2);
    assert.equal((await timeout).status, 408);
});

test("repeated slow direct losses temporarily promote xget; proxy errors fall back", async () => {
    const {route, requests, tick} = fixture();
    for (let i = 0; i < 3; i++) {
        const pending = route.get(url);
        assert.equal(requests.at(-1).url, url);
        tick(1500);
        requests.at(-1).load();
        assert.equal((await pending).via, "xget");
        assert.equal(requests.at(-2).aborted, true);
    }
    const pending = route.get(url);
    assert.equal(requests.at(-1).url, route.toXget(url));
    requests.at(-1).load(403);
    await flush();
    assert.equal(requests.at(-1).url, url);
    requests.at(-1).load();
    assert.equal((await pending).via, "direct");
});

test("concurrent requests have independent stall timers and retries", async () => {
    const {route, requests, tick, timers} = fixture();
    const slow = route.get(url, {hedge: false, timeoutMs: 250});
    const active = route.get(url, {hedge: false, timeoutMs: 250, stallTimeoutMs: 500});
    requests[1].progress(5);
    tick(250);
    await flush();
    assert.equal(requests.length, 3);
    assert.equal(requests[0].aborted, true);
    assert.ok(!requests[1].aborted);
    requests[1].load();
    requests[2].load();
    assert.ok((await active).ok && (await slow).ok);
    assert.equal(timers.size, 0);
});

test("oversize XHR cancels both routes without retry or breaker penalty", async () => {
    const {route, requests, tick} = fixture();
    const result = route.get(url, {maxBytes: 1024});
    tick(1501); requests[0].progress(1025);
    assert.equal((await result).oversize, true);
    assert.equal(requests.length, 2);
    assert.ok(requests.every(r => r.aborted));
});
test('whole-file requests reject 204 and 206 without reporting progress', async () => {
    for (const status of [204, 206]) {
        const {route, requests} = fixture();
        const pending = route.get(url, {hedge:false, rounds:1, onProgress: () => assert.fail()});
        requests[0].status = status; requests[0].onprogress({loaded:1});
        requests[0].load(status); assert.equal((await pending).ok, false);
    }
});
