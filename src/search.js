import { query } from './db.js'

const PER_PAGE = 10
const DATE = /^\d{4}-\d{2}-\d{2}$/

export function parse(input) {
  const f = { site: null, notSites: [], titles: [], urls: [], after: null, before: null }

  const terms = input
    .replace(/(?<!\S)(-?)(site|intitle|inurl|after|before):("[^"]+"|\S+)/gi, (_, minus, op, raw) => {
      const value = raw.replace(/"/g, '').toLowerCase()
      switch (op.toLowerCase()) {
        case 'site': minus ? f.notSites.push(value) : (f.site = value); break
        case 'intitle': if (!minus) f.titles.push(value); break
        case 'inurl': if (!minus) f.urls.push(value.replace(/[%_\\]/g, '')); break
        case 'after': if (DATE.test(value)) f.after = value; break
        case 'before': if (DATE.test(value)) f.before = value; break
      }
      return ' '
    })
    .replace(/\s+/g, ' ')
    .trim()

  const filtered = f.site || f.notSites.length || f.titles.length || f.urls.length || f.after || f.before
  return { ...f, terms, empty: !terms && !filtered }
}

export async function searchPages(input, page, { since = null, sort = 'relevance' } = {}) {
  const p = parse(input)
  if (p.empty) return { results: [], total: 0, perPage: PER_PAGE }

  const rows = await query(
    `with q as (select websearch_to_tsquery('english', $1::text) as tsq),
     matched as (
       select p.id, p.host,
         case when $11::text = 'date' then extract(epoch from p.crawled_at)
              else (ts_rank_cd(p.search, q.tsq, 32) + 0.001) * (1 + p.rank * 2) end as score
       from pages p, q
       where ($1::text = '' or p.search @@ q.tsq)
         and ($2::text is null or p.host = $2 or p.host like '%.' || $2)
         and not exists (select 1 from unnest($6::text[]) n where p.host = n or p.host like '%.' || n)
         and not exists (select 1 from unnest($7::text[]) w
                         where not (to_tsvector('english', p.title) @@ plainto_tsquery('english', w)))
         and not exists (select 1 from unnest($8::text[]) w where p.url not ilike '%' || w || '%')
         and ($5::interval is null or p.crawled_at > now() - $5::interval)
         and ($9::date is null or p.crawled_at >= $9::date)
         and ($10::date is null or p.crawled_at < $10::date + 1)
     ),
     ranked as (
       select id, score, count(*) over() as total,
         row_number() over (partition by host order by score desc, id) as per_host
       from matched
     ),
     hits as (
       select * from ranked order by (per_host > 2), score desc, id limit $3 offset $4
     )
     select p.url, p.title, h.total, p.crawled_at,
       ts_headline('english', coalesce(nullif(left(p.body, 20000), ''), p.description), q.tsq,
         'StartSel=[[, StopSel=]], MaxWords=32, MinWords=18, MaxFragments=2') as snippet
     from hits h join pages p on p.id = h.id cross join q
     order by (h.per_host > 2), h.score desc, h.id`,
    [p.terms, p.site, PER_PAGE, (page - 1) * PER_PAGE, since, p.notSites, p.titles, p.urls, p.after, p.before, sort]
  )

  return { results: rows, total: Number(rows[0]?.total || 0), perPage: PER_PAGE }
}

export async function searchImages(input, page) {
  const rows = await query(
    `select i.src, i.alt, p.url, count(*) over() as total
     from images i join pages p on p.id = i.page_id
     where to_tsvector('english', i.alt) @@ websearch_to_tsquery('english', $1)
     order by p.rank desc, i.id
     limit 30 offset $2`,
    [parse(input).terms, (page - 1) * 30]
  )

  return { results: rows, total: Number(rows[0]?.total || 0), perPage: 30 }
}

export async function didYouMean(input) {
  const fixed = await Promise.all(parse(input).terms.toLowerCase().split(/\s+/).map(async word => {
    if (!/^[a-z]{3,30}$/.test(word)) return word
    const [match] = await query(
      `select word from words where word % $1
       order by (word = $1) desc, similarity(word, $1) desc, hits desc limit 1`,
      [word]
    )
    return match?.word || word
  }))

  const suggestion = fixed.join(' ')
  return suggestion === parse(input).terms.toLowerCase() ? null : suggestion
}

export async function suggest(prefix) {
  const safe = prefix.toLowerCase().replace(/[%_\\]/g, '')
  if (safe.length < 2) return []

  const rows = await query(
    `select text from (
       (select query as text, 1 as kind, hits from searches where query like $1 order by hits desc limit 5)
       union all
       (select word, 2, hits from words where word like $1 order by hits desc limit 5)
     ) s group by text order by min(kind), max(hits) desc limit 7`,
    [safe + '%']
  )
  return rows.map(r => r.text)
}

export const related = (input, limit = 6) =>
  query(
    `select query from searches where query % $1 and query <> $1
     order by similarity(query, $1) desc, hits desc limit $2`,
    [input.toLowerCase(), limit]
  ).then(rows => rows.map(r => r.query))

export const remember = input =>
  query(
    'insert into searches (query) values ($1) on conflict (query) do update set hits = searches.hits + 1',
    [input.toLowerCase()]
  )
