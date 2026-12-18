import { $, el, link, icon, dropdown, menuItem } from './ui.js'
import { settings, threads, notebooks, history, wipe } from './store.js'

history.purge()

const content = $('content')
const aside = el('aside')
const backdrop = el('div', 'hidden')
let drawer = false
let showFilter = false
let filterText = ''
let adding = false

const openAddSite = () => document.dispatchEvent(new Event('doogle:add-site'))
const initial = () => (settings.get().name.trim()[0] || 'G').toUpperCase()

function iconButton(name, label, onClick, className = '') {
  const button = el('button', `grid size-9 place-items-center rounded-full hover:bg-neutral-200 ${className}`)
  button.type = 'button'
  button.title = label
  button.setAttribute('aria-label', label)
  button.append(icon(name, ''))
  button.onclick = onClick
  return button
}

function renderSidebar() {
  const wide = settings.get().sidebar || drawer
  aside.className = `${drawer ? 'fixed inset-y-0 left-0 z-30 flex shadow-2xl' : 'hidden md:sticky md:top-0 md:flex md:h-screen'} shrink-0 flex-col gap-1 overflow-y-auto bg-neutral-50 p-3 ${wide ? 'w-72' : 'w-16 items-center'}`
  backdrop.className = drawer ? 'fixed inset-0 z-20 bg-black/30 md:hidden' : 'hidden'

  const item = (name, label, onClick, href) => {
    const node = href ? link(href, '', '') : el('button', '')
    node.className = `flex items-center gap-3 rounded-full px-3 py-2 text-left text-sm hover:bg-neutral-200 ${wide ? 'w-full' : ''}`
    node.title = label
    node.setAttribute('aria-label', label)
    node.append(icon(name, 'w-5 text-center'), ...(wide ? [label] : []))
    if (onClick) node.onclick = onClick
    return node
  }

  const logo = el('img', 'block h-8 w-auto max-w-none shrink-0 object-contain')
  logo.src = wide ? '/doogle-wordmark.png' : '/doogle-mark.png'
  logo.alt = 'Doogle'
  const home = link('/', 'shrink-0', '')
  home.append(logo)

  const head = el('div', `mb-3 flex items-center ${wide ? 'justify-between' : 'flex-col gap-3'}`)
  head.append(home, iconButton(
    wide ? 'fa-table-columns' : 'fa-angles-right',
    wide ? 'Collapse sidebar' : 'Expand sidebar',
    () => { drawer ? (drawer = false, renderSidebar()) : settings.set({ sidebar: !settings.get().sidebar }) }
  ))

  const parts = [
    head,
    item('fa-pen-to-square', 'New thread', () => { threads.start(); location.href = '/' }),
    item('fa-magnifying-glass', 'Search threads', () => { showFilter = !showFilter; filterText = ''; renderSidebar() })
  ]

  if (wide) {
    const recentBox = el('div', 'flex flex-col')
    const recentItems = () => threads.all()
      .filter(t => t.queries.some(q => q.toLowerCase().includes(filterText.toLowerCase())))
      .slice(0, 12)
      .map(t => {
        const row = el('div', 'group flex items-center rounded-full hover:bg-neutral-200')
        const open = el('button', 'min-w-0 flex-1 truncate px-3 py-2 text-left text-sm', t.title)
        open.onclick = () => { threads.open(t.id); location.href = '/?q=' + encodeURIComponent(t.queries.at(-1)) }
        const remove = el('button', 'mr-2 hidden size-7 rounded-full hover:bg-neutral-300 group-hover:block')
        remove.setAttribute('aria-label', 'Delete thread')
        remove.append(icon('fa-xmark', ''))
        remove.onclick = () => threads.remove(t.id)
        row.append(open, remove)
        return row
      })

    const field = (placeholder, onInput, onKey) => {
      const input = el('input', 'mx-1 rounded-full border border-neutral-300 bg-white px-4 py-2 text-sm outline-none focus:border-blue-500')
      input.placeholder = placeholder
      if (onInput) input.oninput = () => onInput(input.value)
      if (onKey) input.onkeydown = e => onKey(e, input.value)
      setTimeout(() => input.focus())
      return input
    }

    if (showFilter) parts.push(field('Search threads', value => { filterText = value; recentBox.replaceChildren(...recentItems()) }))

    parts.push(link('/notebooks.html', 'mt-4 px-3 py-1 text-xs text-neutral-500 hover:underline', 'Notebooks'))
    parts.push(adding
      ? field('Notebook name', null, (e, value) => {
          if (e.key === 'Enter') { const book = notebooks.create(value); adding = false; location.href = '/notebooks.html?id=' + book.id }
          if (e.key === 'Escape') { adding = false; renderSidebar() }
        })
      : item('fa-plus', 'Add notebook', () => { adding = true; renderSidebar() }))
    notebooks.all().forEach(book => parts.push(item('fa-book', book.name, null, '/notebooks.html?id=' + book.id)))

    recentBox.replaceChildren(...recentItems())
    parts.push(el('div', 'mt-4 px-3 py-1 text-xs text-neutral-500', 'Recent'), recentBox)
  }

  const gear = item('fa-gear', 'Settings')
  const panel = el('div', 'fixed bottom-16 left-3 z-40 w-60 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl')
  panel.append(
    menuItem('fa-clock-rotate-left', 'Search history', null, '/history.html'),
    menuItem('fa-sliders', 'Preferences', null, '/settings.html'),
    menuItem('fa-plus', 'Add your site', openAddSite)
  )
  dropdown(gear, panel)
  const bottom = el('div', 'mt-auto pt-3')
  bottom.append(gear, panel)

  aside.replaceChildren(...parts, bottom)
}

