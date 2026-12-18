const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback } catch { return fallback }
}
const write = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
  dispatchEvent(new Event('doogle:data'))
}
const uid = () => Math.random().toString(36).slice(2, 10)
const session = {
  get: () => { try { return sessionStorage.getItem('thread') } catch { return null } },
  set: id => { try { sessionStorage.setItem('thread', id) } catch {} },
  clear: () => { try { sessionStorage.removeItem('thread') } catch {} }
}

const getSettings = () => ({ historyOn: true, autoDelete: 18, newTab: false, name: 'Guest', sidebar: true, ...read('settings', {}) })
export const settings = {
  get: getSettings,
  set: patch => write('settings', { ...getSettings(), ...patch })
}

const entries = () => read('history', [])
export const history = {
  all: entries,
  add(q, type = 'web') {
    if (!getSettings().historyOn) return
    write('history', [{ id: uid(), q, type, t: Date.now() }, ...entries()].slice(0, 2000))
  },
  remove: id => write('history', entries().filter(h => h.id !== id)),
  clearSince: since => write('history', entries().filter(h => h.t < since)),
  purge() {
    const months = getSettings().autoDelete
    const cutoff = Date.now() - months * 30 * 86_400_000
    if (months && entries().some(h => h.t < cutoff)) write('history', entries().filter(h => h.t >= cutoff))
  },
  queries: (limit = 8) => [...new Set(entries().map(h => h.q))].slice(0, limit)
}

const threadList = () => read('threads', [])
export const threads = {
  all: threadList,
  start: session.clear,
  open: session.set,
  add(q) {
    if (!getSettings().historyOn) return
    const found = threadList().find(t => t.id === session.get())
    const thread = found
      ? { ...found, queries: [...found.queries.filter(x => x !== q), q], t: Date.now() }
      : { id: uid(), title: q, queries: [q], t: Date.now() }
    session.set(thread.id)
    write('threads', [thread, ...threadList().filter(t => t.id !== thread.id)].slice(0, 50))
  },
  remove: id => write('threads', threadList().filter(t => t.id !== id))
}

const books = () => read('notebooks', [])
const change = (id, fn) => write('notebooks', books().map(n => (n.id === id ? fn(n) : n)))
export const notebooks = {
  all: books,
  get: id => books().find(n => n.id === id),
  create(name) {
    const notebook = { id: uid(), name: name.trim().slice(0, 60) || 'Untitled notebook', items: [] }
    write('notebooks', [...books(), notebook])
    return notebook
  },
  rename: (id, name) => change(id, n => ({ ...n, name: name.trim().slice(0, 60) || n.name })),
  remove: id => write('notebooks', books().filter(n => n.id !== id)),
  has: (id, url) => Boolean(books().find(n => n.id === id)?.items.some(i => i.url === url)),
  toggle: (id, item) => change(id, n => ({
    ...n,
    items: n.items.some(i => i.url === item.url) ? n.items.filter(i => i.url !== item.url) : [item, ...n.items]
  })),
  removeItem: (id, url) => change(id, n => ({ ...n, items: n.items.filter(i => i.url !== url) }))
}

export function wipe() {
  try { localStorage.clear(); sessionStorage.clear() } catch {}
  dispatchEvent(new Event('doogle:data'))
}
