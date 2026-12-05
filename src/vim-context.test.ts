import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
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
