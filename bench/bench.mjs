#!/usr/bin/env node
// DownGit 提速压测 —— "逐文件 raw" vs "整仓 archive + 重打包"
// 用法:
//   node bench.mjs --base direct --repo github/gitignore --ref main --subdir Global
//   node bench.mjs --base both --xget https://your-xget.workers.dev --sweep 10,50,150,343
import { performance } from 'node:perf_hooks'
import { writeFileSync } from 'node:fs'

const A = new Map()
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i]
  if (!k.startsWith('--')) continue
  const next = process.argv[i + 1]
  A.set(k.slice(2), next && !next.startsWith('--') ? next : 'true')
}
const opt = (k, d) => (A.has(k) ? A.get(k) : d)
const NUM = (k, d) => Number(opt(k, d))

const REPO = opt('repo', 'github/gitignore')
const REF = opt('ref', 'main')
const SUBDIR = opt('subdir', 'Global')
const N = NUM('n', 20)
const CONC = NUM('concurrency', 6)
const REPEAT = NUM('repeat', 2)
const XGET = opt('xget', 'https://xget.xi-xu.me').replace(/\/+$/, '')
const ORIGIN = opt('origin', 'https://downgit.github.io')
const ORIGIN_HDR = opt('no-origin', '') === 'true' ? {} : { Origin: ORIGIN }
const BASES = opt('base', 'direct') === 'both' ? ['direct', 'xget'] : [opt('base', 'direct')]
const SWEEP = opt('sweep', '').split(',').map(Number).filter(n => n > 0)
const ARCHIVE_BASE = opt('archive-base', 'github') // github | codeload | xget
const RELIABILITY_PROBES = NUM('probes', 8)
const PACE = NUM('pace', 0) // ms between requests, for flaky/rate-limited targets
const TIMEOUT = NUM('timeout', 90000)
const UA = 'downgit-bench/1.0'

const repoName = REPO.split('/')[1]
const rootDir = repoName + '-' + REF
const sleep = ms => new Promise(r => setTimeout(r, ms))
const kb = n => Math.round(n / 1024)

async function timedFetch(url, { extraHeaders = {}, keep = false, timeout = TIMEOUT } = {}) {
  const ac = new AbortController()
  const timer = setTimeout(() => ac.abort(), timeout)
  const t0 = performance.now()
  try {
    const res = await fetch(url, { redirect: 'follow', signal: ac.signal, headers: { 'User-Agent': UA, ...ORIGIN_HDR, ...extraHeaders } })
    let ttfb = null, bytes = 0
    const chunks = []
    if (res.body) {
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (ttfb === null) ttfb = performance.now() - t0
        bytes += value.byteLength
        if (keep) chunks.push(Buffer.from(value))
      }
    }
    const total = performance.now() - t0
    const h = res.headers
    return {
      ok: res.ok, code: res.status, ttfb: ttfb ?? total, total, bytes,
      cache: h.get('cf-cache-status') || h.get('x-cache') || '', age: h.get('age') || '',
      acao: h.get('access-control-allow-origin') || '', rl: h.get('x-ratelimit-remaining') || '',
      body: keep ? Buffer.concat(chunks) : undefined,
    }
  } finally { clearTimeout(timer) }
}

async function fetchRetry(url, opts = {}, attempts = 4) {
  let last
  for (let i = 0; i < attempts; i++) {
    try {
      last = await timedFetch(url, opts)
      if (last.code !== 429 && last.code !== 403 && last.code !== 0) return last
      const wait = Math.min(30000, 1500 * 2 ** i)
      process.stderr.write('    [backoff] ' + last.code + ' -> ' + wait + 'ms  ' + url + '\n')
      await sleep(wait)
    } catch (e) {
      last = { ok: false, code: 0, error: String(e?.message || e), ttfb: 0, total: 0, bytes: 0 }
      await sleep(1000 * (i + 1))
    }
  }
  return last
}

async function pool(items, limit, fn) {
  const out = new Array(items.length)
  let idx = 0
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    for (;;) { const i = idx++; if (i >= items.length) return; out[i] = await fn(items[i], i) }
  }))
  return out
}

const stat = (arr, key) => {
  const v = arr.filter(x => x && typeof x[key] === 'number' && x.ok !== false).map(x => x[key]).sort((a, b) => a - b)
  if (!v.length) return null
  const at = p => v[Math.min(v.length - 1, Math.floor(p * (v.length - 1)))]
  return { n: v.length, min: Math.round(v[0]), p50: Math.round(at(0.5)), p95: Math.round(at(0.95)), max: Math.round(v[v.length - 1]) }
}

