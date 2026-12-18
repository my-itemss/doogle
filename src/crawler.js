import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import * as cheerio from 'cheerio'
import robotsParser from 'robots-parser'
import { pool, query } from './db.js'

const BIG = process.argv.includes('--big')
const args = process.argv.slice(2).filter(a => !a.startsWith('--'))
const REFRESH = process.argv.includes('--refresh')
const daysFlag = process.argv.find(a => a.startsWith('--days='))
const STALE_DAYS = daysFlag ? Number(daysFlag.slice(7)) : 7
const BOT = 'DoogleBot'
const AGENT = 'Mozilla/5.0 (compatible; DoogleBot/1.0)'
const PER_HOST = Number(process.env.MAX_PER_HOST) || (BIG ? 10_000 : 30)
const hostCount = new Map()
const SEEDS = readFileSync(new URL('../data/seeds.txt', import.meta.url), 'utf8')
  .split('\n').map(line => line.trim()).filter(Boolean)
const CONCURRENCY = Number(process.env.CONCURRENCY) || (BIG ? 32 : 8)
const LINKS_PER_PAGE = BIG ? 30 : 200
const SITEMAP_LIMIT = Number(process.env.SITEMAP_LIMIT) || (BIG ? 5000 : 500)
const sitemapsDone = new Set()
const MAX_PAGES = Number(process.env.MAX_PAGES) || (BIG ? 1_000_000 : 1000)
const MAX_DEPTH = Number(process.env.MAX_DEPTH) || (BIG ? 5 : 3)
const robots = new Map()
const nextVisit = new Map()

const sleep = ms => new Promise(done => setTimeout(done, ms))
const clean = text => (text || '').replace(/\0/g, '').replace(/\s+/g, ' ').trim()
const isPrivate = host => !process.env.ALLOW_LOCAL && /^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/.test(host)

function normalize(href, base) {
  try {
    const url = new URL(href, base)
    if (!['http:', 'https:'].includes(url.protocol) || isPrivate(url.hostname)) return null
    if (/\.(jpe?g|png|gif|svg|webp|pdf|zip|mp4|mp3|css|js|xml|exe|dmg)$/i.test(url.pathname)) return null
    if (/\/(login|logout|signin|signup|register|cart|checkout|account|auth)(\/|$)/i.test(url.pathname)) return null
    url.hash = ''
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid)/.test(key)) url.searchParams.delete(key)
    }
    return url.href.length < 500 ? url.href : null
  } catch {
    return null
  }
}

const request = (url, headers = {}) =>
  fetch(url, { headers: { 'user-agent': AGENT, ...headers }, signal: AbortSignal.timeout(10000) })

function getRobots(origin) {
  if (!robots.has(origin)) {
    const file = `${origin}/robots.txt`
    robots.set(origin, request(file)
      .then(async res => {
        const rules = res.status >= 500 ? 'User-agent: *\nDisallow: /' : res.ok ? await res.text() : ''
        return robotsParser(file, rules)
      })
      .catch(() => robotsParser(file, '')))
  }
  return robots.get(origin)
}

async function politeWait(url) {
  const { host, origin } = new URL(url)
  const rules = await getRobots(origin)
  if (rules.isAllowed(url, BOT) === false) return false

  const delay = (rules.getCrawlDelay(BOT) || 1) * 1000
  const at = Math.max(Date.now(), nextVisit.get(host) || 0)
  nextVisit.set(host, at + delay)
  await sleep(at - Date.now())
  return true
}

async function readSitemap(url, level = 0) {
  try {
    const res = await request(url)
    if (!res.ok) return []
    const raw = Buffer.from(await res.arrayBuffer())
    const xml = (url.endsWith('.gz') || raw[0] === 0x1f ? gunzipSync(raw) : raw).toString('utf8')
    const locs = [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]\s]+)/g)].map(m => m[1].replace(/&amp;/g, '&'))
    if (!xml.includes('<sitemapindex') || level > 1) return locs

    const found = []
    for (const child of locs.slice(0, 20)) {
      found.push(...(await readSitemap(child, level + 1)))
      if (found.length >= SITEMAP_LIMIT) break
    }
    return found
  } catch {
    return []
  }
}

