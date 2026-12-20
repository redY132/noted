import {
  emptyMark,
  formats,
  grade,
  newAttempt,
  percent,
  byConcept,
  type Question,
  type Attempt,
  type TestDoc,
} from './assessment.ts'
export type Mark = { score: number | null; feedback: string }
export interface Hooks {
  finished?: () => void
  save: (a: Attempt) => Promise<void>
  exit: () => void
  evaluate?: (q: Question, answer: string[], challenge?: string) => Promise<Mark>
  help?: (q: Question, message: string) => Promise<string>
  retest?: (missed: Question[]) => void
  cite?: (question: Question) => void
  render?: (node: HTMLElement, value: string) => void
}
function kit(host: HTMLElement, hooks: Hooks) {
  const d = host.ownerDocument
  function el<K extends keyof HTMLElementTagNameMap>(tag: K, value = '', cls = '') {
    const node = d.createElement(tag)
    node.className = cls
    node.textContent = value
    return node
  }
  function button(label: string, fn: () => unknown, cls = '') {
    const b = el('button', label, cls)
    b.type = 'button'
    b.onclick = () => void fn()
    return b
  }
  function rich(value: string, cls = '') {
    const box = el('div', value, cls)
    if (hooks.render) hooks.render(box, value || '')
    return box
  }
  return { d, el, button, rich }
}
export function showResults(host: HTMLElement, a: Attempt, h: Hooks) {
  h.finished?.()
  const { el, rich, button } = kit(host, h)
  const box = el('div', '', 'study-run')
  const pct = percent(a)
  const missing = a.responses.filter((r) => r.score === null || r.disputed).length
  const seconds = Math.max(0, Math.round((a.at - a.started) / 1000))
  const missed = a.questions.filter(
    (_, i) => a.responses[i]?.score !== 1 || a.responses[i].assisted || a.responses[i].disputed,
  )
  const top = el('div', '', 'sr-actions')
  top.append(button('Back to test', h.exit))
  if (h.retest && missed.length)
    top.append(button('Practice weak areas', () => h.retest!(missed), 'sr-primary'))
  box.append(
    top,
    el('h2', pct === null ? 'Review your answers' : pct + '%' + (missing ? ' · partial result' : '')),
    el(
      'p',
      a.mode +
        ' · ' +
        Math.floor(seconds / 60) +
        'm ' +
        (seconds % 60) +
        's · ' +
        new Date(a.at).toLocaleString() +
        (missing ? ' · ' + missing + ' pending review' : ''),
      'sr-meta',
    ),
  )
  const scores = el('div', '', 'sr-actions')
  for (const [key, score] of Object.entries(byConcept(a)))
    scores.append(el('span', key + ' · ' + Math.round(score * 100) + '%', 'sr-tag'))
  if (scores.childElementCount)
    box.append(el('p', 'Concept scores • assisted answers count half', 'sr-meta'), scores)
  a.questions.forEach((q, i) => {
    const r = a.responses[i]
    if (!r) return
    const part = el('section', '', 'sr-review')
    part.append(
      el(
        'strong',
        i +
          1 +
          '. ' +
          (r.disputed
            ? 'Disputed'
            : r.score === null
              ? 'Pending review'
              : r.score === 1
                ? 'Correct'
                : r.score === 0
                  ? 'Missed'
                  : Math.round(r.score * 100) + '%') +
          (r.assisted ? ' · assisted' : '') +
          (r.flagged ? ' · flagged' : ''),
        r.score === 1 ? 'sr-good' : 'sr-miss',
      ),
      rich(q.prompt, 'sr-question'),
      rich('Your answer — ' + (r.value.join(', ') || 'Skipped')),
      rich('Expected — ' + q.answers.join(' or ')),
      rich(r.feedback || q.explanation),
    )
    if (q.source)
      part.append(h.cite ? button(q.source, () => h.cite!(q), 'sr-source') : el('small', q.source))
    if (q.quote) part.append(el('blockquote', q.quote))
    if (h.evaluate && r.value.length && ['short', 'extended'].includes(q.kind)) {
      const input = el('textarea')
      input.placeholder = 'Explain why you disagree (optional)'
      const challenge = button(
        r.disputed ? 'Retry grading' : r.score === null ? 'Grade answer' : 'Challenge grade',
        async () => {
          challenge.disabled = true
          const previous = structuredClone(r)
          let pending = false
          try {
            if (r.score !== null && !r.disputed) {
              r.disputed = true
              a.updated = Date.now()
              await h.save(a)
              pending = true
            }
            const res = await h.evaluate!(q, r.value, input.value)
            if (res.score === null) throw Error(res.feedback)
            Object.assign(r, res, { disputed: false })
            a.updated = Date.now()
            await h.save(a)
            showResults(host, a, h)
          } catch (e) {
            Object.assign(r, previous, { disputed: pending || previous.disputed })
            showResults(host, a, h)
            host.querySelector('.study-run')?.prepend(el('p', String(e), 'sr-miss'))
          }
        },
      )
      const details = el('details')
      details.append(el('summary', 'Review grading'), input, challenge)
      part.append(details)
    }
    box.append(part)
  })
  host.replaceChildren(box)
  host.scrollTop = 0
}

