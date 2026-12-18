import { $, el, link, icon, dropdown, menuItem } from './ui.js'
import { settings, history as past, threads, notebooks } from './store.js'
import { calc, convert } from './instant.js'

const input = $('input')
const box = $('suggestions')
let active = -1
let timer
let latest = 0
let since = ''
let sort = ''
let mode = 'web'

function go(q, type = 'web', page = 1) {
  q = q.trim()
  if (!q) return
  const now = new URLSearchParams(location.search)
  const repeat = now.get('q') === q && (now.get('type') || 'web') === type
  if (page === 1 && !repeat) {
    past.add(q, type)
    threads.add(q)
  }
  const params = { q, type, page }
  if (since) params.since = since
  if (sort) params.sort = sort
  history.pushState(null, '', '?' + new URLSearchParams(params))
  render()
}

function setLayout(searching) {
  $('main').classList.toggle('hidden', !searching)
  for (const id of ['buttons', 'promo']) $(id).classList.toggle('hidden', searching)
  $('header').className = searching
    ? 'mx-auto flex w-full max-w-3xl flex-col items-start gap-4 px-4 py-6 sm:flex-row sm:items-center'
    : 'flex flex-col items-center gap-7 px-4 pt-[16vh]'
  $('logo').firstElementChild.className = `block max-w-none shrink-0 object-contain w-auto ${searching ? 'h-9' : 'h-24'}`
}

async function getJson(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(res.status === 429 ? 'Too many searches. Slow down a little.' : 'Search failed. Please try again.')
  return res.json()
}

function highlight(snippet) {
  const p = el('p', 'mt-1 text-sm leading-6 text-neutral-600')
  snippet.split(/\[\[|\]\]/).forEach((part, i) => {
    p.append(i % 2 ? el('strong', 'text-neutral-900', part) : part)
  })
  return p
}

function source(url) {
  const row = el('div', 'mb-1 flex items-center gap-3 text-xs text-neutral-500')
  const badge = el('span', 'grid size-7 shrink-0 place-items-center rounded-full bg-neutral-100')
  const globe = el('i', 'fa-solid fa-globe')
  const favicon = el('img', 'size-4')
  favicon.src = new URL('/favicon.ico', url).href
  favicon.alt = ''
  favicon.referrerPolicy = 'no-referrer'
  favicon.onerror = () => favicon.replaceWith(globe)
  badge.append(favicon)
  const names = el('div', 'min-w-0')
  names.append(el('div', 'text-sm text-neutral-800', new URL(url).host), el('div', 'truncate', url))
  row.append(badge, names)
  return row
}

const titleLink = (r, size = 'text-xl') =>
  link(r.url, `${size} text-blue-700 hover:underline visited:text-purple-700`, r.title)

function saveMenu(r) {
  const wrap = el('span', 'relative')
  const trigger = el('button', 'hover:text-blue-700 hover:underline')
  trigger.append(icon('fa-bookmark', 'mr-1'), 'Save')
  const panel = el('div', 'absolute left-0 top-full z-20 mt-1 w-56 rounded-2xl border border-neutral-200 bg-white p-2 text-neutral-800 shadow-xl')
  const item = () => ({ url: r.url, title: r.title, savedAt: Date.now() })

  const fill = () => panel.replaceChildren(
    ...notebooks.all().map(book =>
      menuItem(notebooks.has(book.id, r.url) ? 'fa-check' : 'fa-book', book.name, () => { notebooks.toggle(book.id, item()); fill() })),
    menuItem('fa-plus', 'New notebook', () => {
      const name = prompt('Notebook name')
      if (name === null) return
      notebooks.toggle(notebooks.create(name).id, item())
      fill()
    })
  )
  fill()
  trigger.addEventListener('click', fill)
  wrap.append(trigger, panel)
  dropdown(trigger, panel)
  return wrap
}