function urlOf(base, kind, file = '') {
  const enc = file.split('/').map(encodeURIComponent).join('/')
  if (kind === 'raw') return base === 'direct'
    ? 'https://raw.githubusercontent.com/' + REPO + '/' + REF + '/' + enc
    : XGET + '/gh/' + REPO + '/raw/' + REF + '/' + enc
  if (kind === 'archive') {
    if (base === 'xget' || ARCHIVE_BASE === 'xget') return XGET + '/gh/' + REPO + '/archive/' + REF + '.zip'
    if (ARCHIVE_BASE === 'codeload') return 'https://codeload.github.com/' + REPO + '/zip/refs/heads/' + encodeURIComponent(REF)
    return 'https://github.com/' + REPO + '/archive/' + REF + '.zip'
  }
  if (kind === 'apilist') return 'https://api.github.com/repos/' + REPO + '/contents/' + enc + '?ref=' + REF
  throw new Error('kind ' + kind)
}

const results = { meta: { repo: REPO, ref: REF, subdir: SUBDIR, concurrency: CONC, xget: XGET, origin: ORIGIN, at: new Date().toISOString() }, runs: [] }
const log = (...a) => console.log(...a)

async function listFiles() {
  const t0 = performance.now()
  const res = await fetch(urlOf('direct', 'apilist', SUBDIR), { headers: { 'User-Agent': UA, Accept: 'application/vnd.github+json' } })
  const j = await res.json()
  const ms = Math.round(performance.now() - t0)
  const list = Array.isArray(j) ? j.filter(x => x.type === 'file').map(x => ({ path: x.path, size: x.size })) : []
  log('  API 列目录: ' + ms + 'ms code=' + res.status + ' 文件=' + list.length + ' 限流剩余=' + (res.headers.get('x-ratelimit-remaining') || '?'))
  results.runs.push({ scenario: 'api-list', ms, code: res.status, files: list.length, remaining: res.headers.get('x-ratelimit-remaining') })
  return list
}

async function repack(buf, label) {
  const { unzipSync, zipSync } = await import('fflate')
  const JSZip = (await import('jszip')).default
  const prefix = (SUBDIR ? rootDir + '/' + SUBDIR : rootDir) + '/'
  let t0 = performance.now()
  const all = unzipSync(new Uint8Array(buf))
  const unzipMs = performance.now() - t0
  t0 = performance.now()
  const picked = {}
  for (const [k, v] of Object.entries(all)) { if (k.startsWith(prefix) && !k.endsWith('/')) picked[k.slice(prefix.length)] = v }
  const store = zipSync(picked, { level: 0 })
  const fflateMs = performance.now() - t0
  t0 = performance.now()
  const jz = await JSZip.loadAsync(buf)
  const out = new JSZip()
  for (const [name, e] of Object.entries(jz.files)) { if (!e.dir && name.startsWith(prefix)) out.file(name.slice(prefix.length), await e.async('uint8array')) }
  const deflated = await out.generateAsync({ type: 'uint8array', compression: 'DEFLATE' })
  const jszipMs = performance.now() - t0
  log('  重打包[' + label + '] 条目=' + Object.keys(picked).length +
    ' | unzip=' + Math.round(unzipMs) + 'ms | fflate store=' + Math.round(fflateMs) + 'ms ' + kb(store.length) + 'KB' +
    ' | jszip deflate=' + Math.round(jszipMs) + 'ms ' + kb(deflated.length) + 'KB')
  results.runs.push({ scenario: 'repack', target: label, entries: Object.keys(picked).length, unzipMs: Math.round(unzipMs), fflateMs: Math.round(fflateMs), fflateBytes: store.length, jszipMs: Math.round(jszipMs), jszipBytes: deflated.length })
}

async function dirRaw(base, paths) {
  const t0 = performance.now()
  const got = await pool(paths, CONC, p => fetchRetry(urlOf(base, 'raw', p)))
  const wall = Math.round(performance.now() - t0)
  return {
    wall, ok: got.filter(x => x && x.ok).length, failed: got.filter(x => !x || !x.ok).length,
    bytes: got.reduce((s, x) => s + (x?.bytes || 0), 0),
    cache: [...new Set(got.map(x => x?.cache).filter(Boolean))],
    ttfb: stat(got, 'ttfb'), codes: [...new Set(got.map(x => x?.code))],
  }
}

