import { Extension, Node as TiptapNode, type Command, type Editor, type Extensions } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as ProseMirrorNode, ResolvedPos } from '@tiptap/pm/model';
import { Plugin, TextSelection, type Transaction } from '@tiptap/pm/state';
import { Mapping } from '@tiptap/pm/transform';
import StarterKit from '@tiptap/starter-kit';
import UniqueID from '@tiptap/extension-unique-id';
import { TaskList, TaskItem } from '@tiptap/extension-list';
import Highlight from '@tiptap/extension-highlight';
import Subscript from '@tiptap/extension-subscript';
import Superscript from '@tiptap/extension-superscript';
import TextAlign from '@tiptap/extension-text-align';
import { TableKit } from '@tiptap/extension-table';
import { Color, TextStyle } from '@tiptap/extension-text-style';
import type { SchemaId } from './model.ts';
import { NotePanel, LocalImage, type ComponentOptions } from './note-components.ts';
import { DocumentOrder } from './document-editor.ts';
import { fixedParagraphIndent, SchemaPresentation } from './document-schema.ts';
import { InteractiveComponent } from './interactive-components.ts';
import { AssetClipboard } from './asset-clipboard.ts';
import { MathSource, MarkupPreview } from './markup-preview.ts';
import { NoteBackground } from './note-background.ts';

export const MAX_INDENT = 8;
export const INDENT_STEP_EM = 2;
export const indentationHint = (schema: SchemaId) =>
  'Alt+0–8 sets paragraph depth. Tab / Shift+Tab adjusts indentation or list nesting.' +
  (schema === 'outline' ? ' Outline headings stay aligned.' : '');

export function normalizeTextColor(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const color = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(color)) return `#${color.slice(1).split('').map(c => c + c).join('')}`.toLowerCase();
  const rgb = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i.exec(color);
  if (!rgb) return null;
  const channels = rgb.slice(1).map(Number);
  return channels.every(channel => channel <= 255)
    ? `#${channels.map(channel => channel.toString(16).padStart(2, '0')).join('')}` : null;
}

// List lifts can copy a wrapper whose original is outside UniqueID's changed range.
const DistinctBlockIds = Extension.create({
  name: 'distinctBlockIds',
  priority: 10,
  addProseMirrorPlugins() {
    return [new Plugin({
      appendTransaction(transactions, oldState, state) {
        if (!transactions.some(transaction => transaction.docChanged)) return null;
        const first = new Map<string, number>();
        const duplicates = new Map<string, number[]>();
        state.doc.descendants((node, pos) => {
          const id = node.attrs.id;
          if (typeof id !== 'string') return;
          const original = first.get(id);
          if (original === undefined) first.set(id, pos);
          else if (duplicates.has(id)) duplicates.get(id)!.push(pos);
          else duplicates.set(id, [original, pos]);
        });
        if (!duplicates.size) return null;

        // Prefer the surviving original even when a copy was inserted before it.
        const mapping = new Mapping();
        for (const transaction of transactions) mapping.appendMapping(transaction.mapping);
        const keep = new Map<string, number>();
        oldState.doc.descendants((node, pos) => {
          const id = node.attrs.id;
          if (!duplicates.has(id) || keep.has(id)) return;
          const mapped = mapping.mapResult(pos, 1);
          if (!mapped.deleted && state.doc.nodeAt(mapped.pos)?.attrs.id === id) keep.set(id, mapped.pos);
        });
        const repair = state.tr;
        for (const [id, positions] of duplicates) {
          const original = keep.get(id) ?? positions[0];
          for (const pos of positions) {
            if (pos !== original) repair.setNodeAttribute(pos, 'id', crypto.randomUUID());
          }
        }
        return repair;
      },
    })];
  },
});

// Imported rows and freely indented outlines keep a single stable block anchor.
const IndentGroup = TiptapNode.create({
  name: 'indentGroup',
  group: 'block',
  content: 'block+',
  addAttributes() {
    return { inset: { default: false, parseHTML: el => el.hasAttribute('data-inset'),
      renderHTML: attrs => attrs.inset ? { 'data-inset': '' } : {} } };
  },
  parseHTML: () => [{ tag: 'div[data-indent-group]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', { ...HTMLAttributes, 'data-indent-group': '' }, 0],
});

const BulletMarkers = Extension.create({
  name: 'bulletMarkers',
  addGlobalAttributes: () => [{
    types: ['bulletList'],
    attributes: {
      hideBullets: {
        default: false,
        parseHTML: element => element.getAttribute('data-hide-bullets') === 'true',
        renderHTML: attrs => attrs.hideBullets ? { 'data-hide-bullets': 'true' } : {},
      },
    },
  }],
});

const SafeColor = Color.extend({
  addGlobalAttributes() {
    return [{ types: ['textStyle'], attributes: { color: {
      default: null,
      parseHTML: element => normalizeTextColor(element.style.color),
      renderHTML: attributes => {
        const color = normalizeTextColor(attributes.color);
        return color ? { style: `color: ${color}` } : {};
      },
    } } }];
  },
  addCommands() {
    return {
      ...this.parent?.(),
      setColor: color => ({ chain }) => {
        const normalized = normalizeTextColor(color);
        return normalized ? chain().setMark('textStyle', { color: normalized }).run() : false;
      },
    };
  },
});

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    schemaIndentation: {
      indent: () => ReturnType;
      outdent: () => ReturnType;
      setParagraphIndent: (level: number) => ReturnType;
    };
  }
}

