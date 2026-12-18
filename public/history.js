import { $, el, link, icon, dropdown, menuItem, toggle } from './ui.js'
import { settings, history as past } from './store.js'

const DAY = 86_400_000
let tab = 'all'
let text = ''

function dayLabel(t) {
  const start = new Date().setHours(0, 0, 0, 0)
  if (t >= start) return 'Today'
  if (t >= start - DAY) return 'Yesterday'
  return new Date(t).toLocaleDateString(undefined, { dateStyle: 'full' })
}

function renderStatus() {
  const s = settings.get()
  const detail = s.historyOn
    ? `Saved only in this browser · ${s.autoDelete ? `Auto-deletes after ${s.autoDelete} months` : 'Never auto-deletes'}`
    : 'New searches are not being saved'
  const info = el('div')
  info.append(el('div', 'text-lg font-medium', `History is ${s.historyOn ? 'on' : 'off'}`), el('div', 'text-sm text-neutral-600', detail))
  $('status').replaceChildren(info, toggle(s.historyOn, value => settings.set({ historyOn: value })))
}

function renderTabs() {
  $('tabs').replaceChildren(...[['all', 'All'], ['web', 'Search'], ['images', 'Images']].map(([id, label]) => {
    const button = el('button', `border-b-2 px-1 pb-3 ${tab === id ? 'border-blue-500 font-semibold' : 'border-transparent text-neutral-600'}`, label)
    button.onclick = () => { tab = id; renderTabs(); renderList() }
    return button
  }))
}

function renderList() {
  const items = past.all().filter(h => (tab === 'all' || h.type === tab) && h.q.toLowerCase().includes(text.toLowerCase()))
  if (!items.length) return $('list').replaceChildren(el('p', 'py-12 text-center text-neutral-500', 'No searches to show.'))

  const nodes = []
  let last = ''
  for (const h of items) {
    const label = dayLabel(h.t)
    if (label !== last) {
      nodes.push(el('h2', 'mt-6 rounded-2xl bg-neutral-50 px-5 py-4 text-lg font-medium', label))
      last = label
    }
    const row = el('div', 'flex items-center gap-4 px-5 py-3')
    const remove = el('button', 'size-9 rounded-full text-neutral-500 hover:bg-neutral-100')
    remove.setAttribute('aria-label', 'Delete this entry')
    remove.append(icon('fa-trash', ''))
    remove.onclick = () => past.remove(h.id)
    row.append(
      icon(h.type === 'images' ? 'fa-image' : 'fa-magnifying-glass', 'text-neutral-400'),
      link(`/?q=${encodeURIComponent(h.q)}&type=${h.type}`, 'min-w-0 flex-1 truncate text-blue-700 hover:underline', h.q),
      el('span', 'text-xs text-neutral-500', new Date(h.t).toLocaleTimeString(undefined, { timeStyle: 'short' })),
      remove
    )
    nodes.push(row)
  }
  $('list').replaceChildren(...nodes)
}

const trigger = el('button', 'rounded-full border border-neutral-300 px-5 py-2 text-sm text-blue-700 hover:bg-blue-50')
trigger.append('Delete', icon('fa-caret-down', 'ml-2'))
const panel = el('div', 'absolute right-0 top-full z-20 mt-2 w-52 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xl')
panel.append(
  menuItem('fa-clock', 'Last hour', () => past.clearSince(Date.now() - 3_600_000)),
  menuItem('fa-calendar-day', 'Today', () => past.clearSince(new Date().setHours(0, 0, 0, 0))),
  menuItem('fa-trash', 'All time', () => confirm('Delete all saved searches?') && past.clearSince(0))
)
$('deleteWrap').append(trigger, panel)
dropdown(trigger, panel)

$('filter').oninput = e => { text = e.target.value; renderList() }
addEventListener('doogle:data', () => { renderStatus(); renderList() })
renderStatus()
renderTabs()
renderList()