function webResult(r, q) {
  const host = new URL(r.url).host
  const item = el('article', 'mb-7')
  const meta = el('div', 'mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500')

  const more = el('button', 'hover:text-blue-700 hover:underline', `More from ${host}`)
  more.onclick = () => go(`site:${host} ${q.replace(/(?<!\S)-?site:\S+/gi, '').trim()}`)

  const cached = link(`/cache?url=${encodeURIComponent(r.url)}`, 'hover:text-blue-700 hover:underline', 'Stored copy')
  const date = new Date(r.crawled_at).toLocaleDateString(undefined, { dateStyle: 'medium' })
  meta.append(el('span', '', `Crawled ${date}`), saveMenu(r), cached, more)

  const title = titleLink(r)
  if (settings.get().newTab) {
    title.target = '_blank'
    title.rel = 'noopener'
  }
  item.append(source(r.url), title, highlight(r.snippet), meta)
  return item
}

function imageResult(r) {
  const card = link(r.url, 'block', '')
  const img = el('img', 'h-36 w-full rounded-lg bg-neutral-100 object-cover')
  img.src = r.src
  img.alt = r.alt
  img.loading = 'lazy'
  img.referrerPolicy = 'no-referrer'
  img.onerror = () => card.remove()
  card.append(img, el('span', 'mt-1 block truncate text-xs', r.alt))
  return card
}

function answerCard(label, ...children) {
  const card = el('section', 'mb-7 rounded-2xl border border-neutral-200 p-5')
  card.append(el('div', 'mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500', label), ...children)
  return card
}

function menu(label, options, current, onChange) {
  const select = el('select', 'bg-transparent pb-2 text-neutral-500 outline-none')
  select.setAttribute('aria-label', label)
  options.forEach(([value, text]) => select.append(new Option(text, value, false, value === current)))
  select.onchange = () => onChange(select.value)
  return select
}

function buildTabs(q, type) {
  const tabs = ['web', 'images'].map(name => {
    const tab = el('button', `border-b-2 pb-2 ${name === type ? 'border-blue-500 font-semibold' : 'border-transparent'}`,
      name === 'web' ? 'All' : 'Images')
    tab.prepend(icon(name === 'web' ? 'fa-magnifying-glass' : 'fa-image'))
    tab.onclick = () => go(q, name)
    return tab
  })
  $('tabs').replaceChildren(...tabs)
  if (type !== 'web') return

  const tools = el('div', 'ml-auto flex gap-4')
  tools.append(
    menu('Sort by', [['', 'Best match'], ['date', 'Newest']], sort, value => { sort = value; go(q, type) }),
    menu('Updated', [['', 'Any time'], ['day', 'Past 24 hours'], ['week', 'Past week'], ['month', 'Past month']], since, value => { since = value; go(q, type) })
  )
  $('tabs').append(tools)
}

