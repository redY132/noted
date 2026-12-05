import { Extension, Mark } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Plugin, PluginKey, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import katex from 'katex';
import { editEquation, type MathTarget } from './live-math.ts';
import type { EditorView } from '@tiptap/pm/view';
import { parseFragment, type DefaultTreeAdapterTypes as HTML } from 'parse5';

export const MathSource = Mark.create({
  name: 'mathSource',
  inclusive: false,
  parseHTML: () => [{ tag: 'span[data-noted-math]' }],
  renderHTML: () => ['span', { 'data-noted-math': '' }, 0],
});

const tags = new Set(('b strong i em u s del ins mark small sub sup kbd code br wbr span p div ' +
  'blockquote pre h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table thead tbody tfoot tr th td caption hr').split(' '));
const voidTags = new Set(['br', 'hr', 'wbr']);
type Preview = { from: number; to: number; kind: 'inline' | 'display' | 'html'; source: string };

function safeTree(node: HTML.ChildNode, depth = 0): boolean {
  if ('value' in node) return true;
  return depth < 48 && 'tagName' in node && tags.has(node.tagName) &&
    node.namespaceURI === 'http://www.w3.org/1999/xhtml' && node.attrs.length === 0 &&
    node.childNodes.every(child => safeTree(child, depth + 1));
}

function copyTree(node: HTML.ChildNode, doc: Document): Node {
  if ('value' in node) return doc.createTextNode(node.value);
  if (!('tagName' in node)) return doc.createTextNode('');
  const element = doc.createElement(node.tagName);
  element.append(...node.childNodes.map(child => copyTree(child, doc)));
  return element;
}

function formulas(text: string, offset: number): Preview[] {
  const result: Preview[] = [];
  let start = -1, delimiter = '';
  const tokens = /\\[\s\S]|\$|\n/g;
  for (let token; (token = tokens.exec(text));) {
    const i = token.index;
    if (token[0].startsWith('\\')) continue;
    if (token[0] === '\n') {
      if (delimiter === '$') start = -1;
      continue;
    }
    const double = text[i + 1] === '$';
    if (start >= 0 && (delimiter === '$$' ? double :
        !/\s/.test(text[i - 1]) && !/\d/.test(text[i + 1] ?? ''))) {
      if (i > start + delimiter.length) result.push({ from: offset + start, to: offset + i + delimiter.length,
        kind: delimiter === '$$' ? 'display' : 'inline', source: text.slice(start + delimiter.length, i) });
      if (delimiter === '$$') tokens.lastIndex++;
      start = -1;
    } else if ((start < 0 || delimiter === '$') && (double || /\S/.test(text[i + 1] ?? ''))) {
      start = i;
      delimiter = double ? '$$' : '$';
      if (double) tokens.lastIndex++;
    }
  }
  return result;
}

function inlinePreviews(text: string): Preview[] {
  if (!/<[a-z]/i.test(text)) return formulas(text, 0);
  const nodes = parseFragment(text, { sourceCodeLocationInfo: true }).childNodes;
  const results: Preview[] = [];
  let offset = 0;
  for (const node of nodes) {
    if (!('tagName' in node)) continue;
    const location = node.sourceCodeLocation;
    if (!location?.startTag) continue;
    results.push(...formulas(text.slice(offset, location.startOffset), offset));
    offset = location.endOffset;
    if ((location.endTag || voidTags.has(node.tagName)) && safeTree(node)) {
      results.push({ from: location.startOffset, to: offset, kind: 'html', source: text.slice(location.startOffset, offset) });
    }
  }
  return results.concat(formulas(text.slice(offset), offset));
}

function previews(node: PMNode): Preview[] {
  const source = node.textContent;
  if (!source || source.length > 64_000) return [];
  if (node.type.name === 'codeBlock') {
    if (node.attrs.language === 'math') {
      const trimmed = source.trim();
      const formula = trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length >= 4
        ? trimmed.slice(2, -2) : source;
      return [{ from: 0, to: source.length, kind: 'display', source: formula }];
    }
    if (node.attrs.language === 'noted-html') {
      const fragment = parseFragment(source);
      if (fragment.childNodes.some(n => 'tagName' in n) && fragment.childNodes.every(n => safeTree(n))) {
        return [{ from: 0, to: source.length, kind: 'html', source }];
      }
    }
    return [];
  }
  const result: Preview[] = [];
  node.forEach((child, offset) => {
    if (!child.isText || child.marks.some(m => m.type.name === 'code' || m.type.name === 'link')) return;
    const text = child.text!;
    if (child.marks.some(m => m.type.name === 'mathSource')) {
      // Adjacent imported formulas may share a ProseMirror mark.
      for (const match of formulas(text, offset)) result.push(match);
    } else {
      for (const match of inlinePreviews(text)) result.push({ ...match, from: offset + match.from, to: offset + match.to });
    }
  });
  return result;
}

