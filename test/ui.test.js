const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const read = name => fs.readFileSync(require.resolve('../app/' + name), 'utf8');
const sample = 'https://github.com/o/repo/tree/main/中文%23?x=a+b&v=2#L3';

function mount(route = {}) {
    const events = {}, calls = [], storage = new Map();
    const scope = {
        $watchGroup(keys, fn) { events[keys[1]] = phase => fn([scope.job, phase]); },
        $on(key, fn) { events[key] = fn; }
    };
    const win = {
        location: {origin: 'https://example.org', pathname: '/DownGit/'},
        DownGitUrl: {parse(url) {
            if (new URL(url).hostname !== 'github.com') throw Error('invalid');
            return {kind: 'tree'};
        }},
        localStorage: {
            getItem: key => storage.get(key),
            setItem: (key, value) => storage.set(key, value),
            removeItem: key => storage.delete(key)
        }
    };
    const service = {downloadZippedFiles(params, progress) {
        calls.push(params);
        progress.isProcessing.val = true;
        return {phase: 'listing', cancel() { this.phase = 'cancelled'; }};
    }};
    const module = {config(config) {
        config.at(-1)({when(path, options) {
            options.controller.at(-1)(scope, route, {}, () => {}, win, {warning() {}}, service,
                {getXgetBase() {}, getDefaultXgetBase() {}}, {getLocale() {}, t: key => key});
        }});
    }};
    vm.runInNewContext(read('home/home.js'), {angular: {module: () => module}, URL});
    return {scope, calls, storage, events};
}

test('share preserves nested characters, options and Pages prefix, then replays once', () => {
    const {scope} = mount();
    scope.url = sample;
    scope.options.fileName = 'a & b.zip';
    scope.options.rootName = 'a+#';
    scope.createDownLink();
    assert.ok(scope.downUrl.startsWith('https://example.org/DownGit/#/home?url='));
    const params = Object.fromEntries(new URLSearchParams(scope.downUrl.split('?')[1]));
    assert.deepEqual(params, {url: sample, fileName: 'a & b.zip', rootDirectory: 'a+#'});
    const replay = mount(params);
    replay.scope.download();
    assert.equal(replay.calls.length, 1);
    assert.deepEqual({...replay.calls[0]}, {...params, preview: false});
});

test('preview counts selected bytes, prevents duplicate starts, cancels on route exit', () => {
    const {scope, calls, events} = mount();
    scope.url = sample;
    scope.options.keepRoot = false;
    scope.download(true);
    assert.equal(calls[0].preview, true);
    assert.equal(calls[0].rootDirectory, 'false');
    scope.isProcessing.val = false;
    scope.job.phase = 'preview';
    scope.job.items = [{size: 10, selected: true}, {size: 15, selected: false}];
    events['job.phase']('preview');
    assert.equal(scope.selectedBytes, 10);
    scope.selectAll(true);
    assert.equal(scope.selectedCount, 2);
    assert.equal(scope.selectedBytes, 25);
    scope.download();
    assert.equal(calls.length, 1);
    events.$destroy();
    assert.equal(scope.job.phase, 'cancelled');
});

test('invalid URLs rejected; history excludes query and fragment and can be cleared', () => {
    const {scope, calls, storage, events} = mount({url: 'not a URL'});
    assert.equal(calls.length, 0);
    scope.url = sample;
    scope.download();
    events['job.phase']('done');
    const stored = JSON.parse(storage.get('downgit.recent'));
    assert.deepEqual(stored, [new URL(sample).origin + new URL(sample).pathname]);
    scope.clearRecent();
    assert.equal(storage.size, 0);
});

test('both locales define template labels, phases and engine errors', () => {
    let messages;
    const api = {constant(_, config) { messages = config.messages; }, factory() {}};
    vm.runInNewContext(read('shared/i18n.js'), {angular: {module: () => api}});
    const keys = [...read('home/home.html').matchAll(/\bt(?:Html)?\('([\w.]+)'\)/g)].map(m => m[1]);
    for (const phase of 'listing preview downloading packing done failed cancelled redirect picking committing'.split(' ')) keys.push('phase.' + phase);
    for (const key of 'list limit forbidden missing empty pack incomplete failed'.split(' ')) keys.push('engine.' + key);
    for (const key of 'pointer download size hash verify unavailable unknown'.split(' ')) keys.push('lfs.' + key);
    for (const locale of ['en', 'zh-CN']) for (const key of keys) assert.ok(messages[locale][key], locale + ': ' + key);
});

test('a new download releases the previous failed job', () => {
    const {scope, calls} = mount({url: sample});
    const first = scope.job;
    first.phase = 'failed';
    scope.isProcessing.val = false;
    scope.download();
    assert.equal(first.phase, 'cancelled');
    assert.equal(calls.length, 2);
});
test('preview filters across pages without changing selection or archive order', () => {
    const {scope, events} = mount();
    const items = Array.from({length: 60}, (_, i) => ({path: `中文/A${i}.BIN`, size: i, selected: true}));
    items.push({path: 'README', size: 5, selected: true}, {path: 'x.bin', unknown: true, selected: true});
    scope.job = {items, canStream: true, budget: 512};
    events['job.phase']('preview');
    assert.equal(scope.recommendStream, true);
    scope.page.offset = 50;
    Object.assign(scope.page, {query: ' 中文/a ', type: '.bin', sort: 'size'});
    scope.filterPreview();
    assert.equal(scope.page.offset, 0);
    assert.equal(scope.matches.length, 60);
    assert.equal(scope.pageCount, 2);
    assert.equal(scope.matches[0], items[59]);
    assert.equal(items[0].size, 0);
    scope.selectAll(false);
    assert.equal(scope.selectedCount, 2);
    assert.equal(scope.selectionUnknown, true);
    scope.page.query = ''; scope.filterPreview();
    assert.equal(scope.matches.at(-1), items[61]);
    scope.onlyMatches();
    assert.equal(scope.selectedCount, 61);
    assert.equal(items[60].selected, false);
    scope.page.query = 'absent'; scope.filterPreview(); scope.onlyMatches();
    assert.equal(scope.selectedCount, 61);
    scope.resetPreview();
    assert.equal(scope.matches.length, 62);
    assert.equal(scope.pageCount, 2);
    assert.equal(scope.selectedCount, 61);
    events['job.phase']('cancelled');
    assert.equal(scope.matches, null);
});

test('preview distinguishes extensionless paths and ZIP limits from memory budget', () => {
    const {scope, events} = mount();
    scope.job = {items: [{path: 'a.b/.env', size: 10}, {path: 'x.TXT', size: 20}], budget: 10, canStream: true};
    events['job.phase']('preview');
    scope.page.type = '-'; scope.filterPreview(); scope.selectAll(true);
    assert.equal(scope.selectedBytes, 10);
    assert.equal(scope.recommendStream, false);
    scope.resetPreview(); scope.selectAll(true);
    assert.equal(scope.recommendStream, true);
    scope.job.items[0].size = 0xffffffff; scope.updateSelection();
    assert.equal(scope.zipTooLarge, true);
    assert.equal(scope.recommendStream, false);
});
