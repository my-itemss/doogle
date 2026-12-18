export function calc(expr) {
  const tokens = expr.replace(/,/g, '').match(/\d+\.?\d*|\.\d+|[()+\-*/%^]/g)
  if (!tokens || tokens.length < 3 || tokens.join('') !== expr.replace(/[\s,]/g, '')) return null
  let i = 0
  const peek = () => tokens[i]
  const next = () => tokens[i++]

  const primary = () => {
    const t = next()
    if (t === '(') {
      const v = sum()
      if (next() !== ')') throw new Error('unbalanced')
      return v
    }
    if (t === '-') return -power()
    if (t === '+') return power()
    const n = parseFloat(t)
    if (Number.isNaN(n)) throw new Error('bad token')
    return n
  }
  const power = () => {
    const base = primary()
    return peek() === '^' ? (next(), base ** power()) : base
  }
  const product = () => {
    let v = power()
    while (['*', '/', '%'].includes(peek())) {
      const op = next()
      const r = power()
      v = op === '*' ? v * r : op === '/' ? v / r : v % r
    }
    return v
  }
  const sum = () => {
    let v = product()
    while (['+', '-'].includes(peek())) {
      const op = next()
      const r = product()
      v = op === '+' ? v + r : v - r
    }
    return v
  }

  try {
    const value = sum()
    return i === tokens.length && Number.isFinite(value) ? +value.toFixed(10) : null
  } catch {
    return null
  }
}

const UNITS = {
  length: { m: 1, meter: 1, meters: 1, km: 1000, kilometer: 1000, kilometers: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, mile: 1609.344, miles: 1609.344, ft: 0.3048, foot: 0.3048, feet: 0.3048, in: 0.0254, inch: 0.0254, inches: 0.0254, yd: 0.9144, yard: 0.9144, yards: 0.9144 },
  mass: { kg: 1, kilogram: 1, kilograms: 1, g: 0.001, gram: 0.001, grams: 0.001, lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237, oz: 0.028349523, ounce: 0.028349523, ounces: 0.028349523 },
  volume: { l: 1, liter: 1, liters: 1, litre: 1, litres: 1, ml: 0.001, gal: 3.785411784, gallon: 3.785411784, gallons: 3.785411784, cup: 0.2365882365, cups: 0.2365882365 }
}
const TEMPS = { c: 'c', celsius: 'c', f: 'f', fahrenheit: 'f', k: 'k', kelvin: 'k' }

export function convert(q) {
  const m = q.toLowerCase().match(/^(-?\d+(?:\.\d+)?)\s*°?\s*([a-z]+)\s+(?:to|in|into)\s+°?\s*([a-z]+)$/)
  if (!m) return null
  const n = parseFloat(m[1])
  const [from, to] = [m[2], m[3]]

  if (TEMPS[from] && TEMPS[to]) {
    const c = TEMPS[from] === 'c' ? n : TEMPS[from] === 'f' ? ((n - 32) * 5) / 9 : n - 273.15
    const out = TEMPS[to] === 'c' ? c : TEMPS[to] === 'f' ? (c * 9) / 5 + 32 : c + 273.15
    return { label: `${n} ${from} =`, value: `${+out.toFixed(4)} ${to}` }
  }
  for (const table of Object.values(UNITS)) {
    if (from in table && to in table) {
      return { label: `${n} ${from} =`, value: `${+((n * table[from]) / table[to]).toFixed(6)} ${to}` }
    }
  }
  return null
}