function nearestItem(position: ResolvedPos): { name: string; list: ProseMirrorNode } | null {
  for (let depth = position.depth; depth > 0; depth--) {
    const name = position.node(depth).type.name;
    if (name === 'listItem' || name === 'taskItem') return { name, list: position.node(depth - 1) };
  }
  return null;
}

function inSpecialBlock(position: ResolvedPos): boolean {
  for (let depth = position.depth; depth > 0; depth--) {
    if (['table', 'codeBlock'].includes(position.node(depth).type.name)) return true;
  }
  return false;
}

// Imported rows carry an inset on their group, independent of paragraph styles.
function insetDepths(pos: ResolvedPos): number[] {
  const depths: number[] = [];
  for (let depth = pos.depth - 1; depth > 0 && pos.node(depth).type.name === 'indentGroup'; depth--) {
    if (pos.node(depth).attrs.inset) depths.push(depth);
  }
  return depths;
}

export function paragraphIndent(pos: ResolvedPos) {
  return pos.parent.type.name === 'paragraph' ? pos.parent.attrs.indent + insetDepths(pos).length : undefined;
}

// Release one inherited level. Give it back to the other branches so they
// stay put. Only visit the siblings along this row's path, never the page.
function releaseInset(tr: Transaction, pos: ResolvedPos, depth: number) {
  tr.setNodeAttribute(pos.before(depth), 'inset', false);
  const others: { node: ProseMirrorNode; start: number }[] = [];
  for (let d = depth; d < pos.depth; d++) {
    pos.node(d).forEach((node, offset, index) => {
      if (index !== pos.index(d)) others.push({ node, start: pos.start(d) + offset });
    });
  }
  // Right to left keeps the original positions valid even if a sibling needs wrapping.
  for (const { node, start: at } of others.sort((a, b) => b.start - a.start)) {
    if (node.type.name === 'indentGroup' && !node.attrs.inset) {
      tr.setNodeAttribute(at, 'inset', true);
    } else if (node.type.name === 'paragraph' && node.attrs.indent < MAX_INDENT) {
      tr.setNodeAttribute(at, 'indent', node.attrs.indent + 1);
    } else {
      const range = tr.doc.resolve(at).blockRange(tr.doc.resolve(at + node.nodeSize))!;
      tr.wrap(range, [{type: tr.doc.type.schema.nodes.indentGroup, attrs: {id: crypto.randomUUID(), inset: true}}]);
    }
  }
}

