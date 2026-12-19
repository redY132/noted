import test from 'node:test';
import { documentFromEditor, documentToEditor } from './document-model.ts';
import assert from 'node:assert/strict';
import { bindSchemaRegistry, SchemaRegistry } from './document-schema.ts';
import { JSDOM } from 'jsdom';
import { Editor, type JSONContent } from '@tiptap/core';
import { createEditorExtensions, MAX_INDENT, normalizeTextColor, paragraphIndent } from './editor-extensions.ts';
import type { SchemaId } from './model.ts';

const dom = new JSDOM('<!doctype html><html><body></body></html>', { pretendToBeVisual: true, url: 'http://localhost/' });
Object.defineProperties(globalThis, {
  window: { value: dom.window, configurable: true },
  document: { value: dom.window.document, configurable: true },
  navigator: { value: dom.window.navigator, configurable: true },
  Node: { value: dom.window.Node, configurable: true },
  HTMLElement: { value: dom.window.HTMLElement, configurable: true },
  Element: { value: dom.window.Element, configurable: true },
  MutationObserver: { value: dom.window.MutationObserver, configurable: true },
  getComputedStyle: { value: dom.window.getComputedStyle.bind(dom.window), configurable: true },
  requestAnimationFrame: { value: dom.window.requestAnimationFrame.bind(dom.window), configurable: true },
  cancelAnimationFrame: { value: dom.window.cancelAnimationFrame.bind(dom.window), configurable: true },
});

const p = (text: string, id = text): JSONContent => ({ type: 'paragraph', attrs: { id }, content: [{ type: 'text', text }] });
const item = (text: string, task = false): JSONContent => ({ type: task ? 'taskItem' : 'listItem', attrs: { id: `item-${text}`, ...(task ? { checked: false } : {}) }, content: [p(text)] });
function makeEditor(content: JSONContent[], getSchemaId: () => SchemaId = () => 'default') {
  const element = document.createElement('div');
  document.body.append(element);
  return new Editor({ element, extensions: createEditorExtensions(getSchemaId), content: { type: 'doc', content } });
}
function json(editor: Editor): JSONContent { return editor.getJSON() as JSONContent; }
function at(editor: Editor, text: string): number {
  let found = -1;
  editor.state.doc.descendants((node, position) => { if (node.isText && node.text === text) found = position; });
  assert.notEqual(found, -1, `text exists: ${text}`);
  return found;
}

