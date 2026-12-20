import type { Editor } from '@tiptap/core';
import { createVimPlugin, getVimStateFromEditorState, vimPluginKey } from 'vim-prosemirror';
import 'vim-prosemirror/style.css';
import { initialVimSelection, scopeVimKeys, vimContextLabel } from './vim-context';
import { indentOnEnter, paragraphIndent } from './editor-extensions';
import { attachCaretMotion } from './caret-motion';

function preference(id: string, text: string, enabled = false) {
  const label = document.createElement('label'), input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.checked = enabled;
  try {
    const saved = localStorage.getItem(id);
    if (saved === 'on' || saved === 'off') input.checked = saved === 'on';
  } catch { /* Storage may be unavailable. */ }
  input.addEventListener('change', () => {
    try { localStorage.setItem(id, input.checked ? 'on' : 'off'); } catch { /* Keep the session preference. */ }
  });
  label.append(input, ' ' + text);
  return { label, input };
}

export function initializeVimControls(container: HTMLElement, getEditor: () => Editor | null) {
  const toggle = preference('noted-vim-mode', 'Vim keybindings');
  const enter = preference('noted-indent-on-enter', 'Indent one level on Enter', true);
  const motion = preference('noted-caret-motion', 'Smooth cursor movement', true);
  const heading = document.createElement('h2');
  heading.textContent = 'Writing';
  container.prepend(heading, motion.label, enter.label, toggle.label);
  const indicator = document.createElement('span');
  indicator.id = 'vim-status';
  indicator.hidden = true;
  document.querySelector('#writing-hotbar')?.append(indicator);

  function syncVim(editor: Editor) {
    if (toggle.input.checked && !getVimStateFromEditorState(editor.state)) {
      const plugin = createVimPlugin({
        undo: () => editor.commands.undo(), redo: () => editor.commands.redo(),
        indent: () => editor.commands.indent(), outdent: () => editor.commands.outdent(),
      });
      scopeVimKeys(plugin, {
        shiftIndent: backward => backward ? editor.commands.outdent() : editor.commands.indent(),
        openChild: () => enter.input.checked && indentOnEnter(editor, true),
      });
      editor.registerPlugin(plugin, (newPlugin, existing) => [newPlugin, ...existing]);
      const selection = initialVimSelection(editor.state);
      if (selection) editor.view.dispatch(editor.state.tr.setSelection(selection));
    } else if (!toggle.input.checked && getVimStateFromEditorState(editor.state)) {
      editor.unregisterPlugin(vimPluginKey);
    }
    refresh(editor);
  }
  function refresh(editor: Editor) {
    const state = getVimStateFromEditorState(editor.state);
    if (indicator.hidden === Boolean(state)) indicator.hidden = !state;
    if (!state) return;
    const context = vimContextLabel(editor.state);
    const mode = state.mode === 'visual-line' ? 'V-Line' : state.mode[0].toUpperCase() + state.mode.slice(1);
    const pos = Math.min(state.visualHead ?? editor.state.selection.head, editor.state.doc.content.size);
    const indent = paragraphIndent(editor.state.doc.resolve(pos));
    const detail = state.statusMessage || (typeof indent === 'number' ? 'Indent ' + indent : context);
    const text = mode + ' · ' + detail;
    const title = 'Vim · ' + context + ' · F6 changes region · i inserts · Esc returns to normal · j/k move by row · Tab and Shift+Tab adjust indent';
    if (indicator.textContent !== text) indicator.textContent = text;
    if (indicator.title !== title) indicator.title = title;
    if (indicator.dataset.mode !== state.mode) indicator.dataset.mode = state.mode;
  }
  toggle.input.addEventListener('change', () => {
    const editor = getEditor();
    if (editor) syncVim(editor);
  });
  return {
    attach(editor: Editor) {
      syncVim(editor);
      attachCaretMotion(editor, motion.input);
    },
    refresh, deepenOnEnter: () => enter.input.checked,
  };
}