backdrop.onclick = () => { drawer = false; renderSidebar() }

const avatar = el('button', 'grid size-9 place-items-center rounded-full bg-blue-600 font-medium text-white', initial())
avatar.setAttribute('aria-label', 'Your profile')

function topbar() {
  const bar = el('header', 'flex items-center justify-between gap-2 px-5 py-3 text-sm')
  const left = el('div', 'flex items-center gap-1')
  const burger = iconButton('fa-bars', 'Open sidebar', () => { drawer = true; renderSidebar() }, 'md:hidden')
  const add = el('button', 'rounded-full px-3 py-2 hover:bg-neutral-100', 'Add your site')
  add.onclick = openAddSite
  left.append(burger, link('/about.html', 'rounded-full px-3 py-2 hover:bg-neutral-100', 'About'), add)

  const apps = iconButton('fa-grip', 'Doogle pages', () => {}, 'size-10 hover:bg-neutral-100')
  const appsPanel = el('div', 'absolute right-0 top-full z-30 mt-2 grid w-72 grid-cols-3 gap-1 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl')
  ;[['fa-magnifying-glass', 'Search', '/'], ['fa-image', 'Images', '/?type=images'], ['fa-book', 'Notebooks', '/notebooks.html'],
    ['fa-clock-rotate-left', 'History', '/history.html'], ['fa-sliders', 'Preferences', '/settings.html'], ['fa-circle-info', 'How it works', '/how-it-works.html']
  ].forEach(([name, label, href]) => {
    const tile = link(href, 'flex flex-col items-center gap-2 rounded-xl p-3 text-xs hover:bg-neutral-100', '')
    const badge = el('span', 'grid size-10 place-items-center rounded-full bg-blue-50 text-blue-600')
    badge.append(icon(name, ''))
    tile.append(badge, label)
    appsPanel.append(tile)
  })
  const appsWrap = el('div', 'relative')
  appsWrap.append(apps, appsPanel)
  dropdown(apps, appsPanel)

  const profilePanel = el('div', 'absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl')
  profilePanel.append(
    el('div', 'px-3 py-2 text-sm text-neutral-500', 'Saved only in this browser'),
    menuItem('fa-clock-rotate-left', 'Search history', null, '/history.html'),
    menuItem('fa-sliders', 'Preferences', null, '/settings.html'),
    menuItem('fa-trash', 'Clear all saved data', () => { if (confirm('Delete your history, threads, notebooks and settings from this browser?')) wipe() })
  )
  const profileWrap = el('div', 'relative')
  profileWrap.append(avatar, profilePanel)
  dropdown(avatar, profilePanel)

  const right = el('div', 'flex items-center gap-1')
  right.append(link('/?type=images', 'rounded-full px-3 py-2 hover:bg-neutral-100', 'Images'), appsWrap, profileWrap)
  bar.append(left, right)
  return bar
}