async function addSitemaps(origin) {
  if (sitemapsDone.has(origin)) return
  sitemapsDone.add(origin)

  const listed = (await getRobots(origin)).getSitemaps().slice(0, 3)
  const maps = listed.length ? listed : [`${origin}/sitemap.xml`]
  const found = []
  for (const map of maps) found.push(...(await readSitemap(map)))

  const urls = [...new Set(found.map(u => normalize(u)).filter(Boolean))].slice(0, SITEMAP_LIMIT)
  if (urls.length) {
    await query('insert into queue (url, depth) select unnest($1::text[]), 1 on conflict do nothing', [urls])
  }
}

async function visit({ url, depth }) {
  const host = new URL(url).host
  if ((hostCount.get(host) || 0) >= PER_HOST) return 'host limit reached'
  if (!(await politeWait(url))) return 'blocked by robots.txt'

  const [known] = await query('select etag, last_modified from pages where url = $1', [url])
  const res = await request(url, {
    ...(known?.etag && { 'if-none-match': known.etag }),
    ...(known?.last_modified && { 'if-modified-since': known.last_modified })
  })
  if (res.status === 304) {
    await query('update pages set crawled_at = now() where url = $1', [url])
    return 'unchanged'
  }
  const finalUrl = normalize(res.url)
  const type = res.headers.get('content-type') || ''
  const size = Number(res.headers.get('content-length')) || 0
  if (!res.ok) return `HTTP ${res.status}`
  if (!finalUrl || !type.includes('text/html') || size > 3_000_000) return 'not a usable HTML page'

  const $ = cheerio.load(await res.text())
  const declared = $('link[rel="canonical"]').attr('href')
  const canonical = declared ? normalize(declared, finalUrl) : null
  const pageUrl = canonical && new URL(canonical).host === new URL(finalUrl).host ? canonical : finalUrl
  const meta = $('meta[name="robots"]').attr('content') || ''

  const links = [...new Set(
    $('a[href]').map((_, a) => normalize($(a).attr('href'), finalUrl)).get()
  )].slice(0, LINKS_PER_PAGE)

  let result = 'noindex'
  if (!meta.includes('noindex')) {
    result = 'indexed'
    hostCount.set(host, (hostCount.get(host) || 0) + 1)
    const images = $('img[src][alt]').map((_, img) => {
      try {
        const src = new URL($(img).attr('src'), finalUrl)
        const alt = clean($(img).attr('alt'))
        return src.protocol.startsWith('http') && alt.length > 3 ? { src: src.href, alt } : null
      } catch {
        return null
      }
    }).get().slice(0, 30)

    $('script, style, noscript, nav, footer, svg, iframe').remove()
    $('p, div, li, td, h1, h2, h3, br').append(' ')

    const title = clean($('title').first().text()) || finalUrl
    const description = clean($('meta[name="description"]').attr('content'))
    const body = clean($('body').text()).slice(0, 60_000)

    const hash = createHash('md5').update(body).digest('hex')
    const [copy] = await query('select url from pages where content_hash = $1 and url <> $2 limit 1', [hash, pageUrl])

    if (copy && body.length > 200) {
      result = 'duplicate content'
    } else {
      const [page] = await query(
        `insert into pages (url, host, title, description, body, content_hash, etag, last_modified)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (url) do update set title = $3, description = $4, body = $5, content_hash = $6,
           etag = $7, last_modified = $8, crawled_at = now()
         returning id`,
        [pageUrl, new URL(pageUrl).host, title.slice(0, 300), description.slice(0, 500), body, hash,
         res.headers.get('etag'), res.headers.get('last-modified')]
      )

      await query(
        `insert into images (page_id, src, alt)
         select $1, * from unnest($2::text[], $3::text[]) on conflict do nothing`,
        [page.id, images.map(i => i.src), images.map(i => i.alt.slice(0, 300))]
      )
    }
  }

  if (meta.includes('nofollow')) return result

  await query(
    'insert into links (from_url, to_url) select $1, unnest($2::text[]) on conflict do nothing',
    [finalUrl, links]
  )
  if (depth < MAX_DEPTH) {
    await query(
      'insert into queue (url, depth) select unnest($1::text[]), $2 on conflict do nothing',
      [links, depth + 1]
    )
  }
  if (depth === 0) await addSitemaps(new URL(finalUrl).origin)
  return result
}

