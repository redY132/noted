import type { Node as DocNode } from '@tiptap/pm/model';
import { NodeSelection, TextSelection, type EditorState, type Selection } from '@tiptap/pm/state';
import { defaultVimState, getVimStateFromEditorState, type createVimPlugin } from 'vim-prosemirror';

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

export function scopeVimKeys(plugin: ReturnType<typeof createVimPlugin>) {
  const handle = plugin.props.handleKeyDown!;
  const decorations = plugin.props.decorations!;
  plugin.props.decorations = function(state) {
    if (state.selection instanceof NodeSelection && labels[state.selection.node.type.name]) return null;
    return decorations.call(plugin, state);
  };
  let handling = false, nativeMotion = false;
  const events = plugin.props.handleDOMEvents ?? {};
  plugin.props.handleDOMEvents = { ...events,
    pointerdown() { nativeMotion = false; return false; },
    blur() { nativeMotion = false; return false; },
  };
  plugin.props.handleKeyDown = function(view, event) {
    nativeMotion = false;
    if (!view.editable || event.isComposing || event.key === 'Process' || ((event.ctrlKey || event.metaKey) && event.shiftKey)) return false;
    const state = view.state, vim = getVimStateFromEditorState(state)!;
    const all = contexts(state.doc), active = selectedContext(all, state.selection);
    if (event.key === 'F6' && !event.ctrlKey && !event.altKey && !event.metaKey) {
      const options = all.filter(c => c.lines.length || c.from >= 0);
      if (options.length < 2) return true;
      const index = (options.indexOf(active) + (event.shiftKey ? -1 : 1) + options.length) % options.length;
      Object.assign(vim, defaultVimState(), { register: vim.register, marks: vim.marks, searchTerm: vim.searchTerm, lastAction: vim.lastAction });
      view.dispatch(state.tr.setSelection(entry(state.doc, options[index])).scrollIntoView());
      return true;
    }
    if (all.length === 1) return handle.call(plugin, view, event);
    nativeMotion = /^(Arrow(Left|Right|Up|Down)|Page(Up|Down)|Home|End)$/.test(event.key);
    if (!active.lines.length) return nativeMotion || (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1);
    handling = true;
    try { return handle.call(plugin, view, event); }
    finally { handling = false; }
  };

  plugin.spec.filterTransaction = (tr, state) => {
    if (!handling || !tr.docChanged) return true;
    const owner = selectedContext(contexts(state.doc), state.selection);
    if (selectedContext(contexts(tr.doc), tr.selection).from !== owner.from) return false;
    // Check each changed range in the original document, including multi-step operators.
    return tr.mapping.maps.every((map, i) => {
      const back = tr.mapping.slice(0, i).invert();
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