export function openEquation(view: EditorView, triggerFrom?: number): boolean {
  const { $from, $to, from, to } = view.state.selection;
  if (!$from.parent.isTextblock || !$from.sameParent($to) || !view.editable) return false;
  const block = $from.parent.type.name === 'codeBlock';
  if (block && $from.parent.attrs.language !== 'math') return false;
  const start = $from.start();
  const existing = previews($from.parent).find(match => match.kind !== 'html' &&
    start + match.from <= from && to <= start + match.to);
  if (existing) return editEquation(view, { from: start + existing.from, to: start + existing.to,
    latex: existing.source, display: existing.kind === 'display', block });
  if ($from.marks().some(mark => ['code', 'link'].includes(mark.type.name))) return false;
  if (from !== to) return false;
  const target: MathTarget = { from: triggerFrom ?? from, to, latex: '', display: block || triggerFrom !== undefined, block };
  return editEquation(view, target);
}

const key = new PluginKey<DecorationSet>('markupPreview');

export const MarkupPreview = Extension.create({
  name: 'markupPreview',
  addKeyboardShortcuts() { return { 'Mod-Shift-m': () => openEquation(this.editor.view) }; },
  addProseMirrorPlugins() {
    const cache = new WeakMap<PMNode, Preview[]>();
    function decorate(doc: PMNode) {
      const decorations: Decoration[] = [];
      doc.descendants((node, pos) => {
        if (!node.isTextblock) return;
        let matches = cache.get(node);
        if (!matches) { matches = previews(node); cache.set(node, matches); }
        for (const match of matches) {
          const from = pos + 1 + match.from, to = pos + 1 + match.to;
          decorations.push(Decoration.inline(from, to, { class: 'noted-markup-source' }));
          decorations.push(Decoration.widget(from, (view, getPos) => {
            const doc = view.dom.ownerDocument;
            const preview = doc.createElement('span');
            preview.className = 'noted-markup-preview';
            preview.title = 'Edit source';
            if (match.kind === 'html') {
              const fragment = parseFragment(match.source);
              if (fragment.childNodes.every(n => safeTree(n))) preview.append(...fragment.childNodes.map(n => copyTree(n, doc)));
              else preview.textContent = match.source;
            } else {
              try {
                katex.render(match.source, preview, { displayMode: match.kind === 'display', trust: false,
                  strict: 'ignore', maxSize: 20, maxExpand: 500, throwOnError: true });
              } catch { preview.textContent = node.textContent.slice(match.from, match.to); }
            }
            preview.addEventListener('mousedown', event => {
              const position = getPos();
              if (!view.editable || position === undefined) return;
              event.preventDefault();
              if (match.kind !== 'html') {
                editEquation(view, { from: position, to: position + match.to - match.from, latex: match.source,
                  display: match.kind === 'display', block: node.type.name === 'codeBlock' });
                return;
              }
              view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, position)));
              view.focus();
            });
            return preview;
          }, { side: -1, key: JSON.stringify([match.kind, match.source]), ignoreSelection: true }));
        }
        return false;
      });
      return DecorationSet.create(doc, decorations);
    }
    return [new Plugin<DecorationSet>({
      key,
      state: { init: (_, state) => decorate(state.doc),
        apply: (transaction, previous) => transaction.docChanged ? decorate(transaction.doc) : previous },
      props: { handleTextInput(view, from, to, text) {
        if (text !== '$' || from !== to || view.composing) return false;
        const before = view.state.doc.resolve(from);
        if (before.parent.type.name === 'codeBlock') return false;
        const prefix = before.parent.textBetween(0, before.parentOffset);
        if (!prefix.endsWith('$') || prefix.endsWith('$$')) return false;
        const escapes = prefix.slice(0, -1).match(/\\+$/)?.[0].length ?? 0;
        if (escapes % 2) return false;
        return openEquation(view, from - 1);
      }, decorations(state) {
        const set = key.getState(state);
        const { $head } = state.selection;
        if (!set || !$head.depth || !$head.parent.isTextblock) return set;
        return set.add(state.doc, [Decoration.node($head.before(), $head.after(), { class: 'noted-markup-editing' })]);
      } },
    })];
  },
});