async function render() {
  const params = new URLSearchParams(location.search)
  const q = params.get('q') || ''
  const type = params.get('type') === 'images' ? 'images' : 'web'
  const page = Number(params.get('page')) || 1
  since = params.get('since') || ''
  sort = params.get('sort') || ''
  const request = ++latest

  input.value = q
  mode = type
  input.placeholder = type === 'images' ? 'Search images' : 'Search Doogle'
  hideSuggestions()
  setLayout(Boolean(q))
  document.title = q ? `${q} - Doogle` : 'Doogle'
  if (!q) return input.focus()

  buildTabs(q, type)
  $('stats').textContent = 'Searching…'
  for (const id of ['results', 'answer', 'pager', 'related']) $(id).replaceChildren()

  const sum = type === 'web' ? calc(q) : null
  const conversion = type === 'web' && sum === null ? convert(q) : null
  if (sum !== null) {
    $('answer').append(answerCard('Calculator', el('div', 'text-sm text-neutral-500', `${q} =`), el('div', 'text-5xl font-light', sum.toLocaleString('en-US', { maximumFractionDigits: 10 }))))
  }
  if (conversion) {
    $('answer').append(answerCard('Unit converter', el('div', 'text-sm text-neutral-500', conversion.label), el('div', 'text-5xl font-light', conversion.value)))
  }
  const instant = sum !== null || conversion !== null

  try {
    const data = await getJson('/api/search?' + new URLSearchParams({ q, type, page, ...(since && { since }), ...(sort && { sort }) }))
    if (request !== latest) return

    $('stats').textContent = data.total
      ? `About ${data.total} results (${data.seconds} seconds)`
      : instant ? '' : `No results for “${q}”. Try different words, or check your operators.`
    $('results').className = type === 'images' ? 'grid grid-cols-2 gap-3 sm:grid-cols-4' : ''
    $('results').replaceChildren(...data.results.map(r => type === 'images' ? imageResult(r) : webResult(r, q)))

    if (data.featured && page === 1) {
      $('answer').append(answerCard('Top answer', highlight(data.featured.snippet), titleLink(data.featured, 'mt-2 block text-lg'), source(data.featured.url)))
    }

    if (data.suggestion) {
      const fix = el('button', 'text-lg text-blue-600 underline', `Did you mean: ${data.suggestion}`)
      fix.onclick = () => go(data.suggestion, type)
      $('results').append(fix)
    }

    if (data.related?.length) {
      const wrap = el('div', 'flex flex-wrap gap-2')
      wrap.append(...data.related.map(text => {
        const chip = el('button', 'rounded-full bg-neutral-100 px-4 py-2 text-sm hover:bg-neutral-200', text)
        chip.prepend(icon('fa-magnifying-glass'))
        chip.onclick = () => go(text)
        return chip
      }))
      $('related').append(el('h2', 'mb-3 text-lg font-semibold', 'Related searches'), wrap)
    }

    const pages = Math.min(Math.ceil(data.total / data.perPage), 100)
    const first = Math.max(1, page - 3)
    for (let n = first; n <= Math.min(pages, first + 6) && pages > 1; n++) {
      const button = el('button', `size-9 rounded-full ${n === page ? 'bg-blue-600 text-white' : 'hover:bg-neutral-100'}`, n)
      button.onclick = () => { go(q, type, n); scrollTo(0, 0) }
      $('pager').append(button)
    }
  } catch (err) {
    if (request === latest) $('stats').textContent = err.message
  }
}

function showList(list, iconName) {
  active = -1
  box.replaceChildren(...list.map(text => {
    const li = el('li', 'cursor-pointer px-6 py-2 hover:bg-neutral-100', text)
    li.prepend(icon(iconName))
    li.onmousedown = () => go(text)
    return li
  }))
  box.classList.toggle('hidden', !list.length)
}

function hideSuggestions() {
  clearTimeout(timer)
  box.classList.add('hidden')
  box.replaceChildren()
  active = -1
}

input.addEventListener('focus', () => {
  if (!input.value) showList(past.queries(), 'fa-clock-rotate-left')
})

input.addEventListener('input', () => {
  clearTimeout(timer)
  if (!input.value) return showList(past.queries(), 'fa-clock-rotate-left')

  timer = setTimeout(async () => {
    const value = input.value
    const list = await getJson('/api/suggest?' + new URLSearchParams({ q: value })).catch(() => [])
    if (value === input.value && document.activeElement === input) showList(list, 'fa-magnifying-glass')
  }, 180)
})

input.addEventListener('keydown', e => {
  const items = [...box.children]
  if (e.key === 'Escape') return hideSuggestions()
  if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !items.length) return

  e.preventDefault()
  const step = e.key === 'ArrowDown' ? 1 : -1
  active = active < 0 && step < 0 ? items.length - 1 : (active + step + items.length) % items.length
  items.forEach((li, i) => li.classList.toggle('bg-neutral-100', i === active))
  input.value = items[active].textContent
})

