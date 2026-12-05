import { closeHistory } from '@tiptap/pm/history';
import { TextSelection } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

export type MathTarget = { from: number; to: number; latex: string; display: boolean; block: boolean };

export function editEquation(view: EditorView, target: MathTarget): boolean {
  if (!view.editable || view.isDestroyed) return false;
  const doc = view.dom.ownerDocument;
  if (doc.querySelector('dialog.noted-equation')) return true;
  const original = view.state.doc;
  const dialog = doc.createElement('dialog');
  dialog.className = 'noted-equation';
  dialog.setAttribute('aria-label', 'Edit equation');
  dialog.innerHTML = '<form><h2>Equation</h2><div class="math-input"></div>' +
    '<label>LaTeX<textarea rows="2" spellcheck="false"></textarea></label>' +
    '<label>Layout<select><option value="inline">Inline</option><option value="display">Display</option></select></label>' +
    '<p role="status"></p><footer><button type="button">Cancel</button><button class="primary" type="submit">Apply</button></footer></form>';
  const source = dialog.querySelector('textarea')!;
  const layout = dialog.querySelector('select')!;
  const status = dialog.querySelector('[role=status]')!;
  const form = dialog.querySelector('form')!;
  source.value = target.latex;
  layout.value = target.display ? 'display' : 'inline';
  layout.disabled = target.block;
  const finish = () => {
    dialog.close();
    dialog.remove();
    if (!view.isDestroyed && view.dom.isConnected) view.focus();
  };
  form.querySelector('button')!.onclick = finish;
  dialog.oncancel = event => { event.preventDefault(); finish(); };
  form.onsubmit = event => {
    event.preventDefault();
    if (view.isDestroyed || !view.editable || original !== view.state.doc) {
      status.textContent = 'The note changed. Cancel and reopen the equation to use the current version.';
      return;
    }
    const latex = source.value;
    const delimiter = layout.value === 'inline' ? '$' : '$$';
    if (!latex.trim()) { source.focus(); return; }
    if (latex !== target.latex || target.display !== (layout.value === 'display') || target.from === target.to) {
      const value = target.block ? latex : delimiter + latex + delimiter;
      const transaction = closeHistory(view.state.tr);
      const marks = target.block ? [] : original.resolve(target.from).marksAcross(original.resolve(target.to)) ??
        original.resolve(target.from).marks();
      const math = view.state.schema.marks.mathSource;
      const inlineMarks = target.block ? [] : math.create().addToSet(marks);
      transaction.replaceWith(target.from, target.to, view.state.schema.text(value, inlineMarks));
      transaction.setSelection(TextSelection.create(transaction.doc, target.from + value.length));
      transaction.setStoredMarks(marks.filter(mark => mark.type !== math));
      view.dispatch(transaction);
      view.dispatch(closeHistory(view.state.tr));
    }
    finish();
  };
  doc.body.append(dialog);
  dialog.showModal();
  source.focus();
  void import('mathlive').then(({ MathfieldElement }) => {
    if (!dialog.isConnected) return;
    // Vite bundles the package's fonts.css and its local font files.
    MathfieldElement.fontsDirectory = null;
    MathfieldElement.soundsDirectory = null;
    MathfieldElement.keypressSound = null;
    MathfieldElement.plonkSound = null;
    const field = new MathfieldElement();
    field.setAttribute('aria-label', 'Live math');
    field.mathVirtualKeyboardPolicy = 'manual';
    field.value = source.value;
    field.addEventListener('input', () => { source.value = field.value; });
    source.addEventListener('input', () => { field.setValue(source.value, { silenceNotifications: true }); });
    field.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
        event.preventDefault(); event.stopPropagation(); form.requestSubmit();
      }
    }, true);
    // MathLive emits change when Enter commits a formula on supported keyboards.
    field.addEventListener('change', () => { source.value = field.value; });
    dialog.querySelector('.math-input')!.append(field);
    if (doc.activeElement === source) field.focus();
  }).catch(() => { status.textContent = 'Enter LaTeX in the source field.'; });
  return true;
}
