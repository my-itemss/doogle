import { $, el, link, icon } from './ui.js'
import { settings, notebooks } from './store.js'

const id = new URLSearchParams(location.search).get('id')
const root = $('book')

function button(label, className, onClick) {
  const b = el('button', className, label)
  b.onclick = onClick
  return b
}

function renderList() {
  const books = notebooks.all()
  const head = el('div', 'mb-8 flex items-center justify-between')
  head.append(el('h1', 'text-4xl', 'Notebooks'), button('New notebook', 'rounded-full bg-blue-600 px-5 py-2 text-sm text-white hover:bg-blue-700', () => {
    const name = prompt('Notebook name')
    if (name !== null) location.href = '/notebooks.html?id=' + notebooks.create(name).id
  }))

  const grid = el('div', 'grid gap-4 sm:grid-cols-2')
  books.forEach(book => {
    const card = link(`/notebooks.html?id=${book.id}`, 'rounded-2xl border border-neutral-200 p-5 hover:bg-neutral-50', '')
    const count = book.items.length
    card.append(icon('fa-book', 'mr-2 text-blue-600'), el('span', 'font-medium', book.name),
      el('div', 'mt-1 text-sm text-neutral-500', `${count} saved ${count === 1 ? 'page' : 'pages'}`))
    grid.append(card)
  })
  root.replaceChildren(head, books.length ? grid : el('p', 'text-neutral-500', 'No notebooks yet. Create one, then use Save under any search result.'))
}

function renderBook(book) {
  const head = el('div', 'mb-8 flex items-center justify-between gap-3')
  const actions = el('div', 'flex gap-2')
  actions.append(
    button('Rename', 'rounded-full px-4 py-2 text-sm hover:bg-neutral-100', () => {
      const name = prompt('Notebook name', book.name)
      if (name !== null) notebooks.rename(id, name)
    }),
    button('Delete', 'rounded-full px-4 py-2 text-sm text-red-700 hover:bg-red-50', () => {
      if (!confirm(`Delete “${book.name}”?`)) return
      notebooks.remove(id)
      location.href = '/notebooks.html'
    })
  )
  head.append(el('h1', 'min-w-0 truncate text-3xl', book.name), actions)

  const list = el('div', 'divide-y divide-neutral-200')
  book.items.forEach(page => {
    const row = el('div', 'flex items-start gap-4 py-4')
    const text = el('div', 'min-w-0 flex-1')
    const title = link(page.url, 'text-lg text-blue-700 hover:underline', page.title)
    if (settings.get().newTab) { title.target = '_blank'; title.rel = 'noopener' }
    text.append(title, el('div', 'truncate text-xs text-neutral-500', page.url))
    const remove = el('button', 'size-9 shrink-0 rounded-full text-neutral-500 hover:bg-neutral-100')
    remove.setAttribute('aria-label', 'Remove from notebook')
    remove.append(icon('fa-xmark', ''))
    remove.onclick = () => notebooks.removeItem(id, page.url)
    row.append(text, remove)
    list.append(row)
  })
  root.replaceChildren(head, book.items.length ? list : el('p', 'text-neutral-500', 'Nothing saved yet. Use Save under any search result.'))
}

function render() {
  if (!id) return renderList()
  const book = notebooks.get(id)
  if (book) return renderBook(book)
  root.replaceChildren(el('p', 'mb-4 text-neutral-500', 'That notebook no longer exists.'), link('/notebooks.html', 'text-blue-700 hover:underline', 'Back to notebooks'))
}

addEventListener('doogle:data', render)
render()
