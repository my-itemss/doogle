import { $, el, toggle } from './ui.js'
import { settings, history as past, wipe } from './store.js'

const s = settings.get()

function row(title, hint, control) {
  const wrap = el('div', 'flex items-center justify-between gap-6 py-5')
  const text = el('div')
  text.append(el('div', 'font-medium', title), el('div', 'text-sm text-neutral-500', hint))
  wrap.append(text, control)
  return wrap
}

const name = el('input', 'w-44 rounded-full border border-neutral-300 px-4 py-2 outline-none focus:border-blue-500')
name.value = s.name
name.maxLength = 30
name.onchange = () => settings.set({ name: name.value.trim() || 'Guest' })

const months = el('select', 'rounded-full border border-neutral-300 bg-white px-4 py-2 outline-none')
;[[3, '3 months'], [18, '18 months'], [36, '36 months'], [0, 'Never']].forEach(([value, label]) => {
  months.append(new Option(label, value, false, value === s.autoDelete))
})
months.onchange = () => {
  settings.set({ autoDelete: Number(months.value) })
  past.purge()
}

const wipeButton = el('button', 'rounded-full border border-red-300 px-5 py-2 text-sm text-red-700 hover:bg-red-50', 'Delete everything')
wipeButton.onclick = () => {
  if (!confirm('Delete your history, threads, notebooks and settings from this browser?')) return
  wipe()
  location.reload()
}

$('prefs').append(
  row('Display name', 'Shown as the letter on your profile button.', name),
  row('Save search history', 'Searches and threads are kept in this browser only.', toggle(s.historyOn, value => settings.set({ historyOn: value }))),
  row('Delete history automatically', 'Older searches are removed when you open Doogle.', months),
  row('Open results in a new tab', 'Applies to result titles and notebook links.', toggle(s.newTab, value => settings.set({ newTab: value }))),
  row('Saved data', 'History, threads, notebooks and these preferences.', wipeButton)
)
