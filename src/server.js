import express from 'express'
import { fileURLToPath } from 'node:url'
import { query } from './db.js'
import { searchPages, searchImages, didYouMean, suggest, related, remember } from './search.js'

const app = express()
const here = path => fileURLToPath(new URL(path, import.meta.url))

app.use(express.json({ limit: '2kb' }))
app.use(express.static(here('../public'), { extensions: ['html'] }))
app.use('/fa', express.static(here('../node_modules/@fortawesome/fontawesome-free')))

const QUESTION = /^(what|how|why|who|when|where|which|is|are|can|does|do)\b/i
const SINCE = { day: '1 day', week: '7 days', month: '30 days' }
const text = value => String(value || '').trim().slice(0, 200)

const handle = fn => async (req, res) => {
  try {
    res.json(await fn(req))
  } catch (err) {
    console.error(err)
    res.status(500).json({ error: 'Search failed. Please try again.' })
  }
}

const visits = new Map()
function limit(req, res, next) {
  const now = Date.now()
  const recent = (visits.get(req.ip) || []).filter(t => now - t < 60_000)
  if (recent.length >= 120) return res.status(429).json({ error: 'Too many searches. Slow down a little.' })
  if (visits.size > 10_000) visits.clear()
  visits.set(req.ip, [...recent, now])
  next()
}

const cache = new Map()
async function cached(key, load) {
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < 60_000) return hit.data
  const data = await load()
  cache.set(key, { data, at: Date.now() })
  if (cache.size > 500) cache.delete(cache.keys().next().value)
  return data
}

app.get('/api/search', limit, handle(async req => {
  const q = text(req.query.q)
  const page = Math.min(Math.max(parseInt(req.query.page) || 1, 1), 100)
  const type = req.query.type === 'images' ? 'images' : 'web'
  const since = SINCE[req.query.since] || null
  const sort = req.query.sort === 'date' ? 'date' : 'relevance'
  if (!q) return { results: [], total: 0, perPage: 10 }

  return cached([q, type, page, since, sort].join('|'), async () => {
    const started = performance.now()
    const data = await (type === 'images' ? searchImages(q, page) : searchPages(q, page, { since, sort }))

    if (data.total && page === 1) await remember(q)
    if (!data.total && page === 1) data.suggestion = await didYouMean(q)
    if (page === 1 && type === 'web') {
      data.related = await related(q)
      if (QUESTION.test(q) && data.results[0]) data.featured = data.results[0]
    }

    return { ...data, seconds: ((performance.now() - started) / 1000).toFixed(2) }
  })
}))

app.get('/api/suggest', limit, handle(req => suggest(text(req.query.q))))

app.get('/api/random', handle(async () => {
  const [row] = await query('select url from pages offset floor(random() * greatest((select count(*) from pages), 1))::int limit 1')
  return row || {}
}))

app.get('/api/stats', handle(async () => {
  const [row] = await query(
    `select (select count(*) from pages)::int as pages,
            (select count(distinct host) from pages)::int as sites,
            (select count(*) from images)::int as images`
  )
  return row
}))

const submissions = new Map()

app.post('/api/submit', handle(async req => {
  const used = (submissions.get(req.ip) || []).filter(t => Date.now() - t < 3600_000)
  if (used.length >= 5) return { ok: false, message: 'Too many submissions. Try again later.' }

  let url
  try {
    url = new URL(text(req.body?.url))
  } catch {
    return { ok: false, message: 'Enter a full address, like https://example.com' }
  }
  const publicHost = url.hostname.includes('.') && !/^(\d+\.){3}\d+$/.test(url.hostname)
  if (!['http:', 'https:'].includes(url.protocol) || !publicHost) {
    return { ok: false, message: 'Only public websites can be added.' }
  }

  url.hash = ''
  await query(
    `insert into queue (url) values ($1) on conflict (url) do update set status = 'pending', depth = 0`,
    [url.href]
  )
  submissions.set(req.ip, [...used, Date.now()])
  return { ok: true, message: 'Added. It will appear after the next crawl.' }
}))

const escapeHtml = value =>
  String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

app.get('/cache', async (req, res) => {
  try {
    const [page] = await query(
      'select url, title, body, description, crawled_at from pages where url = $1',
      [String(req.query.url || '').slice(0, 500)]
    )
    if (!page) return res.status(404).type('html').send('<p style="font-family:sans-serif;padding:2rem">No stored copy of that page.</p>')

    const date = new Date(page.crawled_at).toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' })
    res.type('html').send(`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Stored copy: ${escapeHtml(page.title)}</title><link rel="stylesheet" href="/style.css"></head>
<body class="mx-auto max-w-3xl px-5 py-8 text-neutral-800">
  <div class="mb-8 rounded-2xl bg-neutral-100 p-4 text-sm text-neutral-600">
    This is Doogle's stored copy of <a class="text-blue-700 underline" href="${escapeHtml(page.url)}">${escapeHtml(page.url)}</a>,
    saved on ${escapeHtml(date)}. It shows text only, and the page may have changed since.
  </div>
  <h1 class="mb-4 text-2xl font-semibold">${escapeHtml(page.title)}</h1>
  <p class="break-words leading-7">${escapeHtml(page.body || page.description)}</p>
</body></html>`)
  } catch (err) {
    console.error(err)
    res.status(500).send('Could not load the stored copy.')
  }
})

const port = process.env.PORT || 3000
app.listen(port, () => console.log(`Doogle running at http://localhost:${port}`))
