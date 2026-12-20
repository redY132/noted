import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { JSDOM } from 'jsdom'
test('a challenged written grade is excluded immediately and stays disputed during an outage', async () => {
  const runner = await import('./study-run.ts')
  const h = new JSDOM('<main></main>')
  const el = h.window.document.querySelector('main')!
  const written = {
    id: 'abc',
    at: 1000,
    started: 1,
    mode: 'exam',
    questions: [{ kind: 'short', concept: 'v', prompt: 'Why?', answers: ['Potential'] }],
    responses: [{ value: ['Voltage'], score: 0, checked: true }],
  }
  const saved: any[] = []
  runner.showResults(el, written as any, {
    save: async (a) => {
      saved.push(structuredClone(a))
    },
    exit: () => {},
    evaluate: async () => {
      throw Error('Unavailable')
    },
  })
  el.querySelector('details button')?.dispatchEvent(new h.window.MouseEvent('click'))
  await new Promise((r) => setTimeout(r, 15))
  assert.equal(saved.length, 1)
  assert.equal(saved[0].responses[0].disputed, true)
  assert.match(el.textContent!, /Disputed/)
  assert.match(el.textContent!, /Unavailable/)
  h.window.close()
})
const ui = existsSync('src/study-run.ts') ? await import('./study-run.ts') : undefined
const doc = {
  title: 'Electricity',
  id: crypto.randomUUID(),
  minutes: 0,
  questions: [
    {
      id: 'q',
      prompt: 'Which quantity?',
      answers: ['Voltage'],
      kind: 'single',
      options: ['Voltage', 'Force'],
      concept: 'V',
      hint: 'Potential',
      explanation: 'Volts',
      source: 'Notes',
    },
  ],
  attempts: [],
  version: 'v1',
}
test('exam hides feedback before submission and stores a complete historical result', async () => {
  assert.ok(ui)
  const h = new JSDOM('<main></main>')
  const el = h.window.document.querySelector('main')!
  let result: any
  ui.runTest(el, doc as any, 'exam', {
    save: async (a) => {
      result = a
    },
    exit: () => {},
  })
  assert.ok(!el.textContent?.includes('Volts'))
  assert.ok(!el.textContent?.includes('Hint'))
  el.querySelector('input')!.click()
  ;(el.querySelector('[data-submit]') as HTMLButtonElement).click()
  await new Promise((r) => setTimeout(r, 20))
  assert.equal(result.responses[0].score, 1)
  assert.equal(result.questions[0].prompt, 'Which quantity?')
  assert.match(el.textContent!, /Volts/)
  h.window.close()
})
test('practice gives hints and records assistance with a retry', async () => {
  assert.ok(ui)
  const h = new JSDOM('<main></main>')
  const el = h.window.document.querySelector('main')!
  let result: any
  ui.runTest(el, doc as any, 'practice', {
    save: async (a) => {
      result = a
    },
    exit: () => {},
  })
  ;(el.querySelector('[data-hint]') as HTMLButtonElement).click()
  assert.match(el.textContent!, /Potential/)
  el.querySelectorAll('input')[1]!.click()
  ;(el.querySelector('[data-check]') as HTMLButtonElement).click()
  await new Promise((r) => setTimeout(r, 10))
  assert.match(el.textContent!, /Volts/)
  ;(el.querySelector('[data-retry]') as HTMLButtonElement).click()
  el.querySelector('input')!.click()
  ;(el.querySelector('[data-submit]') as HTMLButtonElement).click()
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(result.responses[0].assisted, true)
  assert.equal(result.responses[0].score, 1)
  h.window.close()
})
