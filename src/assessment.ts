// Also used by the Noted desktop test viewer. Keep this module free of UI and network calls.
export const formats = {
  single: 'Single choice',
  multi: 'Select all',
  boolean: 'True or false',
  blank: 'Fill in the blank',
  numeric: 'Numerical',
  short: 'Short answer',
  extended: 'Extended response',
  expression: 'Math expression',
} as const
export type Kind = keyof typeof formats
export interface Question {
  id: string
  kind: Kind
  prompt: string
  concept: string
  meaning: string
  options: string[]
  answers: string[]
  tolerance: number
  explanation: string
  hint: string
  source: string
  quote: string
  rubric: string
  reference?: { doc?: string; note?: string; page?: number; paper?: string }
}
export interface ResponseMark {
  value: string[]
  score: number | null
  assisted: boolean
  feedback: string
  flagged: boolean
  checked: boolean
  disputed?: boolean
}
export interface Attempt {
  id: string
  version: string
  mode: 'practice' | 'exam'
  started: number
  at: number
  updated?: number
  questions: Question[]
  responses: ResponseMark[]
}
export interface TestDoc {
  id: string
  version: string
  title: string
  sources: string[]
  questions: Question[]
  attempts: Attempt[]
  minutes: number
  created: number
  files: string[]
  refs?: string[]
}
export const emptyMark = (): ResponseMark => ({
  value: [],
  score: null,
  assisted: false,
  feedback: '',
  flagged: false,
  checked: false,
})
export function newAttempt(t: TestDoc, mode: Attempt['mode']): Attempt {
  return {
    id: crypto.randomUUID(),
    version: t.version,
    mode,
    started: Date.now(),
    at: 0,
    questions: structuredClone(t.questions),
    responses: t.questions.map(emptyMark),
  }
}
export function percent(a: Attempt) {
  const graded = a.responses.filter((r) => r.score !== null && !r.disputed)
  return graded.length
    ? Math.round((100 * graded.reduce((v, r) => v + r.score!, 0)) / graded.length)
    : null
}
export function byConcept(a: Attempt) {
  const marks = new Map<string, number[]>()
  a.questions.forEach((q, i) => {
    const r = a.responses[i]
    if (!r || r.disputed || r.score === null || !r.value.some((x) => x.trim())) return
    const key = q.concept
    if (!marks.has(key)) marks.set(key, [])
    marks.get(key)!.push(r.score * (r.assisted ? 0.5 : 1))
  })
  return Object.fromEntries(
    [...marks].map(([key, grades]) => [key, grades.reduce((s, x) => s + x, 0) / grades.length]),
  )
}
const norm = (x: string) => x.trim().toLowerCase().replace(/\s+/g, ' ')
export function grade(question: Question, value: string[]): number | null {
  const { answers, kind } = question
  if (!value.some((v) => v.trim()) || !answers.length || kind === 'short' || kind === 'extended')
    return null
  if (kind === 'multi') {
    const keys = new Set(answers)
    return Number(new Set(value).size === keys.size && value.every((v) => keys.has(v)))
  }
  const raw = value[0].trim()
  if (kind === 'numeric') {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw)) return 0
    const x = Number(raw),
      y = Number(answers[0])
    if (!Number.isFinite(y)) return null
    return Number(
      Number.isFinite(x) &&
        Math.abs(x - y) <= question.tolerance + Number.EPSILON * Math.max(Math.abs(x), Math.abs(y)) * 2,
    )
  }
  if (kind === 'expression') {
    try {
      const actual = polynomial(raw)
      return Number(answers.some((a) => samePolynomial(actual, polynomial(a))))
    } catch {
      return null
    }
  }
  if (kind === 'single') return Number(raw === answers[0])
  return Number(answers.some((x) => norm(x) === norm(raw)))
}

// Exact polynomial identity over rational coefficients. Never evaluate student code.
// No cancellation of variable denominators, which would lose domain restrictions.
type Rat = [bigint, bigint]
type Poly = Map<string, Rat>
function rational(n: bigint, d = 1n): Rat {
  if (!d || n.toString().length > 400 || d.toString().length > 400) throw Error('Unsupported rational')
  let x = n,
    y = d
  while (y) {
    ;[x, y] = [y, x % y]
  }
  if (d / x < 0n) x = -x
  return [n / x, d / x]
}
function samePolynomial(a: Poly, b: Poly) {
  return a.size === b.size && [...a].every(([k, [n, d]]) => b.get(k)?.[0] === n && b.get(k)?.[1] === d)
}
function polynomial(input: string): Poly {
  if (input.length > 240) throw Error()
  const source = input.trim().replaceAll('−', '-').replace(/[×·]/g, '*').replace(/\s/g, '')
  const tokens = source.match(/\d+(?:\.\d+)?|\.\d+|[a-zA-Z]+|[()+*/^-]/g) ?? []
  if (!source || tokens.join('') !== source) throw Error()
  let at = 0,
    budget = 12000
  const scalar = (n: bigint, d = 1n): Poly => (n ? new Map([['', rational(n, d)]]) : new Map())
  function merge(a: Poly, k: string, [n, d]: Rat) {
    if (--budget < 0 || k.length > 64) throw Error()
    const [m, f] = a.get(k) ?? [0n, 1n]
    const q = rational(n * f + d * m, d * f)
    if (!q[0]) a.delete(k)
    else a.set(k, q)
  }
  function multiply(a: Poly, b: Poly) {
    const c: Poly = new Map()
    for (const [k, [n, d]] of a)
      for (const [j, [m, f]] of b) merge(c, [...(k + j)].sort().join(''), rational(n * m, d * f))
    return c
  }
  function atom(): Poly {
    const t = tokens[at++]
    if (t === '-' || t === '+') return multiply(scalar(t === '-' ? -1n : 1n), atom())
    let base: Poly
    if (t === '(') {
      base = sum()
      if (tokens[at++] !== ')') throw Error()
    } else if (/^[A-Za-z]$/.test(t)) base = new Map([[t, [1n, 1n]]])
    else if (/^[\d.]/.test(t)) {
      const tail = t.split('.')[1] ?? ''
      base = scalar(BigInt(t.replace('.', '')), 10n ** BigInt(tail.length))
    } else throw Error()
    if (tokens[at] === '^') {
      const power = tokens[++at]
      at++
      if (!/^\d+$/.test(power) || Number(power) > 16) throw Error()
      let out = scalar(1n)
      for (let j = 0; j < Number(power); j++) out = multiply(out, base)
      return out
    }
    return base
  }
  function product() {
    let a = atom()
    while (at < tokens.length && !['+', '-', ')'].includes(tokens[at])) {
      const op = tokens[at]
      if (op === '*' || op === '/') at++
      else if (!/^[a-zA-Z(]$/.test(op)) throw Error()
      let b = atom()
      if (op === '/') {
        const q = b.get('')
        if (!q || b.size !== 1) throw Error()
        b = scalar(q[1], q[0])
      }
      a = multiply(a, b)
    }
    return a
  }
  function sum() {
    const a = product()
    while (['+', '-'].includes(tokens[at])) {
      const sign = tokens[at++] === '+' ? 1n : -1n
      for (const [key, [n, d]] of product()) merge(a, key, [sign * n, d])
    }
    return a
  }
  const result = sum()
  if (at !== tokens.length) throw Error()
  return result
}