// Commands only inspect the selected subtree. In particular, there is no
// document-wide normalization on ordinary typing or selection updates.
function changeIndent(delta: number, getSchemaId: () => SchemaId, level?: number): Command {
  return ({ state, tr, dispatch, commands, editor }) => {
    if (level !== undefined && (!Number.isInteger(level) || level < 0 || level > MAX_INDENT)) return false;
    const { selection } = state;
    if (inSpecialBlock(selection.$from) || inSpecialBlock(selection.$to)) return false;
    const fromItem = nearestItem(selection.$from);
    const toItem = nearestItem(selection.$to);
    if (fromItem || toItem) {
      // One operation must not partially format a selection crossing different
      // lists or crossing from a list into a free paragraph.
      if (level !== undefined || !fromItem || !toItem || fromItem.name !== toItem.name || fromItem.list !== toItem.list) return false;
      return delta > 0 ? commands.sinkListItem(fromItem.name) : commands.liftListItem(fromItem.name);
    }
    const outline = getSchemaId() === 'outline';
    const blocks: { node: ProseMirrorNode; position: number }[] = [];
    let unsupported = false;
    state.doc.nodesBetween(selection.from, selection.to, (node, position) => {
      if (['bulletList', 'orderedList', 'taskList', 'table', 'codeBlock'].includes(node.type.name) ||
          ((outline || level !== undefined) && node.type.name === 'heading')) {
        unsupported = true;
        return false;
      }
      if (node.type.name === 'paragraph' || node.type.name === 'heading') {
        blocks.push({ node, position });
        return false;
      }
      return true;
    });
    if (unsupported || blocks.length === 0) return false;
    if (blocks.some(block => block.node.type.name === 'paragraph') && fixedParagraphIndent(editor) !== undefined) return false;
    const mapFrom = tr.steps.length;
    let wrapped = false;
    for (const { position } of blocks) {
      const resolve = () => tr.doc.resolve(wrapped ? tr.mapping.slice(mapFrom).map(position + 1) : position + 1);
      let pos = resolve();
      const inherited = pos.parent.type.name === 'paragraph' ? insetDepths(pos) : [];
      const current = pos.parent.attrs.indent + inherited.length;
      const desired = level ?? (delta < 0 ? Math.max(0, current - 1) : Math.min(MAX_INDENT, current + 1));
      if (current === desired || (level === undefined && delta > 0 && current > MAX_INDENT)) continue;
      if (!dispatch) return true;
      while (inherited.length > desired) {
        releaseInset(tr, pos, inherited.shift()!);
        wrapped = true;
        pos = resolve();
      }
      const indent = desired - inherited.length;
      if (indent !== pos.parent.attrs.indent) tr.setNodeAttribute(pos.before(), 'indent', indent);
    }
    if (tr.steps.length === mapFrom) return false;
    // Linewise Vim selections include paragraph boundaries, which normal
    // text selection mapping otherwise collapses to the nearest caret.
    if (selection instanceof TextSelection && !selection.empty) {
      const mapping = tr.mapping.slice(mapFrom);
      tr.setSelection(TextSelection.create(tr.doc, mapping.map(selection.anchor), mapping.map(selection.head)));
    }
    return true;
  };
}

function focusOutsideEditor(editorElement: HTMLElement, backward: boolean): void {
  const focusables = Array.from(editorElement.ownerDocument.querySelectorAll<HTMLElement>(
    'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]',
  )).filter(element => !editorElement.contains(element) && !element.closest('[hidden], [inert]') && element.getClientRects().length > 0);
  const direction = backward ? Node.DOCUMENT_POSITION_PRECEDING : Node.DOCUMENT_POSITION_FOLLOWING;
  const candidates = focusables.filter(element => Boolean(editorElement.compareDocumentPosition(element) & direction));
  const target = backward ? candidates.at(-1) ?? focusables.at(-1) : candidates[0] ?? focusables[0];
  editorElement.blur();
  target?.focus();
}

function freeParagraph(editor: Editor) {
  const { empty, $from } = editor.state.selection;
  return empty && $from.parent.type.name === 'paragraph' &&
    ['doc', 'notePanel', 'indentGroup'].includes($from.node(-1).type.name) &&
    !nearestItem($from) && !inSpecialBlock($from) && fixedParagraphIndent(editor) === undefined;
}

export function indentOnEnter(editor: Editor, openBelow = false) {
  if (!freeParagraph(editor)) return false;
  const { state, view } = editor;
  const $from = openBelow ? state.doc.resolve(state.selection.$from.end()) : state.selection.$from;
  const { attrs, content, type } = $from.parent;
  if (!content.size) {
    if (paragraphIndent($from)! > 0) return editor.commands.outdent();
    if (!openBelow) return false;
    view.dispatch(state.tr);
    return true;
  }
  // Inserting a blank above an existing line must not move its text to a deeper level.
  if (!$from.parentOffset) return false;
  const tr = closeHistory(state.tr);
  if (openBelow) tr.setSelection(TextSelection.create(state.doc, $from.pos));
  // A direct child of the document or a layout panel is one saved content
  // object. Keep its ID and layout slot, even in a row or grid. Subsequent
  // splits stay flat in this same group, including in imported Logseq rows.
  if ($from.node(-1).type.name !== 'indentGroup') {
    const range = $from.blockRange();
    if (!range) return false;
    tr.wrap(range, [{ type: state.schema.nodes.indentGroup, attrs: { id: attrs.id ?? crypto.randomUUID() } }]);
    tr.setNodeAttribute(tr.selection.$from.before(), 'id', crypto.randomUUID());
  }
  tr.split(tr.selection.from, 1, [{ type, attrs: {
    ...attrs, id: crypto.randomUUID(), indent: attrs.indent + (paragraphIndent($from)! < MAX_INDENT ? 1 : 0),
  } }]);
  const marks = state.storedMarks ?? $from.marks();
  tr.ensureMarks(marks.filter(mark => editor.extensionManager.splittableMarks.includes(mark.type.name)));
  view.dispatch(tr.scrollIntoView());
  return true;
}

