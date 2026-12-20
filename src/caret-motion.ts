import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import './caret-motion.css';

type Caret = { x: number; y: number; width: number; height: number; block: boolean; ink: string };

// Only the moving cursor is synthetic. The browser and Vim own the selection,
// text input, scrolling, composition, and the resting cursor (including blink).
export function attachCaretMotion(editor: Editor, enabled: HTMLInputElement) {
  const root = editor.view.dom;
  const host = root.parentElement!;
  const doc = root.ownerDocument;
  const win = doc.defaultView!;
  const reduced = win.matchMedia('(prefers-reduced-motion: reduce), (forced-colors: active)');
  const cursor = doc.createElement('span');
  cursor.className = 'moving-caret';
  cursor.setAttribute('aria-hidden', 'true');
  host.append(cursor);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let frame = 0, composing = false;
  let last: Caret | undefined;
  let animation: Animation | undefined;

  function stop() {
    animation?.cancel();
    animation = undefined;
    host.classList.remove('caret-in-motion');
  }

  function reset() {
    if (frame) win.cancelAnimationFrame(frame);
    frame = 0;
    last = undefined;
    stop();
  }

  function measure(): Caret | undefined {
    const { view, state } = editor;
    const { selection } = state;
    if (!(selection instanceof TextSelection) || !selection.empty || !selection.$head.parent.inlineContent) return;
    const block = root.classList.contains('vim-mode-normal');
    const paragraph = block ? view.nodeDOM(selection.$head.before()) as HTMLElement | null : null;
    const mark = paragraph?.querySelector<HTMLElement>('.vim-break-cursor, .vim-block-cursor, .vim-block-cursor-eol');
    const native = doc.getSelection();
    if (!native?.isCollapsed || !native.rangeCount || !root.contains(native.focusNode)) return;
    // The native range knows which side of a wrap the user is on. Empty
    // paragraphs sometimes have no range box, so fall back to the editor.
    const rect = mark?.getBoundingClientRect() ?? native.getRangeAt(0).getBoundingClientRect();
    const box = rect.height ? rect : view.coordsAtPos(selection.head);
    if (!(box.bottom > box.top)) return;
    const origin = host.getBoundingClientRect();
    const node = native.focusNode!;
    const ink = block ? 'var(--ui-text)' : win.getComputedStyle(node instanceof Element ? node : node.parentElement!).color;
    const height = box.bottom - box.top;
    return { x: box.left - origin.left, y: box.top - origin.top, height,
      width: block ? rect.width || height * .55 : 2, block, ink };
  }

  function update() {
    frame = 0;
    if (composing || editor.isDestroyed || !editor.isEditable || doc.activeElement !== root ||
        doc.hidden || reduced.matches || !enabled.checked) return reset();
    const target = measure();
    if (!target) return reset();
    const previous = last;
    last = target;
    if (!previous || previous.block !== target.block) return stop();
    if (previous.x === target.x && previous.y === target.y && previous.height === target.height &&
        previous.width === target.width) return;

    // Retarget from the visible position during fast typing. Relative positions
    // scroll with the document without a per-frame scroll or layout handler.
    let from = previous;
    if (animation) {
      const rect = cursor.getBoundingClientRect(), origin = host.getBoundingClientRect();
      from = { ...from, x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height };
      animation.cancel();
    }
    const dx = target.x - from.x, dy = target.y - from.y;
    if (Math.abs(dy) > 8 * target.height || Math.hypot(dx, dy) < .5) return stop();
    cursor.style.backgroundColor = target.ink;
    cursor.style.width = target.width + 'px';
    cursor.style.height = target.height + 'px';
    cursor.style.opacity = target.block ? '.48' : '1';
    const position = (x: number, y: number) => 'translate3d(' + x + 'px,' + y + 'px,0)';
    const finish = position(target.x, target.y);
    cursor.style.transform = finish;
    host.classList.add('caret-in-motion');
    const start = position(from.x, from.y) + ' scale(' + from.width / target.width + ',' + from.height / target.height + ')';
    animation = cursor.animate([{transform:start}, {transform:finish}], {
      duration: Math.min(200, 142 + Math.hypot(dx, dy) * .45), easing: 'cubic-bezier(.18,.72,.22,1)',
    });
    animation.onfinish = event => { if (event.target === animation) stop(); };
  }

  function schedule() {
    if (!frame && enabled.checked && !reduced.matches && !composing && doc.activeElement === root)
      frame = win.requestAnimationFrame(update);
  }
  function rebase() { reset(); schedule(); }
  editor.on('transaction', schedule);
  root.addEventListener('focus', schedule, options);
  root.addEventListener('blur', () => { composing = false; reset(); }, options);
  root.addEventListener('compositionstart', () => { composing = true; reset(); }, options);
  root.addEventListener('compositionend', () => { composing = false; schedule(); }, options);
  win.addEventListener('blur', reset, options);
  win.addEventListener('focus', schedule, options);
  win.addEventListener('resize', rebase, options);
  doc.addEventListener('visibilitychange', rebase, options);
  reduced.addEventListener('change', rebase, options);
  enabled.addEventListener('change', rebase, options);
  editor.on('destroy', () => {
    listeners.abort();
    reset();
    cursor.remove();
  });
  schedule();
}