async function pageRank() {
  const pages = await query('select url from pages')
  const n = pages.length
  if (!n) return

  const index = new Map(pages.map((p, i) => [p.url, i]))
  const out = pages.map(() => [])
  for (const { from_url, to_url } of await query('select from_url, to_url from links')) {
    const a = index.get(from_url)
    const b = index.get(to_url)
    if (a !== undefined && b !== undefined && a !== b) out[a].push(b)
  }

  let rank = new Array(n).fill(1 / n)
  for (let step = 0; step < 30; step++) {
    const next = new Array(n).fill(0.15 / n)
    let loose = 0
    out.forEach((targets, i) => {
      if (!targets.length) loose += rank[i]
      for (const t of targets) next[t] += (0.85 * rank[i]) / targets.length
    })
    for (let i = 0; i < n; i++) next[i] += (0.85 * loose) / n
    rank = next
  }

  const top = rank.reduce((a, b) => Math.max(a, b), 0)
  await query(
    `update pages p set rank = v.score
     from (select unnest($1::text[]) as url, unnest($2::real[]) as score) v
     where p.url = v.url`,
    [pages.map(p => p.url), rank.map(r => r / top)]
  )
}

async function finalize() {
  await pageRank()
  await query(
    `insert into words (word, hits)
     select word, nentry from ts_stat($$select to_tsvector('simple', title || ' ' || body) from pages$$)
     where word ~ '^[a-z]{3,30}$'
     on conflict (word) do update set hits = excluded.hits`
  )
}

async function main() {
  await query(`update queue set status = 'pending' where status = 'working'`)

  if (REFRESH) {
    await query(
      `insert into queue (url, depth) select url, $2::int from pages
       where crawled_at < now() - make_interval(days => $1::int)
       on conflict (url) do update set status = 'pending', depth = $2::int`,
      [STALE_DAYS, MAX_DEPTH]
    )
  }

  let seeds = args
  const [{ waiting }] = await query(`select count(*)::int as waiting from queue where status = 'pending'`)
  if (!seeds.length && !waiting && !REFRESH) seeds = SEEDS

  for (const seed of seeds) {
    const url = normalize(seed)
    if (!url) continue
    await query(
      `insert into queue (url) values ($1) on conflict (url) do update set status = 'pending', depth = 0`,
      [url]
    )
  }

  let indexed = 0
  while (indexed < MAX_PAGES) {
    const batch = await query(
      `update queue set status = 'working' where url in (
         select url from queue where status = 'pending' order by depth, rand limit $1
       ) returning url, depth`,
      [Math.min(CONCURRENCY, MAX_PAGES - indexed)]
    )
    if (!batch.length) break

    const done = await Promise.all(batch.map(async item => {
      let result
      try {
        result = await visit(item)
      } catch (err) {
        result = `failed (${err.cause?.code || err.message})`
      }
      console.log(result === 'indexed' ? '✓' : '–', item.url, result === 'indexed' ? '' : result)
      await query(`update queue set status = 'done' where url = $1`, [item.url])
      return result === 'indexed'
    }))
    indexed += done.filter(Boolean).length
  }

  await finalize()

  const top = await query('select title, host from pages order by rank desc limit 5')
  const [{ total }] = await query('select count(*)::int as total from pages')
  console.log(`\nDone. ${indexed} pages indexed this run, ${total} in total. Top ranked:`)
  top.forEach(p => console.log(`  ${p.title.slice(0, 60)} (${p.host})`))
  await pool.end()
}

main()
