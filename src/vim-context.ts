import type { Node as DocNode } from '@tiptap/pm/model';
import { NodeSelection, TextSelection, type EditorState, type Selection } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { defaultVimState, getVimStateFromEditorState, type createVimPlugin } from 'vim-prosemirror';
import { moveByRows } from './vim-rows.ts';

type Region = { from: number; to: number };
type Context = Region & { label: string; lines: Region[]; children: Region[] };
const labels: Record<string, string> = { notePanel: 'Text panel', localImage: 'Image', interactiveComponent: 'Component' };
const cache = new WeakMap<DocNode, Context[]>();

function contexts(doc: DocNode) {
  const cached = cache.get(doc);
  if (cached) return cached;
  const main: Context = { from: -1, to: doc.content.size + 1, label: 'Document text', lines: [], children: [] };
  const result = [main];
  function visit(parent: DocNode, start: number, owner: Context) {
    parent.forEach((node, offset) => {
      const from = start + offset, to = from + node.nodeSize;
      const label = labels[node.type.name];
      if (label) {
        const child: Context = { from, to, label, lines: [], children: [] };
        result.push(child);
        owner.children.push(child);
        if (!node.isLeaf) visit(node, from + 1, child);
      } else if (node.isTextblock) {
        owner.lines.push({ from: from + 1, to: to - 1 });
      } else if (!node.isLeaf) {
        visit(node, from + 1, owner);
      }
    });
  }
  visit(doc, 0, main);
  cache.set(doc, result);
  return result;
}

function selectedContext(all: Context[], selection: Selection) {
  if (selection instanceof NodeSelection) {
    const selected = all.find(c => c.from === selection.from);
    if (selected) return selected;
  }
  for (let i = all.length - 1; i > 0; i--) {
    if (all[i].from < selection.anchor && selection.anchor < all[i].to) return all[i];
  }
  return all[0];
}

export function vimContextLabel(state: EditorState) {
  return selectedContext(contexts(state.doc), state.selection).label;
}

function entry(doc: DocNode, context: Context) {
  return context.lines.length ? TextSelection.create(doc, context.lines[0].from) : NodeSelection.create(doc, context.from);
}

export function initialVimSelection(state: EditorState) {
  const all = contexts(state.doc);
  const first = all.find(c => c.lines.length || c.from >= 0);
  if (first && selectedContext(all, state.selection) !== first) return entry(state.doc, first);
}

// A document or panel can have editable text on both sides of a child component.
// A motion can skip the child. A contiguous visual selection must stop before it.
function project(lines: Region[], target: number, origin: number) {
  if (lines.some(line => line.from <= target && target <= line.to)) return target;
  if (target >= origin) return lines.find(line => line.from > target)?.from ?? lines[lines.length - 1].to;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].to < target) return lines[i].to;
  }
  return lines[0].from;
}

type WritingCommands = {
  shiftIndent(backward: boolean): boolean;
  openChild(): boolean;
};