function footer() {
  const info = el('div', 'px-8 py-3 text-neutral-500')
  info.id = 'indexInfo'
  const add = el('button', 'hover:underline', 'Add your site')
  add.onclick = openAddSite
  const group = (...nodes) => {
    const box = el('div', 'flex flex-wrap gap-x-6 gap-y-2')
    box.append(...nodes)
    return box
  }
  const row = el('div', 'flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-neutral-200 px-8 py-3')
  row.append(
    group(link('/about.html', 'hover:underline', 'About'), add, link('/how-it-works.html', 'hover:underline', 'How Search works')),
    group(link('/privacy.html', 'hover:underline', 'Privacy'), link('/terms.html', 'hover:underline', 'Terms'), link('/settings.html', 'hover:underline', 'Settings'))
  )
  const foot = el('footer', 'mt-auto border-t border-neutral-200 bg-neutral-50 text-sm text-neutral-600')
  foot.append(info, row)

  fetch('/api/stats').then(r => r.json()).then(s => {
    const text = `${s.pages.toLocaleString()} pages from ${s.sites.toLocaleString()} sites are searchable`
    info.replaceChildren(icon('fa-database'), text)
    const promo = $('promo')
    if (promo) {
      promo.textContent = `${text}. Add yours →`
      promo.onclick = openAddSite
    }
  }).catch(() => {})
  return foot
}

function addSiteDialog() {
  const dialog = el('dialog', 'm-auto w-full max-w-md rounded-2xl p-6 shadow-2xl backdrop:bg-black/40')
  const form = el('form', 'flex flex-col gap-3')
  const field = el('input', 'rounded-full border border-neutral-300 bg-transparent px-4 py-2 outline-none focus:border-blue-500')
  field.type = 'url'
  field.required = true
  field.placeholder = 'https://example.com'
  const message = el('p', 'min-h-5 text-sm text-neutral-500')
  const close = el('button', 'rounded-full px-4 py-2 hover:bg-neutral-100', 'Close')
  close.type = 'button'
  close.onclick = () => dialog.close()
  const actions = el('div', 'flex justify-end gap-2')
  actions.append(close, el('button', 'rounded-full bg-blue-600 px-5 py-2 text-white hover:bg-blue-700', 'Submit'))
  form.append(el('h2', 'text-lg font-semibold', 'Add your site'), field, message, actions)

  form.onsubmit = async e => {
    e.preventDefault()
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url: field.value })
    }).then(r => r.json()).catch(() => ({ message: 'Something went wrong. Try again.' }))
    message.textContent = res.message
    if (res.ok) field.value = ''
  }

  dialog.append(form)
  document.addEventListener('doogle:add-site', () => { message.textContent = ''; dialog.showModal() })
  return dialog
}

renderSidebar()
addEventListener('doogle:data', () => {
  renderSidebar()
  avatar.textContent = initial()
})

const column = el('div', 'flex min-w-0 flex-1 flex-col')
column.append(topbar(), content, footer())
const layout = el('div', 'flex min-h-screen')
layout.append(aside, column)
document.body.replaceChildren(layout, backdrop, addSiteDialog())