input.addEventListener('blur', hideSuggestions)

$('form').addEventListener('submit', e => {
  e.preventDefault()
  go(input.value, mode)
})

$('clear').onclick = () => {
  input.value = ''
  input.focus()
  showList(past.queries(), 'fa-clock-rotate-left')
}

$('lucky').addEventListener('click', async () => {
  const q = input.value.trim()
  if (!q) return input.focus()
  const data = await getJson('/api/search?' + new URLSearchParams({ q })).catch(() => null)
  data?.results.length ? location.assign(data.results[0].url) : go(q)
})

const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
if (Recognition) {
  $('mic').classList.remove('hidden')
  $('mic').onclick = () => {
    const voice = new Recognition()
    voice.onresult = e => go(e.results[0][0].transcript)
    voice.start()
  }
}

const FIELDS = [
  ['advAll', 'All these words', 'react hooks'],
  ['advPhrase', 'This exact phrase', 'getting started'],
  ['advAny', 'Any of these words', 'node deno bun'],
  ['advNone', 'None of these words', 'jquery angular'],
  ['advSite', 'Only from this site', 'nodejs.org'],
  ['advNotSite', 'Not from this site', 'example.com'],
  ['advTitle', 'Words in the title', 'guide'],
  ['advUrl', 'Words in the address', 'docs'],
  ['advAfter', 'Crawled after', ''],
  ['advBefore', 'Crawled before', '']
]

FIELDS.forEach(([id, label, hint]) => {
  const wrap = el('label', 'flex flex-col gap-1 text-sm')
  const field = el('input', 'rounded-full border border-neutral-300 bg-transparent px-4 py-2 outline-none focus:border-blue-500')
  field.id = id
  field.type = id.endsWith('After') || id.endsWith('Before') ? 'date' : 'text'
  field.placeholder = hint
  wrap.append(el('span', 'px-2 text-neutral-500', label), field)
  $('advFields').append(wrap)
})

const words = id => $(id).value.split(/[\s,]+/).filter(Boolean)

function advancedQuery() {
  const v = id => $(id).value.trim()
  return [
    v('advAll'),
    v('advPhrase') && `"${v('advPhrase').replace(/"/g, '')}"`,
    words('advAny').join(' or '),
    ...words('advNone').map(w => `-${w}`),
    v('advSite') && `site:${v('advSite')}`,
    v('advNotSite') && `-site:${v('advNotSite')}`,
    ...words('advTitle').map(w => `intitle:${w}`),
    ...words('advUrl').map(w => `inurl:${w}`),
    v('advAfter') && `after:${v('advAfter')}`,
    v('advBefore') && `before:${v('advBefore')}`
  ].filter(Boolean).join(' ')
}

$('advancedOpen').onclick = () => $('advancedBox').showModal()
$('advancedClose').onclick = () => $('advancedBox').close()
$('advancedForm').addEventListener('submit', e => {
  e.preventDefault()
  const q = advancedQuery()
  if (!q) return
  $('advancedBox').close()
  go(q)
})

addEventListener('keydown', e => {
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
    e.preventDefault()
    input.focus()
  }
})

async function surprise() {
  const page = await getJson('/api/random').catch(() => null)
  if (page?.url) location.assign(page.url)
}
$('surprise').onclick = surprise

const plusPanel = el('div', 'absolute left-0 top-full z-20 mt-2 w-60 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl')
const act = fn => () => { plusPanel.classList.add('hidden'); fn() }
plusPanel.append(
  menuItem('fa-sliders', 'Advanced search', act(() => $('advancedBox').showModal())),
  menuItem('fa-image', 'Search images', act(() => { mode = 'images'; input.placeholder = 'Search images'; input.focus() })),
  menuItem('fa-dice', 'Surprise me', act(surprise))
)
$('plusWrap').append(plusPanel)
dropdown($('plus'), plusPanel)

addEventListener('popstate', render)
render()