test('math and static HTML preview retain editable source through save and reopen', () => {
  const html = '<div><b>Lab</b><br><sub>2</sub></div>';
  const source = 'Inline $x^2$, $$a+b$$, $z$ and <sup>2</sup>.';
  const editor = makeEditor([p(source), { type: 'codeBlock', attrs: { id: 'html', language: 'noted-html' },
    content: [{ type: 'text', text: html }] }]);
  try {
    const dom = editor.view.dom;
    assert.equal(dom.querySelectorAll('.noted-markup-preview .katex').length, 3);
    assert.equal(dom.querySelector('.noted-markup-preview .katex-display') !== null, true);
    assert.equal(dom.querySelector('.noted-markup-preview b')?.textContent, 'Lab');
    assert.equal(dom.querySelector('.noted-markup-preview sup')?.textContent, '2');
    assert.equal(json(editor).content?.[0].content?.[0].text, source);
    const reopened = makeEditor(editor.getJSON().content!);
    try {
      assert.equal(reopened.view.dom.querySelectorAll('.katex').length, 3);
      const target = reopened.view.dom.querySelector('.noted-markup-preview b')!;
      target.dispatchEvent(new window.MouseEvent('mousedown', { bubbles: true, cancelable: true }));
      assert.equal(reopened.state.selection.$head.parent.textContent, html);
      assert.ok(reopened.view.dom.querySelector('pre.noted-markup-editing'));
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('code samples, prices and unsupported HTML remain source text', () => {
  const source = 'Prices $5 and $10, <img src="https://example.invalid/x"> and <span onclick="x()">sample</span>.';
  const editor = makeEditor([p(source), { type: 'paragraph', content: [{ type: 'text', text: '$code$', marks: [{ type: 'code' }] }] },
    { type: 'codeBlock', attrs: { language: 'html' }, content: [{ type: 'text', text: '<b>example</b>' }] }]);
  try {
    assert.equal(editor.view.dom.querySelector('.noted-markup-preview, img, [onclick]'), null);
    assert.ok(editor.view.dom.textContent?.includes(source));
  } finally { editor.destroy(); }
});

function key(editor: Editor, value: string, shiftKey = false) {
  const event = new dom.window.KeyboardEvent('keydown', { key: value, code: value, bubbles: true, cancelable: true, shiftKey });
  editor.view.dom.dispatchEvent(event);
  return event;
}

test('free indent edits all selected blocks, honors bounds, preserves words and IDs, and can undo', () => {
  const editor = makeEditor([p('One'), { type: 'heading', attrs: { id: 'heading', level: 2 }, content: [{ type: 'text', text: 'Two' }] }, p('Three')]);
  try {
    editor.commands.setTextSelection({ from: at(editor, 'One'), to: at(editor, 'Two') + 3 });
    const before = json(editor);
    assert.equal(editor.can().indent(), true);
    assert.deepEqual(json(editor), before, 'capability checks never modify content');
    assert.equal(editor.commands.indent(), true);
    assert.deepEqual(json(editor).content!.map(node => node.attrs!.indent), [1, 1, 0]);
    assert.equal(editor.state.doc.textContent, 'OneTwoThree');
    assert.deepEqual(json(editor).content!.map(node => node.attrs!.id), ['One', 'heading', 'Three']);
    assert.equal(editor.commands.undo(), true);
    assert.deepEqual(json(editor), before);
    for (let index = 0; index < MAX_INDENT; index++) editor.commands.indent();
    assert.equal(editor.can().indent(), false);
    assert.deepEqual(json(editor).content!.map(node => node.attrs!.indent), [MAX_INDENT, MAX_INDENT, 0]);
    editor.commands.outdent();
    assert.deepEqual(json(editor).content!.map(node => node.attrs!.indent), [MAX_INDENT - 1, MAX_INDENT - 1, 0]);
  } finally { editor.destroy(); }
});

test('schema changes take effect immediately without rewriting existing content', () => {
  let schema: SchemaId = 'default';
  const editor = makeEditor([p('Keep my words')], () => schema);
  try {
    editor.commands.indent();
    const before = json(editor);
    schema = 'outline';
    assert.equal(editor.can().indent(), true);
    assert.equal(editor.commands.indent(), true);
    assert.equal(editor.commands.outdent(), true);
    assert.deepEqual(json(editor), before);
    schema = 'compact';
    assert.equal(editor.commands.outdent(), true);
    assert.equal(json(editor).content![0].attrs!.indent, 0);
  } finally { editor.destroy(); }
});

for (const task of [false, true]) {
  test(`${task ? 'task' : 'ordinary'} lists nest structurally and outdent in Outline`, () => {
    const listType = task ? 'taskList' : 'bulletList';
    const editor = makeEditor([{ type: listType, attrs: { id: 'root-list' }, content: [item('Parent', task), item('Child', task), item('Sibling', task)] }], () => 'outline');
    try {
      editor.commands.setTextSelection({ from: at(editor, 'Child'), to: at(editor, 'Sibling') + 7 });
      assert.equal(editor.commands.indent(), true);
      const list = json(editor).content![0];
      assert.equal(list.content!.length, 1);
      assert.equal(list.content![0].content![1].type, listType);
      assert.deepEqual(list.content![0].content![1].content!.map(node => node.attrs!.id), ['item-Child', 'item-Sibling']);
      assert.equal(editor.state.doc.textContent, 'ParentChildSibling');
      assert.equal(editor.commands.outdent(), true);
      assert.deepEqual(json(editor).content![0].content!.map(node => node.attrs!.id), ['item-Parent', 'item-Child', 'item-Sibling']);
      editor.commands.setTextSelection(at(editor, 'Parent'));
      assert.equal(editor.can().indent(), false, 'first item has no preceding parent');
      const before = json(editor);
      assert.equal(key(editor, 'Tab').defaultPrevented, true);
      assert.deepEqual(json(editor), before);
    } finally { editor.destroy(); }
  });
}

test('mixed free/list selections fail atomically and nested task lists use their nearest item type', () => {
  const nested: JSONContent = { type: 'bulletList', content: [{ ...item('Outer'), content: [p('Outer'), { type: 'taskList', content: [item('Task A', true), item('Task B', true)] }] }] };
  const editor = makeEditor([p('Free'), nested]);
  try {
    editor.commands.setTextSelection({ from: at(editor, 'Free'), to: at(editor, 'Task B') + 6 });
    const before = json(editor);
    assert.equal(editor.commands.indent(), false);
    assert.deepEqual(json(editor), before);
    editor.commands.setTextSelection(at(editor, 'Task B'));
    assert.equal(editor.commands.indent(), true);
    const nestedTask = json(editor).content![1].content![0].content![1];
    assert.equal(nestedTask.content!.length, 1);
    assert.equal(nestedTask.content![0].content![1].type, 'taskList');
    assert.equal(nestedTask.content![0].content![1].content![0].attrs!.id, 'item-Task B');
  } finally { editor.destroy(); }
});

test('Tab preserves table navigation and code indentation; Escape then Tab moves focus out', () => {
  const cell = (text: string): JSONContent => ({ type: 'tableCell', content: [p(text)] });
  const editor = makeEditor([{ type: 'table', content: [{ type: 'tableRow', content: [cell('Left'), cell('Right')] }] }, { type: 'codeBlock', content: [{ type: 'text', text: 'code' }] }]);
  const after = document.createElement('button');
  after.textContent = 'After editor';
  after.getClientRects = () => [new dom.window.DOMRect(0, 0, 20, 20)] as unknown as DOMRectList;
  document.body.append(after);
  try {
    editor.commands.setTextSelection(at(editor, 'Left'));
    assert.equal(editor.can().indent(), false);
    key(editor, 'Tab');
    assert.equal(editor.state.selection.$from.parent.textContent, 'Right');
    editor.commands.setTextSelection(at(editor, 'code'));
    key(editor, 'Tab');
    assert.equal(editor.state.selection.$from.parent.textContent, '    code');
    key(editor, 'Escape');
    key(editor, 'Tab');
    assert.equal(document.activeElement, after);
  } finally { editor.destroy(); after.remove(); }
});

test('new marks, tables and attributes survive JSON reload; unsafe pasted styles are ignored', () => {
  const editor = makeEditor([p('Formatted')]);
  let reopened: Editor | undefined;
  try {
    editor.commands.setTextSelection({ from: at(editor, 'Formatted'), to: at(editor, 'Formatted') + 9 });
    editor.chain().toggleUnderline().toggleHighlight().toggleSuperscript().setColor('#aabbcc').setTextAlign('center').indent().run();
    assert.equal(editor.commands.setColor('url(https://example.org/track)'), false);
    const saved = json(editor);
    reopened = makeEditor(saved.content!);
    assert.deepEqual(json(reopened), saved);
    assert.equal(json(reopened).content![0].attrs!.textAlign, 'center');
    assert.deepEqual(json(reopened).content![0].content![0].marks!.map(mark => mark.type).sort(), ['highlight', 'superscript', 'textStyle', 'underline']);
    editor.commands.setContent('<p data-indent="99" style="color: red">Words</p><p data-indent="3"><span style="color: rgb(1, 2, 255)">More</span></p>');
    assert.equal(json(editor).content![0].attrs!.indent, 0);
    assert.equal(json(editor).content![1].attrs!.indent, 3);
    assert.equal(json(editor).content![1].content![0].marks![0].attrs!.color, '#0102ff');
    assert.equal(normalizeTextColor('rgb(256, 0, 1)'), null);
  } finally { editor.destroy(); reopened?.destroy(); }
});

test('block-link navigation preserves document and the next Undo restores the preceding edit',async()=>{
 const {focusBlock,currentBlockId}=await import('./block-links.ts');const editor=makeEditor([p('First','first'),p('Second','second')]);editor.setOptions({editorProps:{handleScrollToSelection:()=>true}}); // jsdom has no layout; native smoke verifies scrolling.

 try{editor.commands.setTextSelection(2);editor.commands.insertContent('X');const before=editor.getJSON();assert.equal(focusBlock(editor,'second'),true);assert.equal(currentBlockId(editor),'second');assert.deepEqual(editor.getJSON(),before);assert.equal(focusBlock(editor,'missing'),false);assert.deepEqual(editor.getJSON(),before);assert.equal(editor.commands.undo(),true);assert.equal(editor.getText(),'First\n\nSecond');}finally{editor.destroy();}
});

test('imported backgrounds render locally, survive editor roundtrip and reject arbitrary CSS', () => {
  const editor = makeEditor([{ type: 'paragraph', attrs: { id: 'imported', noteBackground: 'blue' }, content: [{ type: 'text', text: 'Synthetic highlighted block' }] }]);
  try {
    assert.equal(editor.getJSON().content![0].attrs!.noteBackground, 'blue');
    const block = editor.view.dom.querySelector('[data-note-background="blue"]') as HTMLElement;
    assert.ok(block); assert.equal(block.style.backgroundColor, 'rgb(208, 231, 255)');
    assert.equal(block.style.getPropertyValue('--accent-text'), '#17202a');
    editor.commands.setContent(editor.getHTML());
    assert.equal(editor.getJSON().content![0].attrs!.noteBackground, 'blue');
    editor.commands.setContent('<p data-note-background="url(https://invalid.test/CANARY)">Inert</p>');
    assert.equal(editor.getJSON().content![0].attrs!.noteBackground, null);
    assert.equal(editor.view.dom.querySelector('[data-note-background]'), null);
  } finally { editor.destroy(); }
});

test('lifting the middle item of an imported list keeps both fragments independently saveable', () => {
  const editor = makeEditor([{ type: 'bulletList', attrs: { id: 'page-imported' }, content: [item('one'), item('two'), item('three')] }]);
  try {
    editor.commands.setTextSelection(at(editor, 'two'));
    assert.ok(editor.commands.liftListItem('listItem'));
    const saved = documentFromEditor(editor.getJSON(), 'test-note');
    const reopened = documentToEditor(saved);
    const lists = reopened.content!.filter(node => node.type === 'bulletList');
    assert.equal(lists.length, 2);
    assert.equal(lists[0].attrs?.id, 'page-imported');
    assert.notEqual(lists[0].attrs?.id, lists[1].attrs?.id);
    assert.equal(lists[0].content![0].content![0].content![0].text, 'one');
    assert.equal(lists[1].content![0].content![0].content![0].text, 'three');
    assert.deepEqual(documentFromEditor(reopened, 'test-note').readingOrder, saved.readingOrder);
  } finally { editor.destroy(); }
});

test('Enter keeps one saved object and its block link through splits, indentation, undo and redo', async () => {
  const { focusBlock } = await import('./block-links.ts');
  const editor = makeEditor([p('Parent', 'stable'), p('Next', 'next')]);
  try {
    editor.commands.setTextSelection(at(editor, 'Parent') + 6);
    const before = json(editor);
    key(editor, 'Enter');
    const split = json(editor);
    assert.equal(split.content![0].type, 'indentGroup');
    assert.equal(split.content![0].attrs!.id, 'stable');
    assert.deepEqual(split.content![0].content!.map(node => node.attrs!.indent), [0, 1]);
    assert.equal(editor.state.selection.$from.parent.attrs.indent, 1);
    assert.ok(editor.commands.undo());
    assert.deepEqual(json(editor), before);
    assert.ok(editor.commands.redo());
    assert.deepEqual(json(editor), split);
    editor.commands.insertContent('Detail');
    key(editor, 'Enter');
    key(editor, 'Tab');
    assert.equal(editor.state.selection.$from.parent.attrs.indent, 3);
    key(editor, 'Enter');
    key(editor, 'Backspace');
    assert.equal(editor.state.selection.$from.parent.attrs.indent, 1);
    editor.commands.insertContent('Sibling');
    const saved = documentFromEditor(json(editor), 'fixture');
    assert.deepEqual(saved.readingOrder, ['stable', 'next']);
    const children = documentToEditor(saved).content![0].content!;
    assert.deepEqual(children.map(n => n.attrs!.indent), [0, 1, 1]);
    assert.deepEqual(children.map(n => n.content?.[0].text), ['Parent', 'Detail', 'Sibling']);
    editor.setOptions({editorProps:{handleScrollToSelection:()=>true}});
    assert.equal(focusBlock(editor,'stable'),true);
    assert.equal(editor.state.selection.$head.parent.textContent,'Parent');
    assert.equal(editor.state.selection.empty,true);
  } finally { editor.destroy(); }
});

test('splitting formatted text in a grid preserves the slot, styles, inline link and indent bound', () => {
  const original = { type: 'paragraph', attrs: {id:'source', indent:MAX_INDENT, textAlign:'right'},
    content: [{type:'text', text:'one', marks:[{type:'bold'}]},
      {type:'text', text:'two', marks:[{type:'link', attrs:{href:'noted://note/other'}}]}] };
  const editor = makeEditor([{type:'notePanel',attrs:{id:'cell',layoutKind:'grid'},content:[original,p('Neighbour')]}]);
  try {
    editor.commands.setTextSelection(at(editor, 'two'));
    key(editor,'Enter');
    const saved = documentFromEditor(json(editor),'fixture');
    assert.deepEqual(saved.readingOrder,['source','Neighbour']);
    const panel = documentToEditor(saved).content![0];
    assert.equal(panel.content!.length,2);
    const [first, second] = panel.content![0].content!;
    assert.equal(first.content![0].marks![0].type,'bold');
    assert.equal(second.content![0].marks![0].attrs!.href,'noted://note/other');
    assert.equal(second.attrs!.indent,MAX_INDENT);
    assert.equal(second.attrs!.textAlign,'right');
    key(editor,'Backspace');
    assert.equal(editor.state.selection.$from.parent.attrs.indent, MAX_INDENT - 1);
    assert.equal(editor.state.doc.textContent,'onetwoNeighbour');
  } finally { editor.destroy(); }
});

test('Enter respects regular editing, explicit fixed indentation, lists, hard breaks, headings and code', () => {
  const editor = makeEditor([p('Normal'),{type:'bulletList',content:[item('Milk')]},
    {type:'heading',attrs:{level:2},content:[{type:'text',text:'Title'}]},
    {type:'codeBlock',content:[{type:'text',text:'code'}]}]);
  try {
    const end = (s:string) => editor.commands.setTextSelection(at(editor,s)+s.length);
    end('code'); key(editor,'Enter');
    assert.equal(editor.state.selection.$from.parent.textContent,'code\n');
    end('Title'); key(editor,'Enter');
    assert.equal(editor.state.selection.$from.parent.attrs.indent,0);
    end('Milk'); key(editor,'Enter');
    assert.equal(editor.state.selection.$from.node(-1).type.name,'listItem');
    end('Normal'); key(editor,'Enter',true);
    assert.equal(editor.state.selection.$from.nodeBefore?.type.name,'hardBreak');
    bindSchemaRegistry(editor,new SchemaRegistry());
    editor.view.dispatch(editor.state.tr.setDocAttribute('schemaReference',{id:'default',version:1})
      .setDocAttribute('schemaPolicy',{mode:'automatic',enabledRules:['indent']}));
    key(editor,'Enter');
    assert.equal(editor.state.selection.$from.parent.attrs.indent,0);
    assert.equal(editor.state.doc.firstChild!.type.name,'paragraph');
  } finally { editor.destroy(); }
});

test('Tab still indents after Escape followed by further editing', () => {
  const editor = makeEditor([p('Resume')]);
  try {
    key(editor, 'Escape'); key(editor, 'ArrowRight'); key(editor, 'Tab');
    assert.equal(editor.state.selection.$from.parent.attrs.indent,1);
    key(editor, 'Escape'); editor.view.dom.dispatchEvent(new dom.window.Event('pointerdown'));
    key(editor, 'Tab',true);
    assert.equal(editor.state.selection.$from.parent.attrs.indent,0);
  } finally { editor.destroy(); }
});

test('Enter in an Outline import indents the new paragraph and survives reopening', () => {
  const row = {type:'indentGroup',attrs:{id:'import-row',inset:true},content:[p('Parent')]};
  const editor = makeEditor([row], () => 'outline');
  try {
    editor.commands.setTextSelection(at(editor, 'Parent') + 'Parent'.length);
    key(editor, 'Enter');
    assert.equal(editor.state.selection.$from.parent.attrs.indent, 1);
    editor.commands.insertContent('Child');
    const saved = documentFromEditor(editor.getJSON(), 'fixture');
    const reopened = makeEditor(documentToEditor(saved).content!, () => 'outline');
    try {
      const group = json(reopened).content![0];
      assert.equal(group.attrs!.id, 'import-row');
      assert.equal(group.content![0].attrs!.indent, 0);
      assert.equal(group.content![1].attrs!.indent, 1);
      reopened.commands.setTextSelection(at(reopened, 'Child'));
      key(reopened, 'Tab', true);
      assert.equal(json(reopened).content![0].content![1].attrs!.indent, 0);
      assert.equal(reopened.state.doc.textContent, 'ParentChild');
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});

test('setting an exact level is bounded, undoable and does not restructure a real list', () => {
  const editor = makeEditor([p('One'),{...p('Two'),attrs:{id:'two',indent:5}},
    {type:'bulletList',content:[item('Tea'),item('Coffee')]}]);
  try {
    editor.commands.setTextSelection({from:at(editor,'One'),to:at(editor,'Two')+1});
    const original=json(editor);
    for(const level of [-1,2.5,9]) assert.equal(editor.commands.setParagraphIndent(level),false);
    assert.deepEqual(json(editor),original);
    assert.ok(editor.commands.setParagraphIndent(4));
    assert.equal(editor.commands.setParagraphIndent(4),false);
    assert.deepEqual(json(editor).content!.slice(0,2).map(n=>n.attrs!.indent),[4,4]);
    editor.commands.undo();
    assert.deepEqual(json(editor),original);
    editor.commands.setTextSelection(at(editor,'Coffee'));
    assert.equal(editor.commands.setParagraphIndent(3),false);
    assert.deepEqual(json(editor),original);
  } finally { editor.destroy(); }
});

test('outdenting a nested imported row to zero preserves other rows, anchors, lists and undo', () => {
  const group = (id:string, inset:boolean, ...content:JSONContent[]) => ({type:'indentGroup',attrs:{id,inset},content});
  const editor = makeEditor([group('page',false,
    group('first',true,p('Parent'),group('nested',false,
      group('target',true,p('Before'),p('Child'),p('After'), {type:'orderedList',content:[item('Task')]}),
      group('other',true,p('Cousin')))), group('last',true,p('Unrelated')))], () => 'outline');
  try {
    const levels = () => ['Parent','Before','Child','After','Cousin','Unrelated'].map(text =>
      paragraphIndent(editor.state.doc.resolve(at(editor,text))));
    editor.commands.setTextSelection(at(editor, 'Child'));
    const before = json(editor);
    assert.deepEqual(levels(),[1,2,2,2,2,1]);
    assert.ok(editor.can().outdent());
    key(editor,'Tab',true);
    assert.deepEqual(levels(),[1,2,1,2,2,1]);
    key(editor,'Backspace');
    assert.deepEqual(levels(),[1,2,0,2,2,1]);
    assert.equal(editor.can().outdent(),false);
    assert.equal(editor.state.selection.$from.parent.textContent,'Child');
    const saved = documentFromEditor(json(editor),'fixture');
    assert.deepEqual(saved.readingOrder,['page']);
    assert.equal(editor.view.dom.querySelector('[data-id="target"] ol')?.textContent,'Task');
    assert.ok(editor.commands.undo());
    if (paragraphIndent(editor.state.selection.$from) === 1) editor.commands.undo();
    assert.deepEqual(json(editor),before);
    editor.commands.setTextSelection(at(editor,'Child'));
    editor.commands.setParagraphIndent(0);
    assert.deepEqual(levels(),[1,2,0,2,2,1]);
    editor.commands.setParagraphIndent(7);
    assert.deepEqual(levels(),[1,2,7,2,2,1]);
  } finally { editor.destroy(); }
});

test('converted Logseq paragraphs can start a fresh visible bullet list', () => {
  const row = {type:'indentGroup',attrs:{id:'item-logseq-row',inset:true},content:[p('first'),p('second')]};
  const editor = makeEditor([{type:'indentGroup',attrs:{id:'page-outline'},content:[row]}], () => 'outline');
  try {
    assert.equal(editor.view.dom.querySelectorAll('ul,li').length,0);
    editor.commands.setTextSelection(at(editor,'second'));
    assert.ok(editor.commands.toggleBulletList());
    const saved = documentFromEditor(editor.getJSON(),'fixture');
    const reopened = makeEditor(documentToEditor(saved).content!);
    try {
      assert.equal(reopened.view.dom.querySelectorAll('ul > li').length,1);
      assert.equal(reopened.view.dom.querySelector('ul > li')?.textContent,'second');
      assert.equal(reopened.view.dom.querySelector('ul')?.hasAttribute('data-hide-bullets'),false);
      assert.equal(reopened.view.dom.querySelector('[data-inset] > p')?.textContent,'first');
    } finally { reopened.destroy(); }
  } finally { editor.destroy(); }
});