export const SchemaIndentation = Extension.create<{
  getSchemaId: () => SchemaId;
  deepenOnEnter: () => boolean;
}, { leaveOnTab: boolean }>({
  name: 'schemaIndentation',
  priority: 1100,
  addOptions: () => ({ getSchemaId: () => 'default', deepenOnEnter: () => true }),
  addStorage: () => ({ leaveOnTab: false }),
  addProseMirrorPlugins() {
    const reset = () => { this.storage.leaveOnTab = false; return false; };
    return [new Plugin({ props: { handleDOMEvents: {
      keydown: (view, event) => {
        if (event.key !== 'Tab' && event.key !== 'Shift') reset();
        // Leave AltGr, IME input and Windows numeric-keypad character codes alone.
        if (view.editable && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
            !event.isComposing && !view.composing && /^Digit[0-8]$/.test(event.code)) {
          event.preventDefault();
          if (!event.repeat) this.editor.commands.setParagraphIndent(Number(event.code.at(-1)));
          return true;
        }
        return false;
      },
      pointerdown: reset, blur: reset, beforeinput: reset,
    } } })];
  },
  addGlobalAttributes() {
    return [{ types: ['paragraph', 'heading'], attributes: { indent: {
      default: 0,
      parseHTML: element => {
        const value = Number(element.getAttribute('data-indent') ?? 0);
        return Number.isInteger(value) && value >= 0 && value <= MAX_INDENT ? value : 0;
      },
      renderHTML: attributes => {
        const indent = attributes.indent;
        return Number.isInteger(indent) && indent > 0 && indent <= MAX_INDENT
          ? { 'data-indent': indent, style: `margin-inline-start: ${indent * INDENT_STEP_EM}em` } : {};
      },
    } } }];
  },
  addCommands() {
    return {
      indent: () => changeIndent(1, this.options.getSchemaId),
      outdent: () => changeIndent(-1, this.options.getSchemaId),
      setParagraphIndent: level => changeIndent(0, this.options.getSchemaId, level),
    };
  },
  addKeyboardShortcuts() {
    const tab = (backward: boolean): boolean => {
      if (this.storage.leaveOnTab) {
        this.storage.leaveOnTab = false;
        focusOutsideEditor(this.editor.view.dom, backward);
        return true;
      }
      if (inSpecialBlock(this.editor.state.selection.$from)) return false;
      // Consume Tab in supported contexts even at nesting/indent limits, so it
      // never falls through to a conflicting list shortcut. Escape releases it.
      if (backward) this.editor.commands.outdent();
      else this.editor.commands.indent();
      return true;
    };
    return {
      Enter: () => this.options.deepenOnEnter() && indentOnEnter(this.editor),
      Backspace: () => {
        const { $from } = this.editor.state.selection;
        return !$from.parentOffset && freeParagraph(this.editor)
          && this.editor.commands.outdent();
      },
      Tab: () => tab(false),
      'Shift-Tab': () => tab(true),
      Escape: () => { this.storage.leaveOnTab = true; return true; },
      'Mod-]': () => this.editor.commands.indent(),
      'Mod-[': () => this.editor.commands.outdent(),
    };
  },
});

export function createEditorExtensions(getSchemaId: () => SchemaId = () => 'default', componentOptions: ComponentOptions = {},
  deepenOnEnter: () => boolean = () => true): Extensions {
  return [
    StarterKit.configure({
      trailingNode: false,
      codeBlock: { enableTabIndentation: true },
      link: { openOnClick: false, autolink: false, protocols: ['noted'], HTMLAttributes: { target: null, rel: null } },
    }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Highlight.configure({ multicolor: false }),
    Subscript,
    Superscript,
    TextAlign.configure({ types: ['paragraph', 'heading'] }),
    TextStyle,
    SafeColor,
    TableKit.configure({ table: { resizable: false } }),
    SchemaIndentation.configure({ getSchemaId, deepenOnEnter }),
    DocumentOrder,
    SchemaPresentation,
    NoteBackground,
    MathSource,
    MarkupPreview,
    NotePanel,
    LocalImage.configure(componentOptions),
    InteractiveComponent.configure(componentOptions),
    AssetClipboard.configure(componentOptions),
    IndentGroup,
    BulletMarkers,
    DistinctBlockIds,
    UniqueID.configure({ types: ['indentGroup', 'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem', 'blockquote', 'codeBlock', 'horizontalRule', 'taskList', 'taskItem', 'table', 'tableRow', 'tableCell', 'tableHeader', 'notePanel', 'localImage', 'interactiveComponent'] }),
  ];
}
