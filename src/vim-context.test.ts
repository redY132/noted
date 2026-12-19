import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { history, redo, undo } from '@tiptap/pm/history';
import { Schema } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

// The bundled Vim package ships extensionless internal ESM imports.
const hook = registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.includes('/vim-prosemirror/') && specifier.startsWith('./') && !specifier.endsWith('.js')) {
    return next(specifier + '.js', context);
  }
  return next(specifier, context);
} });
const { createVimPlugin, getVimStateFromEditorState } = await import('vim-prosemirror');
const { initialVimSelection, scopeVimKeys, vimContextLabel } = await import('./vim-context.ts');
hook.deregister();

const schema = new Schema({nodes:{
  doc:{content:'block+'}, paragraph:{group:'block',content:'text*',attrs:{indent:{default:0}}}, text:{},
  notePanel:{group:'block',content:'block+'}, localImage:{group:'block',atom:true},
}});
const paragraph = (text:string) => schema.node('paragraph', null, schema.text(text));

// Geometry is deliberately independent of the logical paragraph boundaries.
function wrapped(doc: ReturnType<typeof paragraph>, width = 6) {
  const plugin = createVimPlugin({undo:()=>false,redo:()=>false});
  scopeVimKeys(plugin);
  let state = EditorState.create({ doc, plugins: [plugin] });
  let reads = 0;
  const view: Partial<EditorView> = {
    get state() { return state; }, editable: true,
    dispatch(tr:Transaction) { state = state.apply(tr); },
    coordsAtPos(pos:number) {
      reads++;
      const point = state.doc.resolve(pos);
      const offset = point.parentOffset, length = point.parent.content.size;
      const row = Math.floor(Math.max(0,Math.min(offset,length-1))/width);
      const top = point.start()*100 + row*22, left = (offset-row*width)*8;
      return {top,bottom:top+16,left,right:left};
    },
    posAtCoords() { return null; }, // Also exercises offscreen motion.
  };
  return {
    get state() { return state; }, get reads() { return reads; },
    get vim() { return getVimStateFromEditorState(state)!; },
    cursor(pos:number) { state = state.apply(state.tr.setSelection(TextSelection.create(state.doc,pos))); },
    keys(...keys:string[]) {
      for (const key of keys) plugin.props.handleKeyDown!.call(plugin,view as EditorView,{key} as KeyboardEvent);
    },
  };
}

test('j and k follow wraps, honor counts, and restore the column after a short row', () => {
  const doc = schema.node('doc',null,[paragraph('012345abcdefYZ'),paragraph('more words')]);
  const h = wrapped(doc);
  h.cursor(5);
  h.keys('k');assert.equal(h.state.selection.head,5);
  h.keys('j');assert.equal(h.state.selection.head,11);
  h.keys('j');assert.equal(h.state.selection.head,14);
  h.keys('j');assert.equal(h.state.selection.$head.parentOffset,4);
  h.keys('3','k');assert.equal(h.state.selection.head,5);
  h.keys('2','j','k');assert.equal(h.state.selection.head,11);
  h.keys('h','k');assert.equal(h.state.selection.head,4);
  assert.equal(h.vim.count,null);
  assert.equal(h.state.doc,doc);
});

test('visual motions include the target character in both directions and stop before a panel', () => {
  const panel = schema.node('notePanel',null,paragraph('Separate'));
  const doc = schema.node('doc',null,[paragraph('abcdef012345'),panel,paragraph('Next')]);
  const h = wrapped(doc);
  h.cursor(9);
  h.keys('v','k');
  assert.equal(doc.textBetween(h.state.selection.from,h.state.selection.to),'cdef012');
  h.keys('j','j');
  assert.equal(h.vim.visualHead,9);
  assert.equal(doc.textBetween(h.state.selection.from,h.state.selection.to),'2');
  h.keys('Escape','j');assert.equal(h.state.selection.$head.parent.textContent,'Next');
  h.keys('k');assert.equal(h.state.selection.head,9);
  h.keys('F6','j');assert.equal(h.state.selection.$head.parent.textContent,'Separate');
  assert.equal(h.state.selection.$head.parentOffset,6);
});

test('pending character, search, mark and insert commands own their j/k keys', () => {
  const h = wrapped(schema.node('doc',null,paragraph('abjkde123456')));
  h.keys('f','j');assert.equal(h.state.selection.head,3);
  h.keys('m','k');assert.equal(h.vim.marks.k,3);
  h.keys('/','j','k');assert.equal(h.vim.searchQuery,'jk');
  h.keys('Escape','i','j','k');assert.equal(h.state.selection.head,3);
  assert.equal(h.vim.mode,'insert');
  assert.equal(h.reads,0);
});

test('vertical motion only probes near the cursor in a long paragraph', () => {
  const h = wrapped(schema.node('doc',null,paragraph('0123456789'.repeat(10000))),80);
  h.cursor(52361);
  h.keys('j');assert.equal(h.state.selection.head,52441);
  assert.ok(h.reads < 50);
});

