import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { history, redo, undo } from '@tiptap/pm/history';
import { Schema } from '@tiptap/pm/model';
import { EditorState, NodeSelection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';

// The bundled Vim package ships extensionless internal ESM imports.
const hook = registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL?.includes('/vim-prosemirror/') && specifier.startsWith('./') && !specifier.endsWith('.js')) {
    return next(specifier + '.js', context);
  }
  return next(specifier, context);
} });
const { createVimPlugin } = await import('vim-prosemirror');
const { initialVimSelection, scopeVimKeys, vimContextLabel } = await import('./vim-context.ts');
hook.deregister();

const schema = new Schema({nodes:{
  doc:{content:'block+'}, paragraph:{group:'block',content:'text*'}, text:{},
  notePanel:{group:'block',content:'block+'}, localImage:{group:'block',atom:true},
}});
const paragraph = (text:string) => schema.node('paragraph', null, schema.text(text));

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