async function reliability() {
  const targets = [
    ['github.com HTML(现整仓直链)', 'https://github.com/' + REPO + '/archive/' + REF + '.zip'],
    ['codeload zip', 'https://codeload.github.com/' + REPO + '/zip/refs/heads/' + encodeURIComponent(REF)],
    ['api.github.com', 'https://api.github.com/repos/' + REPO],
    ['raw 单文件', 'https://raw.githubusercontent.com/' + REPO + '/' + REF + '/' + encodeURIComponent((SUBDIR ? SUBDIR + '/README.md' : 'README.md'))],
    ['xget raw', XGET + '/gh/' + REPO + '/raw/' + REF + '/' + encodeURIComponent((SUBDIR ? SUBDIR + '/README.md' : 'README.md'))],
    ['xget archive', XGET + '/gh/' + REPO + '/archive/' + REF + '.zip'],
  ]
  log('== 可靠性探测: 每个目标 ' + RELIABILITY_PROBES + ' 次, 间隔 ' + PACE + 'ms')
  for (const [label, url] of targets) {
    const rs = []
    for (let i = 0; i < RELIABILITY_PROBES; i++) {
      const r = await fetchRetry(url, { timeout: 25000 }, 1)
      rs.push(r)
      if (PACE) await sleep(PACE)
    }
    const ok = rs.filter(x => x && x.ok).length
    const codes = [...new Set(rs.map(x => (x && x.code) || 0))]
    const errs = [...new Set(rs.map(x => x && x.error).filter(Boolean))]
    log('  ' + label.padEnd(26) + ' ok=' + ok + '/' + rs.length + ' codes=' + JSON.stringify(codes) +
      ' ttfb p50=' + ((stat(rs, 'ttfb') || {}).p50 ?? '-') + 'ms p95=' + ((stat(rs, 'ttfb') || {}).p95 ?? '-') + 'ms' +
      (errs.length ? ' err=' + JSON.stringify(errs).slice(0, 120) : ''))
    results.runs.push({ scenario: 'reliability', label, url, ok, total: rs.length, codes, ttfb: stat(rs, 'ttfb'), errs })
  }
  const outFile = 'results-' + Date.now() + '.json'
  writeFileSync(outFile, JSON.stringify(results, null, 2))
  log('结果写入 ' + outFile)
}

async function main() {
  if (opt('mode', 'main') === 'reliability') return reliability()
  log('== repo=' + REPO + '@' + REF + ' subdir=' + (SUBDIR || '(root)') + ' conc=' + CONC + ' targets=' + BASES.join(','))
  const files = await listFiles()
  if (!files.length) { log('无文件'); return }
  const paths = files.map(f => f.path)
  const sizes = files.map(f => f.size || 0)
  const avg = Math.round(sizes.reduce((a, b) => a + b, 0) / sizes.length)
  log('  共 ' + files.length + ' 文件, 合计 ' + kb(sizes.reduce((a, b) => a + b, 0)) + 'KB, 平均 ' + avg + 'B')

  for (const base of BASES) {
    log('\n== [' + base + '] 单文件 raw')
    const cold = await fetchRetry(urlOf(base, 'raw', paths[0]))
    log('  cold: code=' + cold.code + ' ttfb=' + Math.round(cold.ttfb) + 'ms total=' + Math.round(cold.total) + 'ms cache=' + (cold.cache || '-') + ' acao=' + (cold.acao || '-'))
    const warm = []
    for (let i = 0; i < 3; i++) warm.push(await fetchRetry(urlOf(base, 'raw', paths[i % paths.length])))
    log('  warm ttfb: ' + JSON.stringify(stat(warm, 'ttfb')) + '  cache=' + JSON.stringify([...new Set(warm.map(w => w.cache).filter(Boolean))]))
    results.runs.push({ scenario: 'raw-single', target: base, cold: { code: cold.code, ttfb: Math.round(cold.ttfb), acao: cold.acao }, warm: stat(warm, 'ttfb') })

    log('\n== [' + base + '] 整仓 archive (' + REPEAT + ' 次)')
    let keepBuf = null
    for (let i = 0; i < REPEAT; i++) {
      const r = await fetchRetry(urlOf(base, 'archive'), { keep: i === 0, timeout: 180000 })
      if (i === 0 && r.body) keepBuf = r.body
      log('  #' + (i + 1) + ': code=' + r.code + ' ttfb=' + Math.round(r.ttfb) + 'ms total=' + Math.round(r.total) + 'ms size=' + kb(r.bytes) + 'KB cache=' + (r.cache || '-') + ' age=' + (r.age || '-'))
      results.runs.push({ scenario: 'archive', target: base, run: i + 1, code: r.code, ttfb: Math.round(r.ttfb), total: Math.round(r.total), bytes: r.bytes, cache: r.cache, age: r.age })
    }
    if (keepBuf) await repack(keepBuf, base)

    const ns = SWEEP.length ? SWEEP.map(n => Math.min(n, paths.length)) : [Math.min(N, paths.length)]
    log('\n== [' + base + '] 逐文件 vs archive 规模扫描 (并发 ' + CONC + ')')
    for (const n of ns) {
      const d = await dirRaw(base, paths.slice(0, n))
      log('  N=' + String(n).padStart(4) + '  逐文件 wall=' + String(d.wall).padStart(6) + 'ms ok=' + d.ok + ' fail=' + d.failed +
        ' ' + kb(d.bytes) + 'KB ttfb p50=' + (d.ttfb?.p50 ?? '-') + 'p95=' + (d.ttfb?.p95 ?? '-') + ' cache=' + JSON.stringify(d.cache))
      results.runs.push({ scenario: 'sweep', target: base, n, dirRaw: d })
    }
  }

  const outFile = 'results-' + Date.now() + '.json'
  writeFileSync(outFile, JSON.stringify(results, null, 2))
  log('\n结果写入 ' + outFile)
}

main().catch(e => { console.error('FATAL', e); process.exit(1) })
