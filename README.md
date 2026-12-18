<p align="center">
  <img alt="Doogle mark" src="public/doogle-mark.png" height="80">
</p>
<p align="center">
  <img alt="Doogle" src="public/doogle-wordmark.png" height="64">
</p>
<p align="center">
 a small search engine you run yourself: it crawls real websites, ranks them with PageRank and stores everything in Neon 🔎
</p>


<p align="center">
  <a href="#run-it"><img alt="Node" src="https://img.shields.io/badge/node-20%2B-339933?style=flat-square&logo=nodedotjs&logoColor=white" /></a>
  <a href="#architecture"><img alt="Neon" src="https://img.shields.io/badge/neon-postgres-00e599?style=flat-square" /></a>
  <a href="#architecture"><img alt="Tailwind" src="https://img.shields.io/badge/tailwind-v4-06b6d4?style=flat-square&logo=tailwindcss&logoColor=white" /></a>
  <a href="#crawling-at-scale"><img alt="Seeds" src="https://img.shields.io/badge/seed%20sites-154-4285f4?style=flat-square" /></a>
  <a href="#limits-and-costs"><img alt="Scale" src="https://img.shields.io/badge/index-1M%2B%20pages%20possible-ea4335?style=flat-square" /></a>
</p>


> **⚠️ Honest framing.** Doogle is a small, self-hosted search engine, not Google. It searches only the pages **you have crawled**, so its quality grows with the size of your index. It reads public pages, follows `robots.txt` and never logs in anywhere. The parts were tested against a local PostgreSQL 16, a local test website and a few real sites (see [Testing](#testing)). It has **not** been run against a live Neon project, and a crawl of a million pages has **not** been done. "1M+" in the badge is what the crawler is built to allow, not something measured.


## Pages

| Page | What it does |
| --- | --- |
| `/` | Search. Left sidebar with **threads**, **notebooks** and recent searches; top bar with About, Add your site, Images, a pages menu and your profile letter |
| `/history.html` | Your search history by day, with tabs for All, Search and Images, a filter box, delete by entry or by time range, and a switch to turn history off |
| `/notebooks.html` | Your notebooks. Open one to see the pages you saved, rename it, delete it or remove pages |
| `/settings.html` | Display name, history on or off, automatic deletion after 3, 18 or 36 months or never, open results in a new tab, delete all saved data |
| `/about.html`, `/how-it-works.html`, `/privacy.html`, `/terms.html` | Plain-language pages. The privacy and terms pages are starting templates for you to review |

**Threads, notebooks and history are saved in your browser only** (local storage). They are not sent to the server, they are not shared between devices, and clearing browser data removes them. A thread is one run of related searches, a notebook is a named list of saved results, and **Surprise me** opens a random page from the index.

## Table of contents

1. [Run it](#run-it)
2. [Put it online](#put-it-online)
3. [Using Doogle](#using-doogle)
4. [Crawling at scale](#crawling-at-scale)
5. [Configuration](#configuration)
6. [Services](#services)
7. [Limits and costs](#limits-and-costs)
8. [Architecture](#architecture)
9. [Design decisions](#design-decisions)
10. [Project layout](#project-layout)
11. [Testing](#testing)
12. [Extending](#extending)
13. [Troubleshooting](#troubleshooting)
14. [Known limitations](#known-limitations)
15. [Credits](#credits)



## Run it

You need **Node.js 20 or newer** and a free [Neon](https://neon.tech) project.

**1. Get the database address.** In Neon open your project, click **Connect**, and copy the connection string.

**2. Start the project.**

```bash
npm install
cp .env.example .env           # paste the Neon string into DATABASE_URL
npm run setup                  # creates the tables, once (safe to run again)
npm run crawl                  # crawls ~1000 pages from 154 real sites
npm start                      # builds the CSS and opens http://localhost:3000
```

| Setup | Result |
| --- | --- |
| Only `npm run setup` and `npm start` | The site runs, but has nothing to search |
| Plus `npm run crawl` | Web search, image search, suggestions and "Did you mean" work |
| Plus `npm run crawl:big` | A much larger index, see [Crawling at scale](#crawling-at-scale) |



## Put it online

Two things go online: the database (Neon, already done) and the Node server that serves the site and the search API.

| Host | Settings |
| --- | --- |
| Render, Railway, Fly.io or any VPS | Build command `npm install && npm run css`, start command `node src/server.js` |
| Env vars | `DATABASE_URL`, and optionally `PORT` |

The **crawler does not need to run on the server**. Run `npm run crawl` on your own computer with the same `DATABASE_URL`, and the online site will search whatever you have crawled.

### Good to know

- Use the Neon **pooled** connection string for the server if you expect many visitors.
- Free Neon projects scale to zero, so the first search after a quiet period can take a moment.
- Never commit `.env`. It is in `.gitignore`.



## Using Doogle

| Step | Who | What happens |
| --- | --- | --- |
| 1 | You | Type in the search box. Suggestions appear after two letters |
| 2 | You | Press Enter. Results show title, site, address and a highlighted snippet |
| 3 | You | Switch between **All** and **Images**, or move through the pages |
| 4 | You | Click a related search, or the "Did you mean" link after a typo |
| 5 | You | Use the microphone for voice search (supported browsers only) |
| 6 | You | Click **Add your site** in the footer to queue a new website |
| 7 | You | Use the **Any time** menu to show only pages updated in the past day, week or month |
| 8 | You | Press `/` to jump to the search box |
| 9 | You | Click **Advanced** for a form with every filter, or type operators yourself |
| 10 | You | Under any result use **Stored copy** to read Doogle's saved text, or **More from this site** |

**Things to try**

- Search `"exact phrase"`, `python -snake`, `react or vue` and `site:nodejs.org express`
- Type a sum like `(12+8)*3/4^2` for an instant **calculator** answer
- Ask a question like `what is pagerank` to get a **Top answer** card from the best result
- Click the empty search box to see your **recent searches** (kept only in your browser)
- Click **I'm feeling lucky** to jump straight to the top result
- Misspell a word, like `expresso`, to see the correction

**Search operators.** Type these in the box, or use the Advanced form:

| Operator | Example | Meaning |
| --- | --- | --- |
| `"..."` | `"getting started"` | Exact phrase |
| `-word` | `python -snake` | Leave out a word |
| `or` | `react or vue` | Either word |
| `site:` | `site:nodejs.org express` | Only that site and its subdomains |
| `-site:` | `coffee -site:example.com` | Leave out a site |
| `intitle:` | `intitle:guide node` | Word must be in the title |
| `inurl:` | `inurl:docs node` | Word must be in the address |
| `after:` | `node after:2026-01-31` | Crawled on or after that date |
| `before:` | `node before:2026-12-31` | Crawled on or before that date |

An operator can be used alone, for example `inurl:docs` lists every page with `docs` in its address. Use the **Sort by** menu to put the newest crawled pages first. Instant answers also include a **unit converter**, such as `10 km to miles` or `100 f to c`.

**Result variety.** No more than two results per website come before everyone else's, so one site cannot fill the first page. Pages with identical text are stored once, and a page that names a canonical address is stored under that address.

**How results are ranked.** Matches are scored by text relevance (title words count most, then description, then page text) and multiplied by the page's **PageRank**, computed from the links between the pages you crawled. Search never uses outside data.



## Crawling at scale

```bash
npm run crawl                       # ~1000 pages, 30 per site
npm run crawl:big                   # up to 1,000,000 pages, 10,000 per site
npm run crawl https://example.com   # start from your own addresses
npm run recrawl                     # refresh pages older than 7 days (--days=3 to change)
```

How the crawler reaches very large numbers of real pages:

1. **154 starting sites** in `data/seeds.txt` (reference, programming, news, science, health, India, government and universities). Add one address per line.
2. **Sitemaps.** For each starting site it reads `robots.txt` and `sitemap.xml`, including sitemap indexes and `.gz` files, and queues thousands of addresses at once.
3. **Link following.** Every page's links are queued, up to 5 levels deep in `--big` mode.
4. **Resumable.** The queue lives in the database, so you can stop and start again at any time.
5. **Refreshing.** `npm run recrawl` re-checks stale pages with conditional requests (`ETag` and `Last-Modified`), so unchanged pages cost almost no bandwidth and are just marked fresh.
6. **Polite.** It obeys `robots.txt`, honours `Crawl-delay`, and waits at least one second between requests to the same site.

A long crawl is a long job: with 32 pages in flight and politeness delays, expect on the order of tens of thousands of pages per day from one machine, not a million in an hour. That is an estimate, not a measurement.



## Configuration

Copy `.env.example` to `.env`.

| Variable | Default | Why |
| --- | --- | --- |
| `DATABASE_URL` | none | **Required.** Neon connection string |
| `PORT` | `3000` | Port for the website |
| `MAX_PAGES` | `1000` (`--big`: 1,000,000) | Pages to index in one run |
| `MAX_DEPTH` | `3` (`--big`: 5) | How many links away from a starting page to go |
| `MAX_PER_HOST` | `30` (`--big`: 10,000) | Pages per site in one run, so no site takes over |
| `CONCURRENCY` | `8` (`--big`: 32) | Pages fetched at once |
| `SITEMAP_LIMIT` | `500` (`--big`: 5000) | Addresses taken from each site's sitemaps |
| `ALLOW_LOCAL` | empty | Set to `1` only to crawl `localhost` while testing |



## Services

| Path | Purpose |
| --- | --- |
| `/` | The search page. Results use `/?q=...&type=web&page=1` |
| `/api/search` | `q` (operators allowed), `type` (`web` or `images`), `page`, `since` (`day`, `week`, `month`), `sort` (`date`). Returns results, total, time, related searches and a top answer for questions. Cached for 60 seconds, 120 requests per minute per visitor |
| `/api/suggest` | Autocomplete from past searches and indexed words |
| `/cache?url=` | Doogle's stored text of a crawled page, escaped, with a link to the original |
| `/api/random` | One random indexed page, used by **Surprise me** |
| `/api/stats` | Counts of pages, sites and images |
| `/api/submit` | `POST {url}` queues a public website. 5 per hour per visitor |

Commands you run yourself:

| Command | What it does |
| --- | --- |
| `npm run setup` | Create or update the tables |
| `npm run crawl` | Crawl and rank. Takes optional addresses |
| `npm run crawl:big` | The same with large limits |
| `npm run recrawl` | Refresh stale pages. `-- --days=N` sets the age |
| `npm run css` | Build the Tailwind stylesheet |
| `npm start` | Build the CSS and start the server |



## Limits and costs

- **Storage:** every page stores its text and a search index. Plan for **several gigabytes per million pages** (an estimate). Neon's free plan has a small storage cap, so check current limits, and expect to need a paid plan for a large index.
- **Memory:** PageRank is computed in memory after each crawl. For a very large index start Node with more memory, for example `NODE_OPTIONS=--max-old-space-size=4096 npm run crawl:big`.
- **Coverage:** pages that only appear after JavaScript runs (many modern apps) have little text for the crawler to read. Sites that block bots or forbid crawling in `robots.txt` are skipped.
- **Freshness:** pages are only updated when you crawl again.
- **Stored text:** at most 60,000 characters per page.
- **Images:** only images with alt text are indexed, and they are loaded from the original sites.



## Architecture

```mermaid
flowchart LR
    SEED[data/seeds.txt<br/>and Add your site] --> Q[(queue)]
    Q --> CR[Crawler<br/>robots.txt, sitemaps, links]
    CR -->|pages, images, links| DB[(Neon Postgres)]
    CR -->|PageRank, word list| DB
    WEB[Browser<br/>HTML + Tailwind + JS] -->|search, suggest, stats| API[Express server]
    API -->|full-text query| DB
```

**What happens in one crawl run**

1. Take the next addresses from the queue, shallowest first, spread across sites.
2. Check `robots.txt`, wait the polite delay, then download the page.
3. Store title, description, text and images. Pages marked `noindex` are skipped.
4. Queue the page's links, and on a starting page also queue its sitemaps.
5. After the run, compute PageRank and refresh the word list used for spelling help.

**Database tables** (all created by `src/schema.sql`)

| Table | Holds |
| --- | --- |
| `pages` | Address, site, title, description, text, PageRank and a search index |
| `images` | Image address and alt text, linked to its page |
| `links` | Which page links to which, used for PageRank |
| `queue` | Addresses waiting, working or done |
| `words` | Every indexed word with its count, for corrections |
| `searches` | What people searched, for suggestions and related searches |



## Design decisions

- **Postgres does the searching.** Full-text search with a GIN index and `websearch_to_tsquery` gives quotes, `-` and `or` for free, with no separate search server.
- **Weighted text.** Title matches rank above description matches, which rank above body text.
- **PageRank, not just keywords.** A page that many good pages link to ranks higher.
- **Polite by default.** `robots.txt`, crawl delay, a per-site cap and an honest bot name.
- **Sitemaps first for scale.** Reading sitemaps is how a crawler finds thousands of addresses without following every link.
- **The queue is in the database.** Crawls survive restarts and can be added to at any time.
- **Spelling help from your own index.** Corrections use trigram similarity against words you have really indexed.
- **Duplicates handled at crawl time.** A content hash and the page's canonical address keep copies out of the index.
- **Cheap freshness.** Conditional requests mean re-crawling a large index mostly costs 304 replies.
- **Instant answers run in the browser.** The calculator uses a small parser, never `eval`.
- **Operators run in SQL.** Each filter is one indexed condition (GIN indexes on titles, trigram index on addresses), so combining them costs little.
- **Stored copies are plain text.** The cache page escapes everything, so a crawled page can never run script in your site.
- **Safe output.** Snippets are built from text nodes, never inserted as HTML, so a crawled page cannot inject script.
- **Public sites only.** Private and local addresses are refused unless `ALLOW_LOCAL` is set.



## Project layout

```
doogle/
├── src/
│   ├── server.js              # Express: static files and the API
│   ├── crawler.js             # queue, robots, sitemaps, PageRank
│   ├── search.js              # web and image search, suggestions, related
│   ├── db.js                  # Neon connection pool
│   ├── setup.js, schema.sql   # creates the tables
│   └── input.css              # Tailwind entry
├── public/
│   ├── index.html, app.js     # search page
│   ├── shell.js               # sidebar, top bar, footer, add-site dialog
│   ├── store.js, ui.js        # browser storage and small UI helpers
│   ├── instant.js             # calculator and unit converter
│   ├── history.html/.js, notebooks.html/.js, settings.html/.js
│   ├── about.html, how-it-works.html, privacy.html, terms.html
│   └── doogle-mark.png, doogle-wordmark.png, favicon.png
├── data/seeds.txt             # starting websites, one per line
├── .env.example
└── package.json
```



## Testing

There is **no automated test suite** in the project. While building, the pieces were run for real:

| Area | What was checked |
| --- | --- |
| Setup | `schema.sql` run repeatedly on a local PostgreSQL 16 |
| Crawler, real sites | Crawled pages from github.com and npmjs.com, stored text and images, logged skips |
| Crawler, local site | robots handling, sitemap discovery (30 pages that no link points to were all found) |
| Ranking | PageRank written, results ordered sensibly on the crawled GitHub pages |
| Search | Web and image results, highlighted snippets, `Did you mean`, suggestions, related searches, lucky button, paging |
| Add your site | Valid address queued, private address refused |
| Operators | `intitle:`, `inurl:`, `site:`, `-site:`, `after:`, `before:`, operator-only queries, a bad date ignored, sort by newest |
| Stored copy | Page text shown, HTML in the text escaped, unknown address gives 404 |
| Advanced form | A filled form built the right query and returned the right page |
| Unit converter | Length, mass and temperature conversions |
| Duplicates and canonical | Two identical long pages stored once; a page with a canonical link merged into it |
| Re-crawl | 31 of 31 unchanged pages answered with 304 and were only marked fresh |
| Instant answers | Calculator result, top answer card, `/` shortcut, time filter, recent searches |
| Pages and sidebar | Threads and recent searches, notebook creation from a result, saved-state check mark, notebook page, history tabs, filter and delete, history switched off stops saving, display name changes the profile letter, collapsing the sidebar, the pages menu |
| Info pages and mobile | The four information pages load inside the shell, the add-site dialog works from the footer, and the sidebar opens as a drawer on a phone-sized screen |
| Browser | A real headless Chromium drove the interface with no script errors |

**Not tested:** the rate limit and the cache under real traffic, a live Neon project, voice search, most of the 154 starting sites (the build environment could reach only a few), crawls beyond a few hundred pages, and load on the server.



## Extending

- **Add starting sites:** add lines to `data/seeds.txt`, then `npm run crawl`.
- **Change ranking:** edit the score in `src/search.js` (`ts_rank_cd(...) * (1 + p.rank * 2)`).
- **Block a site:** add a pattern to `normalize` in `src/crawler.js`.
- **Add a language:** the search uses the `english` configuration; change it in `schema.sql` and `search.js`.
- **Rebrand:** colours are Tailwind classes in `public/index.html` and `public/app.js`; the logos are in `public/`.



## Troubleshooting

| Problem | Fix |
| --- | --- |
| `DATABASE_URL` error or connection refused | Check `.env`, and that the Neon string includes `sslmode` |
| `extension "pg_trgm" is not available` | Run `create extension pg_trgm;` in Neon's SQL editor, then `npm run setup` again |
| No results at all | Run `npm run crawl` first. The index starts empty |
| Crawl log shows `– … blocked by robots.txt` | That site asked bots to stay away. This is respected on purpose |
| `– … failed (ENOTFOUND)` or `fetch failed` | Network or DNS problem, or the site blocks your network |
| `– … HTTP 403` | The site blocks bots. Nothing to fix |
| Very few pages indexed | The site builds pages with JavaScript, or `MAX_PER_HOST` is low |
| The page has no styling | Run `npm run css`, or start with `npm start` |
| Add your site says "Only public websites" | `localhost` and IP addresses are refused |
| The crawl is slow | Politeness delays are intentional. Use `crawl:big` and give it time |
| `JavaScript heap out of memory` | Raise `NODE_OPTIONS=--max-old-space-size=4096` |



## Known limitations

- It is a small index, not the whole web.
- Re-crawling is manual: schedule `npm run recrawl` yourself (cron, Task Scheduler or your host's scheduler).
- `after:` and `before:` also use crawl dates.
- Operators cannot be combined with parentheses; `a or b` joins everything around it.
- The time filter uses when a page was last crawled, not when it was published.
- JavaScript-only sites are mostly invisible to the crawler.
- English text only.
- Results are not personalised and there are no news, video or map tabs.
- Threads, notebooks and history live in one browser and are not synced between devices or people.
- The privacy and terms pages are templates, not legal advice.
- No automated tests, and no load testing.



## Credits

Built on [Node.js](https://nodejs.org), [Express](https://expressjs.com), [Neon](https://neon.tech), [PostgreSQL](https://www.postgresql.org), [Tailwind CSS](https://tailwindcss.com), [Font Awesome](https://fontawesome.com), [Cheerio](https://cheerio.js.org) and [robots-parser](https://github.com/samclarke/robots-parser).