export function runTest(host: HTMLElement, t: TestDoc, mode: Attempt['mode'], h: Hooks) {
  const { d, el, button, rich } = kit(host, h)
  const a = newAttempt(t, mode)
  const clock = el('span', '', 'sr-clock')
  const deadline = t.minutes ? a.started + t.minutes * 60000 : 0
  const status = el('p', '', 'sr-meta')
  let index = 0,
    busy = false,
    finished = false,
    timer: number | undefined
  const hints = new Set<number>()
  const help = new Map<number, string>()
  function stop() {
    if (timer !== undefined) d.defaultView?.clearInterval(timer)
  }
  async function check(i: number) {
    const r = a.responses[i],
      q = a.questions[i]
    if (r.checked) return
    r.score = grade(q, r.value)
    const answered = r.value.some((v) => v.trim())
    r.feedback = q.explanation
    if (!answered) {
      r.score = 0
      r.feedback = 'Skipped. ' + q.explanation
    } else if (r.score === null && h.evaluate && ['short', 'extended'].includes(q.kind)) {
      try {
        Object.assign(r, await h.evaluate(q, r.value))
      } catch (e) {
        r.feedback = 'Pending review. ' + String(e)
      }
    } else if (r.score === null) {
      r.feedback = 'Pending review. ' + q.explanation
    }
    r.checked = true
  }
  async function finish() {
    if (busy || finished) return
    busy = true
    stop()
    a.at = a.at || Date.now()
    const saving = el('div', '', 'study-run')
    saving.append(el('h2', 'Reviewing your answers'), status)
    host.replaceChildren(saving)
    for (let i = 0; i < a.questions.length; i++) {
      status.textContent = 'Checking ' + (i + 1) + ' of ' + a.questions.length
      await check(i)
    }
    try {
      await h.save(a)
      finished = true
      showResults(host, a, h)
    } catch (e) {
      status.textContent = 'Attempt not saved. ' + String(e)
      busy = false
      saving.append(
        button('Retry save', finish),
        button('Review without saving', () => showResults(host, a, h)),
      )
    }
  }
  function tick() {
    if (!clock.isConnected) {
      stop()
      return
    }
    const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000))
    clock.textContent = Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0')
    if (!left && !busy) void finish()
  }
  function paint() {
    const i = index,
      q = a.questions[i],
      r = a.responses[i],
      box = el('div', '', 'study-run')
    const bar = el('div', '', 'sr-actions')
    const exit = button('Leave', () => {
      if (!busy && d.defaultView?.confirm('Leave this attempt without saving?')) {
        stop()
        h.exit()
      }
    })
    const flag = button(r.flagged ? 'Unflag' : 'Flag', () => {
      if (!busy) {
        r.flagged = !r.flagged
        paint()
      }
    })
    bar.append(exit, el('span', mode === 'practice' ? 'Practice' : 'Exam', 'sr-tag'), clock, flag)
    const submit = button('Submit test', finish, 'sr-primary')
    submit.dataset.submit = ''
    bar.append(submit)
    const nav = el('nav', '', 'sr-actions')
    a.questions.forEach((_, j) => {
      const cell = button(
        String(j + 1) + (a.responses[j].flagged ? ' ⚑' : ''),
        () => {
          if (!busy) {
            index = j
            paint()
          }
        },
        j === i ? 'sr-current' : a.responses[j].value.length ? 'sr-done' : '',
      )
      cell.setAttribute('aria-label', 'Question ' + (j + 1))
      nav.append(cell)
    })
    box.append(
      bar,
      el('h2', t.title),
      nav,
      el(
        'p',
        'Question ' + (i + 1) + ' of ' + a.questions.length + '   ·   ' + formats[q.kind],
        'sr-meta',
      ),
      rich(q.prompt, 'sr-question'),
    )
    const inputs = el('fieldset', '', 'sr-answers')
    inputs.setAttribute('aria-label', 'Your answer')
    inputs.disabled = r.checked || busy
    if (['single', 'multi', 'boolean'].includes(q.kind)) {
      for (const opt of q.options) {
        const label = el('label'),
          input = el('input')
        input.type = q.kind === 'multi' ? 'checkbox' : 'radio'
        input.name = 'answer'
        input.value = opt
        input.checked = r.value.includes(opt)
        input.onchange = () => {
          r.value = [...inputs.querySelectorAll<HTMLInputElement>('input:checked')].map((x) => x.value)
        }
        label.append(input, rich(opt))
        inputs.append(label)
      }
    } else {
      const input = el('textarea')
      input.rows = q.kind === 'extended' ? 7 : 3
      input.value = r.value[0] || ''
      input.placeholder =
        q.kind === 'expression'
          ? 'Use ^ for powers, * for multiplication and / for division'
          : 'Your answer'
      input.maxLength = 12000
      input.oninput = () => {
        r.value = input.value.trim() ? [input.value] : []
      }
      inputs.append(input)
      if (q.kind === 'numeric') inputs.append(el('small', 'Allowed tolerance ±' + q.tolerance))
    }
    const controls = el('div', '', 'sr-actions')
    box.append(inputs)
    if (mode === 'practice') {
      if (r.checked) {
        box.append(
          el(
            'strong',
            r.score === null ? 'Pending review' : r.score === 1 ? 'Correct' : 'Review this answer',
            r.score === 1 ? 'sr-good' : 'sr-miss',
          ),
          rich(r.feedback || q.explanation),
        )
        if (r.score !== 1) {
          const retry = button('Retry', () => {
            a.responses[i] = { ...emptyMark(), flagged: r.flagged, assisted: true }
            paint()
          })
          retry.dataset.retry = ''
          controls.append(retry)
        }
      } else {
        const hint = button('Hint', () => {
          hints.add(i)
          r.assisted = true
          paint()
        })
        hint.dataset.hint = ''
        const evaluate = button(
          'Check answer',
          async () => {
            if (busy) return
            if (!r.value.length) {
              status.textContent = 'Enter an answer first.'
              return
            }
            busy = true
            status.textContent = 'Checking…'
            paint()
            await check(i)
            busy = false
            status.textContent = ''
            paint()
          },
          'sr-primary',
        )
        evaluate.dataset.check = ''
        if (q.hint) controls.append(hint)
        if (hints.has(i)) box.append(rich(q.hint, 'sr-tag'))
        controls.append(evaluate)
        if (h.help) {
          const details = el('details'),
            ask = el('textarea')
          ask.placeholder = 'What would you like explained?'
          details.append(
            el('summary', 'Ask for help'),
            ask,
            button('Ask', async () => {
              if (!ask.value || busy) return
              busy = true
              status.textContent = 'Getting help…'
              paint()
              try {
                help.set(i, await h.help!(q, ask.value))
                r.assisted = true
              } catch (e) {
                help.set(i, String(e))
              }
              busy = false
              status.textContent = ''
              paint()
            }),
          )
          box.append(details)
          if (help.has(i)) box.append(rich(help.get(i)!))
        }
      }
    }
    if (i)
      controls.append(
        button('Previous', () => {
          index--
          paint()
        }),
      )
    if (i < a.questions.length - 1)
      controls.append(
        button('Next', () => {
          index++
          paint()
        }),
      )
    box.append(controls, status)
    if (busy) box.querySelectorAll('button').forEach((b) => (b.disabled = true))
    host.replaceChildren(box)
  }
  paint()
  if (deadline) {
    tick()
    timer = d.defaultView?.setInterval(tick, 1000)
  }
  return stop
}
