export const $ = id => document.getElementById(id)

export function el(tag, className = '', text = '') {
  const node = document.createElement(tag)
  node.className = className
  node.textContent = text
  return node
}

export function link(href, className, text) {
  const a = el('a', className, text)
  a.href = href
  return a
}

export const icon = (name, extra = 'mr-2') => el('i', `fa-solid ${name} ${extra}`)

const closeAll = () => document.querySelectorAll('[data-dropdown]').forEach(p => p.classList.add('hidden'))
document.addEventListener('click', e => {
  document.querySelectorAll('[data-dropdown]').forEach(p => {
    if (!e.composedPath().includes(p)) p.classList.add('hidden')
  })
})
document.addEventListener('keydown', e => e.key === 'Escape' && closeAll())

export function dropdown(trigger, panel) {
  panel.dataset.dropdown = ''
  panel.classList.add('hidden')
  trigger.addEventListener('click', e => {
    const wasHidden = panel.classList.contains('hidden')
    closeAll()
    panel.classList.toggle('hidden', !wasHidden)
    e.stopPropagation()
  })
}

export function menuItem(name, label, onClick, href) {
  const node = href ? link(href, '', '') : el('button', '')
  if (!href) node.type = 'button'
  node.className = 'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm hover:bg-neutral-100'
  node.append(icon(name, 'w-4 text-center'), label)
  if (onClick) node.onclick = onClick
  return node
}

export function toggle(checked, onChange) {
  const button = el('button')
  const knob = el('span')
  button.type = 'button'
  button.setAttribute('role', 'switch')
  const paint = () => {
    button.setAttribute('aria-checked', String(checked))
    button.className = `relative h-6 w-11 shrink-0 rounded-full transition-colors ${checked ? 'bg-blue-600' : 'bg-neutral-300'}`
    knob.className = `absolute top-0.5 size-5 rounded-full bg-white shadow transition-all ${checked ? 'left-5' : 'left-0.5'}`
  }
  button.append(knob)
  button.onclick = () => {
    checked = !checked
    paint()
    onChange(checked)
  }
  paint()
  return button
}