export function scopeVimKeys(plugin: ReturnType<typeof createVimPlugin>, writing?: WritingCommands) {
  const handle = plugin.props.handleKeyDown!;
  const decorations = plugin.props.decorations!;
  plugin.props.decorations = function(state) {
    if (state.selection instanceof NodeSelection && labels[state.selection.node.type.name]) return null;
    const result = decorations.call(plugin, state);
    const vim = getVimStateFromEditorState(state)!;
    const pos = vim.visualHead ?? state.selection.head;
    // A <br> has no ink or width, so the inline cursor vanishes on blank rows.
    if (result instanceof DecorationSet && vim.mode !== 'insert' && vim.mode !== 'replace' &&
        pos < state.doc.content.size && state.doc.nodeAt(pos)?.type.name === 'hardBreak') {
      return result.add(state.doc, [Decoration.widget(pos, view => {
        const mark = view.dom.ownerDocument.createElement('span');
        mark.className = 'vim-break-cursor';
        mark.setAttribute('aria-hidden', 'true');
        return mark;
      }, { side: -1, key: 'vim-break' })]);
    }
    return result;
  };
  let handling = false, nativeMotion = false;
  let deletingInPanel: Context | null = null;
  let openingIndent: number | undefined;
  let column: { x: number; pos: number; doc: DocNode } | undefined;
  function resetMotion() { nativeMotion = false; column = undefined; return false; }
  const events = plugin.props.handleDOMEvents ?? {};
  plugin.props.handleDOMEvents = { ...events,
    pointerdown: resetMotion,
    blur: resetMotion,
  };
  plugin.props.handleKeyDown = function(view, event) {
    nativeMotion = false;
    if (!view.editable || event.isComposing || event.key === 'Process' || ((event.ctrlKey || event.metaKey) && event.shiftKey)) return false;
    const state = view.state, vim = getVimStateFromEditorState(state)!;
    const all = contexts(state.doc), active = selectedContext(all, state.selection);
    const plain = !event.ctrlKey && !event.altKey && !event.metaKey;
    const ready = plain && !vim.searchActive && !vim.operator && !vim.findPending && !vim.markPending &&
      !vim.gotoMarkPending && vim.replacePendingCount === null && !vim.shiftRightPending && !vim.shiftLeftPending &&
      !vim.zzPending && !('_textObjectType' in vim);
    const vertical = ready && (event.key === 'j' || event.key === 'k') &&
      (vim.mode === 'normal' || vim.mode === 'visual');
    if (!vertical && !/^[0-9]$/.test(event.key)) column = undefined;
    if (vertical && state.selection instanceof TextSelection) {
      const start = vim.visualHead ?? state.selection.head;
      const x = column?.doc === state.doc && column.pos === start ? column.x : undefined;
      const motion = moveByRows(view, active.lines, start, event.key === 'j' ? 1 : -1, vim.count ?? 1,
        x, vim.mode === 'visual' ? active.children : []);
      if (motion) {
        column = { ...motion, doc: state.doc };
        vim.count = vim.goalColumn = null;
        vim.ggPending = false;
        vim.statusMessage = '';
        const head = motion.pos;
        let selection: TextSelection;
        if (vim.mode === 'visual' && vim.visualAnchor !== null) {
          vim.visualHead = head;
          const anchor = vim.visualAnchor;
          const end = Math.max(anchor, head);
          const after = Math.min(state.doc.resolve(end).end(), end + 1);
          selection = head < anchor ? TextSelection.create(state.doc, after, head)
            : TextSelection.create(state.doc, anchor, after);
        } else {
          selection = TextSelection.create(state.doc, head);
        }
        view.dispatch(state.tr.setSelection(selection).setMeta('addToHistory', false).scrollIntoView());
        return true;
      }
    }
    if (ready && !vim.ggPending && vim.mode === 'normal' && event.key === 'Enter' && !event.shiftKey && writing) {
      // The normal cursor sits *on* a character. Open a child after the
      // paragraph without splitting the word under that cursor.
      vim.mode = 'insert';
      if (writing.openChild()) {
        vim.count = vim.goalColumn = null;
        return true;
      }
      vim.mode = 'normal';
    }
    if (ready && !vim.ggPending && (vim.mode === 'visual' || vim.mode === 'visual-line') &&
        (event.key === '>' || event.key === '<' || event.key === 'Tab') && writing) {
      vim.count = null;
      writing.shiftIndent(event.key === '<' || (event.key === 'Tab' && event.shiftKey));
      return true;
    }
    if (event.key === 'F6' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const options = all.filter(c => c.lines.length || c.from >= 0);
      if (options.length < 2) return true;
      const index = (options.indexOf(active) + (event.shiftKey ? -1 : 1) + options.length) % options.length;
      Object.assign(vim, defaultVimState(), { register: vim.register, marks: vim.marks, searchTerm: vim.searchTerm, lastAction: vim.lastAction });
      view.dispatch(state.tr.setSelection(entry(state.doc, options[index])).scrollIntoView());
      return true;
    }
    nativeMotion = /^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End)$/.test(event.key);
    if (!active.lines.length) return nativeMotion || (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1);
    if (ready && !vim.ggPending && vim.mode === 'normal' && state.selection.$head.parent.type.name === 'paragraph') {
      const action = event.key === '.' ? vim.lastAction?.key : event.key;
      if (action === 'o' || action === 'O') openingIndent = state.selection.$head.parent.attrs.indent;
    }
    const repeatingDelete = event.key === '.' && vim.lastAction?.key === 'dd' && vim.operator === null;
    const panelDelete = active.label === labels.notePanel && vim.mode === 'normal' && !vim.searchActive &&
      !event.ctrlKey && !event.metaKey && !event.altKey && !vim.findPending && !vim.markPending &&
      !vim.gotoMarkPending && vim.replacePendingCount === null &&
      ((event.key === 'd' && vim.operator === 'd') || repeatingDelete);
    const requested = vim.count ?? (repeatingDelete ? vim.lastAction!.count : 1);
    if (panelDelete) {
      deletingInPanel = active;
      const head = state.selection.head;
      const boundary = active.children.find(child => child.from >= head)?.from ?? active.to;
      const remaining = active.lines.filter(line => line.to >= head && line.from < boundary).length;
      vim.count = Math.min(requested, Math.max(1, remaining));
    }
    handling = all.length > 1;
    try {
      const handled = handle.call(plugin, view, event);
      if (panelDelete && !repeatingDelete && vim.lastAction?.key === 'dd') vim.lastAction.count = requested;
      return handled;
    } finally {
      handling = false;
      deletingInPanel = null;
      openingIndent = undefined;
    }
  };

  plugin.spec.filterTransaction = (tr, state) => {
    if (!handling || !tr.docChanged) return true;
    const owner = selectedContext(contexts(state.doc), state.selection);
    if (!deletingInPanel && selectedContext(contexts(tr.doc), tr.selection).from !== owner.from) return false;
    // Check each changed range in the original document, including multi-step operators.
    return tr.mapping.maps.every((map, i) => {
      const back = new Mapping(tr.mapping.maps.slice(0, i)).invert();
      let inside = true;
      map.forEach((start, end) => {
        const from = back.map(start, 1), to = back.map(end, -1);
        if (from <= owner.from || to >= owner.to ||
            owner.children.some(child => from < child.to && to > child.from)) inside = false;
      });
      return inside;
    });
  };
  plugin.spec.appendTransaction = (transactions, old, state) => {
    if (openingIndent && transactions.some(tr => tr.docChanged)) {
      const { $head } = state.selection;
      const indent = openingIndent;
      openingIndent = undefined;
      if ($head.parent.type.name === 'paragraph' && !$head.parent.content.size &&
          ['doc', 'indentGroup', 'notePanel'].includes($head.node(-1).type.name)) {
        return state.tr.setNodeAttribute($head.before(), 'indent', indent);
      }
    }
    if (deletingInPanel && transactions.some(tr => tr.docChanged)) {
      const all = contexts(state.doc);
      const panel = all.find(c => c.from === deletingInPanel!.from);
      if (!panel) return null;
      if (state.selection instanceof TextSelection && selectedContext(all, state.selection) === panel &&
          state.selection.$head.parent.isTextblock) return null;
      const cut = transactions.reduce((pos, tr) => tr.mapping.map(pos, -1), old.selection.head);
      const line = panel.lines.find(candidate => candidate.from >= cut) ?? panel.lines.at(-1);
      const tr = state.tr;
      let cursor = line?.from;
      if (cursor === undefined) {
        // When only components survive, keep an editable paragraph at the cut.
        const pos = Math.max(panel.from + 1, Math.min(cut, panel.to - 1));
        const insertAt = tr.doc.resolve(pos).parent === tr.doc.nodeAt(panel.from) ? pos : panel.to - 1;
        tr.insert(insertAt, state.schema.nodes.paragraph.create());
        cursor = insertAt + 1;
      }
      return tr.setSelection(TextSelection.create(tr.doc, cursor)).scrollIntoView();
    }
    if ((!handling && !nativeMotion) || !transactions.some(tr => tr.selectionSet) ||
        transactions.some(tr => tr.docChanged || tr.getMeta('pointer'))) return null;
    const all = contexts(state.doc);
    if (all.length === 1) return null;
    const owner = selectedContext(all, old.selection);
    const vim = getVimStateFromEditorState(state)!;
    let corrected: Selection;
    if (!owner.lines.length) {
      corrected = entry(state.doc, owner);
    } else {
      const origin = vim.visualAnchor ?? old.selection.anchor;
      const ranged = !state.selection.empty && !(state.selection instanceof NodeSelection);
      const lines = ranged ? owner.lines.filter(line => !owner.children.some(child =>
        (origin < child.from && line.from >= child.to) || (origin >= child.to && line.to < child.from))) : owner.lines;
      if (!lines.length) return null;
      const bound = (pos: number) => project(lines, pos, origin);
      if (vim.visualHead !== null) vim.visualHead = bound(vim.visualHead);
      const head = bound(state.selection.head);
      corrected = TextSelection.create(state.doc, ranged ? bound(state.selection.anchor) : head, head);
    }
    return corrected.eq(state.selection) ? null : state.tr.setSelection(corrected).setMeta('addToHistory', false).scrollIntoView();
  };
}