test('o and O insert at the same indent without touching the source text', () => {
  for (const key of ['o','O']) {
    const line = schema.node('paragraph',{indent:4},schema.text('Keep'));
    const h = wrapped(schema.node('doc',null,line));
    h.keys(key);
    assert.equal(h.vim.mode,'insert');
    assert.equal(h.state.selection.$head.parent.attrs.indent,4);
    assert.equal(h.state.selection.$head.parent.content.size,0);
    assert.equal(h.state.doc.child(key==='o'?0:1),line);
  }
});

test('Vim motions stay in the current context and F6 cycles independent editor regions', () => {
  const panel = (text:string) => schema.node('notePanel', null, paragraph(text));
  const doc = schema.node('doc',null,[panel('First panel'),paragraph('Body A'),panel('Middle panel'),
    paragraph('Body B'),schema.node('localImage'),panel('Last panel')]);
  const plugin = createVimPlugin({undo:()=>false,redo:()=>false});
  scopeVimKeys(plugin);
  let state = EditorState.create({doc,plugins:[plugin]});
  const dispatch = (tr:Transaction) => {state=state.apply(tr);};
  const view = {get state(){return state;},editable:true,dispatch} as EditorView;
  const key = (key:string,shiftKey=false) => plugin.props.handleKeyDown!.call(plugin,view,{key,shiftKey} as KeyboardEvent);
  const line = () => state.selection.$head.parent.textContent;
  dispatch(state.tr.setSelection(initialVimSelection(state)!));
  assert.equal(line(),'Body A');
  key('j');assert.equal(line(),'Body B');
  key('G');key('j');assert.equal(line(),'Body B');
  key('g');key('g');assert.equal(line(),'Body A');
  key('v');key('G');
  assert.doesNotMatch(doc.textBetween(state.selection.from,state.selection.to),/panel/i);
  key('Escape');key('F6');key('G');assert.equal(line(),'First panel');
  key('F6');key('g');key('g');assert.equal(line(),'Middle panel');
  key('F6');key('j');assert.ok(state.selection instanceof NodeSelection);
  assert.equal(vimContextLabel(state),'Image');
  key('F6');assert.equal(line(),'Last panel');
  key('F6');assert.equal(line(),'Body A');
  key('F6',true);assert.equal(line(),'Last panel');
});

for (const [name, lines, keys, remaining, cursor] of [
  ['first', ['one','two','three'], 'dd', ['two','three'], 'two'],
  ['middle', ['one','two','three'], 'jdd', ['one','three'], 'three'],
  ['last', ['one','two','three'], 'Gdd', ['one','two'], 'two'],
  ['only', ['one'], 'dd', [''], ''],
  ['past the end', ['one','two','three'], 'j9dd', ['one'], 'one'],
  ['dot on the last line', ['one','two','three'], 'jdd.', ['one'], 'one'],
] as const) {
  test('Vim deletes the ' + name + ' line in a text panel', () => {
    const before = paragraph('Body before'), after = paragraph('Body after');
    const panel = schema.node('notePanel', null, lines.map(paragraph));
    const plugin = createVimPlugin({undo:()=>false, redo:()=>false});
    scopeVimKeys(plugin);
    let state = EditorState.create({doc:schema.node('doc',null,[before,panel,after]), plugins:[plugin]});
    const view = {get state(){return state;}, editable:true, dispatch(tr:Transaction){state=state.apply(tr);}} as EditorView;
    for (const key of ['F6', ...keys]) plugin.props.handleKeyDown!.call(plugin, view, {key} as KeyboardEvent);
    assert.deepEqual(state.doc.child(1).content.content.map(node=>node.textContent), remaining);
    assert.equal(state.doc.child(0), before);
    assert.equal(state.doc.child(2), after);
    assert.equal(vimContextLabel(state), 'Text panel');
    assert.equal(state.selection.$head.parent.textContent, cursor);
  });
}

test('counted dd keeps adjacent images and nested panels intact, including through undo', () => {
  const image = schema.node('localImage');
  const nested = schema.node('notePanel', null, paragraph('Nested'));
  const outer = schema.node('notePanel', null, [paragraph('Cut'), image, nested]);
  const doc = schema.node('doc', null, [paragraph('Body'), outer, paragraph('After')]);
  const plugin = createVimPlugin({undo:()=>undo(state,dispatch), redo:()=>redo(state,dispatch)});
  scopeVimKeys(plugin);
  let state = EditorState.create({doc, plugins:[plugin, history()]});
  const dispatch = (tr:Transaction) => { state = state.apply(tr); };
  const view = {get state(){return state;}, editable:true, dispatch} as EditorView;
  const key = (key:string) => plugin.props.handleKeyDown!.call(plugin,view,{key} as KeyboardEvent);
  for (const k of ['F6','9','d','d']) key(k);
  const cut = state.doc.child(1);
  assert.equal(cut.childCount,3);
  assert.equal(cut.child(0).textContent,'');
  assert.equal(cut.child(1),image);
  assert.equal(cut.child(2),nested);
  assert.equal(state.selection.$head.parent,cut.child(0));
  key('u');
  assert.ok(state.doc.eq(doc));
  assert.equal(vimContextLabel(state),'Text panel');
});
