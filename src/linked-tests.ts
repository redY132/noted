import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { readSchedule, writeSchedule, type Schedule } from './study-model'
import { percent, type TestDoc, type Attempt } from './assessment'
import { runTest, showResults, type Hooks } from './study-run'
import { mergeAttempts } from './attempts'
import './linked-tests.css'
import './study-run.css'

function native<T>(op: string, args: unknown = {}) {
  return invoke<T>('study_native', { op, args })
}
interface Change {
  ticket: string
  id?: string
  op: string
}
let pending = Promise.resolve()
export async function syncDates(workspace: string) {
  await pending
  const key = 'noted-study-migrated-v1:' + workspace
  const seed = localStorage.getItem(key) ? undefined : readSchedule(localStorage, workspace)
  const fresh = await native<Schedule>('dates', { seed })
  writeSchedule(localStorage, workspace, fresh)
  localStorage.setItem(key, '1')
  window.dispatchEvent(new Event('noted-study-dates'))
}
export function persistDates(
  prev: Schedule,
  next: Schedule,
  workspace: string,
  onError: (e: unknown) => void,
) {
  const changed = [...new Set([...Object.keys(prev), ...Object.keys(next)])].filter(
    (id) => JSON.stringify(prev[id]) !== JSON.stringify(next[id]),
  )
  pending = pending
    .then(async () => {
      for (const id of changed)
        await native('update', { id, expected: prev[id] ?? null, value: next[id] ?? null })
    })
    .catch(async (e) => {
      onError(e)
      try {
        writeSchedule(localStorage, workspace, await native<Schedule>('dates'))
        window.dispatchEvent(new Event('noted-study-dates'))
      } catch {}
    })
}
export async function installStudyBridge(
  workspace: string,
  flush: () => Promise<void>,
  refresh: (id?: string) => Promise<void>,
  error: (e: unknown) => void,
) {
  await listen<Change>('study-change', async ({ payload }) => {
    const note = payload.op === 'study_save' || payload.op === 'study_test'
    let ready = true
    try {
      if (note) await flush()
      await pending
    } catch {
      ready = false
    }
    try {
      await invoke('study_apply', { ticket: payload.ticket, ready })
      if (payload.op === 'study_test')
        window.dispatchEvent(new CustomEvent('noted-linked-test', { detail: payload.id }))
      if (payload.op === 'study_rate') await syncDates(workspace)
      else await refresh(note ? payload.id : undefined)
    } catch (e) {
      error(e)
    }
  })
  await syncDates(workspace)
}
export const waitForStudy = () => pending

type Linked = { record: TestDoc; token: string }
export async function showLinkedTests(initial?: string) {
  const dialog = document.createElement('dialog')
  dialog.className = 'review-dialog linked-dialog'
  dialog.setAttribute('aria-label', 'Linked practice tests')
  const header = document.createElement('header')
  const close = document.createElement('button')
  close.textContent = 'Close'
  const status = document.createElement('p')
  status.setAttribute('role', 'status')
  const host = document.createElement('section')
  host.className = 'linked-list'
  header.append(make('h2', 'Linked tests'), close)
  dialog.append(header, status, host)
  document.body.append(dialog)
  dialog.showModal()
  let stop: (() => void) | undefined,
    active = false,
    view: string | undefined,
    editing = false,
    order = 0
  const confirmExit = () => !active || window.confirm('Leave this attempt without submitting it?')
  close.onclick = () => {
    if (confirmExit()) dialog.close()
  }
  dialog.oncancel = (e) => {
    if (!confirmExit()) e.preventDefault()
  }
  const changed = (e: Event) => {
    if (view && (e as CustomEvent<string>).detail !== view) return
    if (active || editing) {
      status.textContent = 'A new revision is available. Your current work is preserved.'
      return
    }
    void list(view)
  }
  window.addEventListener('noted-linked-test', changed)
  dialog.onclose = () => {
    stop?.()
    window.removeEventListener('noted-linked-test', changed)
    dialog.remove()
  }
  function make<K extends keyof HTMLElementTagNameMap>(tag: K, text: string) {
    const el = document.createElement(tag)
    el.textContent = text
    return el
  }
  function btn(label: string, fn: () => void) {
    const b = make('button', label)
    b.onclick = fn
    return b
  }
  function controls(...buttons: HTMLButtonElement[]) {
    const r = make('div', '')
    r.className = 'review-actions'
    r.append(...buttons)
    return r
  }
  const render = (target: HTMLElement, source: string) => {
    target.replaceChildren()
    for (const part of source.split(/(\$[^$\n]+\$)/g)) {
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        const span = make('span', part)
        void import('katex').then((math) =>
          math.default.render(part.slice(1, -1), span, {
            throwOnError: false,
            trust: false,
            maxExpand: 300,
            maxSize: 20,
          }),
        )
        target.append(span)
      } else target.append(document.createTextNode(part))
    }
  }
  const all = async () => (await native<{ tests: Linked[] }>('tests')).tests
  async function list(id?: string) {
    const sequence = ++order
    view = id
    editing = false
    status.textContent = ''
    try {
      const tests = await all()
      if (order !== sequence || !dialog.open) return
      host.replaceChildren()
      if (id) {
        const entry = tests.find((e) => e.record.id === id)
        if (entry) {
          details(entry)
          return
        }
        status.textContent = 'This interactive test is unavailable.'
      }
      if (!tests.length)
        host.append(make('p', 'Save a test to Noted from the study companion to see it here.'))
      for (const entry of tests) {
        const t = entry.record
        const item = make('article', '')
        item.append(
          make('h3', t.title),
          make('p', t.questions.length + ' questions · ' + t.attempts.length + ' attempts'),
          btn('Open test', () => void list(t.id)),
        )
        host.append(item)
      }
    } catch (e) {
      status.textContent = String(e)
    }
  }
  function details(entry: Linked) {
    const t = entry.record
    const notice = (text: string) => {
      status.textContent = text
    }
    const store = async (next: TestDoc) => {
      const { token } = await native<{ token: string }>('save', {
        id: t.id,
        token: entry.token,
        record: next,
      })
      entry.record = next
      entry.token = token
      notice('')
    }
    async function submit(a: Attempt) {
      // Retry only additive submission against the latest token. Never replace a newer question set.
      for (let trial = 0; trial < 3; trial++) {
        const latest = (await all()).find((e) => e.record.id === t.id)
        if (!latest) throw Error('The linked test was removed.')
        entry = latest
        try {
          await store({ ...latest.record, attempts: mergeAttempts([a], latest.record.attempts) })
          return
        } catch (e) {
          if (trial === 2 || !String(e).includes('Conflict')) throw e
        }
      }
    }
    const hooks: Hooks = {
      render,
      exit: () => {
        active = false
        void list(t.id)
      },
      save: submit,
      finished: () => {
        active = false
        editing = true
        dialog.scrollTop = 0
      },
      retest: (missed) => take('practice', missed),
    }
    function take(mode: 'practice' | 'exam', questions = t.questions) {
      stop?.()
      active = true
      editing = false
      status.textContent = ''
      dialog.scrollTop = 0
      stop = runTest(host, { ...entry.record, questions }, mode, hooks)
    }
    const practice = btn('Practice', () => take('practice'))
    practice.className = 'sr-primary'
    host.replaceChildren(
      controls(
        btn('All linked tests', () => void list()),
        btn('Refresh', () => void list(t.id)),
      ),
      make('h2', t.title),
      make('p', t.questions.length + ' questions · ' + (t.minutes ? t.minutes + ' minutes' : 'Untimed')),
      make(
        'p',
        'This desktop session grades objective questions offline. Open the saved attempt in the web companion for AI grading of written responses.',
      ),
      controls(
        practice,
        btn('Exam', () => take('exam')),
      ),
      make('h3', 'Past attempts'),
    )
    if (!t.attempts.length) host.append(make('p', 'Your results will appear here.'))
    for (const attempt of [...t.attempts].reverse()) {
      const result = percent(attempt)
      host.append(
        btn(
          new Date(attempt.at).toLocaleString() +
            ' · ' +
            attempt.mode +
            ' · ' +
            (result === null ? 'Pending' : result + '%'),
          () => showResults(host, attempt, hooks),
        ),
      )
    }
    const edit = document.createElement('details')
    edit.append(make('summary', 'Edit question wording'))
    const fields = t.questions.map((q, i) => {
      const f = document.createElement('textarea')
      f.value = q.prompt
      f.setAttribute('aria-label', 'Question ' + (i + 1))
      edit.append(f)
      return f
    })
    edit.oninput = () => {
      editing = true
    }
    const save = async (force = false) => {
      if (fields.some((f) => !f.value.trim())) {
        notice('Each question needs a prompt.')
        return
      }
      try {
        const current = (await all()).find((e) => e.record.id === t.id)
        if (!current) throw Error('The linked test was removed.')
        if (current.record.version !== t.version && (!force || current.token !== entry.token)) {
          entry = current
          const diff = make('article', '')
          diff.append(
            make('h3', 'Changes from the web companion'),
            ...current.record.questions.map((q) => make('p', q.prompt)),
          )
          if (
            current.record.questions.length === t.questions.length &&
            current.record.questions.every((q, i) => q.id === t.questions[i].id)
          ) {
            diff.append(btn('Apply my wording to this revision', () => void save(true)))
          }
          diff.append(btn('Keep web revision', () => void list(t.id)))
          edit.append(diff)
          notice('Review both versions before saving. Your wording is still in the fields below.')
          return
        }
        entry = current
        await store({
          ...current.record,
          version: crypto.randomUUID(),
          questions: current.record.questions.map((q, i) => ({ ...q, prompt: fields[i].value.trim() })),
        })
        await list(t.id)
      } catch (e) {
        notice(String(e))
      }
    }
    edit.append(btn('Save revision', () => void save()))
    host.append(edit)
  }
  await list(initial)
}
