import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { Editor, type JSONContent } from '@tiptap/core';
import { createEditorExtensions } from './editor-extensions.ts';
import { editingMarkup, initializeEditingUI } from './editing-ui.ts';
import { applyParagraphAppearance, applyParagraphTypography, paragraphTargets } from './paragraph-typography.ts';
import { insertStartingTable, tableInsertionTarget } from './table-insert.ts';
import { documentFromEditor, documentToEditor } from './document-model.ts';
import { AllSelection } from '@tiptap/pm/state';
import { CellSelection } from '@tiptap/pm/tables';
import { bindSchemaRegistry, SchemaRegistry } from './document-schema.ts';

function harness(content: JSONContent[]) {
  const dom = new JSDOM(`<!doctype html><body>${editingMarkup}<div id="editor"></div></body>`, { pretendToBeVisual: true, url: 'http://localhost/' });
  Object.defineProperties(globalThis, {
    window: { value: dom.window, configurable: true },
    document: { value: dom.window.document, configurable: true },
    navigator: { value: dom.window.navigator, configurable: true },
    Node: { value: dom.window.Node, configurable: true },
    HTMLElement: { value: dom.window.HTMLElement, configurable: true },
    Element: { value: dom.window.Element, configurable: true },
    MutationObserver: { value: dom.window.MutationObserver, configurable: true },
    ResizeObserver: { value: class { observe() {} unobserve() {} disconnect() {} }, configurable: true },
    getComputedStyle: { value: dom.window.getComputedStyle.bind(dom.window), configurable: true },
    requestAnimationFrame: { value: () => 0, configurable: true },
    cancelAnimationFrame: { value: () => {}, configurable: true },
  });
  // jsdom has no layout; transaction/selection logic is real, geometry is not.
  dom.window.Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  dom.window.Range.prototype.getBoundingClientRect = () => new dom.window.DOMRect();
  dom.window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  dom.window.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new dom.window.Event('close')); };
  let editor: Editor | null = null;
  const errors: unknown[] = [];
  const ui = initializeEditingUI({ getEditor: () => editor, getSchema: () => 'default', error: value => errors.push(value) });
  editor = new Editor({
    element: document.querySelector('#editor')!, extensions: createEditorExtensions(), content: { type: 'doc', content },
    onTransaction: ({ editor: current }) => ui.sync(current),
  });
  const currentEditor = editor;
  // Let appendTransaction plugins establish their initial trailing block before
  // taking snapshots, as happens during the first real editor transaction.
  editor.view.dispatch(editor.state.tr.setMeta('addToHistory', false));
  ui.sync();
  const element = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
  return {
    editor: currentEditor, dom, ui, errors, element,
    useEditor(next: Editor | null) { editor = next; ui.sync(); },
    button: (name: string) => element<HTMLButtonElement>(`[data-edit="${name}"]`),
    find(query: string) {
      element('[data-edit="find"]').click();
      element<HTMLInputElement>('#find-query').value = query;
      element('#find-case').dispatchEvent(new dom.window.Event('change'));
    },
    dispose() {
      element('#find-close').click();
      currentEditor.destroy(); editor = null; dom.window.close();
    },
  };
}
const text = (value: string, marks?: JSONContent['marks']): JSONContent => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
const paragraph = (...content: JSONContent[]): JSONContent => ({ type: 'paragraph', attrs: { id: 'paragraph' }, content });

test('Clear text formatting preserves web and note links, words, block styles and exact Undo',()=>{
 const hrefs=['https://example.invalid/synthetic','noted://note/11111111-1111-4111-8111-111111111111#block=synthetic'];
 const h=harness([{type:'paragraph',attrs:{id:'clear-links',indent:2,schemaStyle:{fontSize:20}},content:[text('Web words',[{type:'link',attrs:{href:hrefs[0]}},{type:'bold'},{type:'textStyle',attrs:{color:'#13579b'}}]),text(' and '),text('Note words',[{type:'link',attrs:{href:hrefs[1]}},{type:'italic'}])]}]);
 try{
  h.editor.commands.selectAll();const before=h.editor.getJSON(),selection=h.editor.state.selection.toJSON();h.button('clear').click();
  const after=h.editor.getJSON(),links:string[]=[];h.editor.state.doc.descendants(node=>{if(node.isText){links.push(...node.marks.filter(mark=>mark.type.name==='link').map(mark=>mark.attrs.href));assert.equal(node.marks.some(mark=>['bold','italic','textStyle'].includes(mark.type.name)),false);}});
  assert.deepEqual(links,hrefs);assert.equal(h.editor.state.doc.textContent,'Web words and Note words');assert.equal(h.editor.state.doc.firstChild!.attrs.indent,2);assert.deepEqual(h.editor.state.doc.firstChild!.attrs.schemaStyle,{fontSize:20});assert.deepEqual(h.editor.state.selection.toJSON(),selection);
  assert.equal(h.editor.commands.undo(),true);assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.editor.commands.redo(),true);assert.deepEqual(h.editor.getJSON(),after);
 }finally{h.dispose();}
});

test('Clear text formatting at the caret changes future formatting while preserving its link',()=>{
 const href='https://example.invalid/synthetic';const h=harness([paragraph(text('Linked words',[{type:'link',attrs:{href}},{type:'bold'}]))]);
 try{
  h.editor.commands.setTextSelection(5);const before=h.editor.getJSON();assert.equal(h.button('clear').disabled,false);h.button('clear').click();
  assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.button('clear').disabled,true);h.editor.commands.insertContent('new ');
  let found=false;h.editor.state.doc.descendants(node=>{if(node.isText&&node.text?.includes('new ')){found=true;assert.deepEqual(node.marks.map(mark=>mark.type.name),['link']);assert.equal(node.marks[0].attrs.href,href);}});assert.equal(found,true);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
  h.editor.setEditable(false);h.ui.sync();assert.equal(h.button('clear').disabled,true);h.button('clear').click();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('Clear text formatting is isolated from prior typing and stays unavailable on link-only text',()=>{
 const h=harness([paragraph(text('Linked words',[{type:'link',attrs:{href:'https://example.invalid/synthetic'}}]))]);
 try{
  h.editor.commands.setTextSelection(5);assert.equal(h.button('clear').disabled,true);assert.equal(h.button('unlink').disabled,false);
  h.button('bold').click();h.editor.commands.insertContent('typed ');const typed=h.editor.getJSON();h.editor.commands.selectAll();h.button('clear').click();
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),typed);h.editor.commands.undo();assert.equal(h.editor.state.doc.textContent,'Linked words');
 }finally{h.dispose();}
});

test('Clear text formatting respects disjoint table cell ranges and preserves every destination',()=>{
 const cell=(i:number)=>({type:'tableCell',attrs:{id:'clear-table-cell-'+i},content:[{type:'paragraph',attrs:{id:'clear-cell-'+i},content:[text('Cell '+i,[{type:'bold'},{type:'link',attrs:{href:'https://example.invalid/cell-'+i}}])]}]});
 const h=harness([{type:'table',attrs:{id:'clear-table'},content:[{type:'tableRow',attrs:{id:'clear-row-0'},content:[0,1,2].map(cell)},{type:'tableRow',attrs:{id:'clear-row-1'},content:[3,4,5].map(cell)}]}]);
 try{
  const positions:number[]=[];h.editor.state.doc.descendants((node,pos)=>{if(node.type.name==='tableCell')positions.push(pos);});
  h.editor.view.dispatch(h.editor.state.tr.setSelection(CellSelection.create(h.editor.state.doc,positions[1],positions[4])));const before=h.editor.getJSON();h.button('clear').click();
  let i=0;h.editor.state.doc.descendants(node=>{if(node.isText){assert.equal(node.marks.some(mark=>mark.type.name==='bold'),![1,4].includes(i));assert.equal(node.marks.find(mark=>mark.type.name==='link')!.attrs.href,'https://example.invalid/cell-'+i);i++;}});assert.equal(i,6);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('paragraph appearance applies background and typography together with exact selection and Undo',()=>{
 const h=harness([paragraph(text('Original words',[{type:'bold'},{type:'link',attrs:{href:'https://example.invalid/synthetic'}}])),{type:'heading',attrs:{id:'background-heading',level:2},content:[text('Original heading')]}, {type:'paragraph',attrs:{id:'background-untouched'},content:[text('Later content')]}]);
 try{
  h.editor.commands.setTextSelection({from:1,to:h.editor.state.doc.child(0).nodeSize+h.editor.state.doc.child(1).nodeSize-1});const before=h.editor.getJSON(),selection=h.editor.state.selection.toJSON(),later=h.editor.state.doc.child(2);
  assert.equal(applyParagraphAppearance(h.editor,{typography:{fontSize:22},background:'#aabbcc'}),2);const after=h.editor.getJSON();
  for(let i=0;i<2;i++){assert.equal(h.editor.state.doc.child(i).attrs.noteBackground,'#aabbcc');assert.equal(h.editor.state.doc.child(i).attrs.schemaStyle.fontSize,22);}
  assert.equal(h.editor.state.doc.child(2),later);assert.equal(h.editor.state.doc.textContent,'Original wordsOriginal headingLater content');assert.deepEqual(h.editor.state.selection.toJSON(),selection);
  assert.equal(h.editor.state.doc.firstChild!.firstChild!.marks.find(mark=>mark.type.name==='link')!.attrs.href,'https://example.invalid/synthetic');
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);h.editor.commands.redo();assert.deepEqual(h.editor.getJSON(),after);
 }finally{h.dispose();}
});

test('paragraph background preview cancels, rejects invalid hex and normalizes short hex on Apply',()=>{
 const h=harness([paragraph(text('Unchanged words',[{type:'textStyle',attrs:{color:'#123456'}}]))]);
 try{
  h.editor.commands.selectAll();const before=h.editor.getJSON();h.element('#paragraph-typography-open').click();const background=h.element<HTMLSelectElement>('[data-paragraph-background]'),hex=h.element<HTMLInputElement>('[data-background-hex]');
  background.value='custom';background.dispatchEvent(new h.dom.window.Event('change'));hex.value='#abc';hex.dispatchEvent(new h.dom.window.Event('input'));
  assert.equal(h.element<HTMLButtonElement>('[data-typography-apply]').disabled,false);assert.deepEqual(h.editor.getJSON(),before);h.element('[data-typography-close]').click();assert.deepEqual(h.editor.getJSON(),before);
  h.element('#paragraph-typography-open').click();background.value='custom';background.dispatchEvent(new h.dom.window.Event('change'));hex.value='nope';hex.dispatchEvent(new h.dom.window.Event('input'));assert.equal(h.element<HTMLButtonElement>('[data-typography-apply]').disabled,true);assert.equal(hex.getAttribute('aria-invalid'),'true');
  hex.value='#abc';hex.dispatchEvent(new h.dom.window.Event('input'));h.element('#paragraph-typography-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  assert.equal(h.editor.state.doc.firstChild!.attrs.noteBackground,'#aabbcc');assert.equal(h.editor.state.doc.firstChild!.firstChild!.marks[0].attrs.color,'#123456');
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('inherited typography and inherited background clear their own overrides independently',()=>{
 const h=harness([{type:'paragraph',attrs:{id:'background-inheritance',indent:2,noteBackground:'yellow',schemaStyle:{fontSize:20,color:'#123456'}},content:[text('Original words')]}]);
 try{
  h.editor.commands.setTextSelection(3);const before=h.editor.getJSON();applyParagraphAppearance(h.editor,{background:null});assert.equal(h.editor.state.doc.firstChild!.attrs.noteBackground,null);assert.deepEqual(h.editor.state.doc.firstChild!.attrs.schemaStyle,{fontSize:20,color:'#123456'});h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
  applyParagraphTypography(h.editor,null);assert.equal(h.editor.state.doc.firstChild!.attrs.noteBackground,'yellow');assert.deepEqual(h.editor.state.doc.firstChild!.attrs.schemaStyle,{color:'#123456'});assert.equal(h.editor.state.doc.firstChild!.attrs.indent,2);h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('background validation and automatic typography rules reject atomically without partial changes',()=>{
 const h=harness([paragraph(text('Original words'))]);
 try{
  h.editor.commands.setTextSelection(2);const original=h.editor.getJSON();assert.equal(applyParagraphAppearance(h.editor,{}),0);assert.equal(h.editor.can().undo(),false);
  for(const background of ['url(https://example.invalid/asset)','rgb(1,2,3)','#abc','constructor']){assert.throws(()=>applyParagraphAppearance(h.editor,{typography:{fontSize:20},background}),/background/);assert.deepEqual(h.editor.getJSON(),original);}
  h.editor.view.dispatch(h.editor.state.tr.setDocAttribute('schemaPolicy',{mode:'automatic',enabledRules:['fontSize']}));const automatic=h.editor.getJSON();assert.throws(()=>applyParagraphAppearance(h.editor,{typography:{fontSize:22},background:'yellow'}),/Automatic/);assert.deepEqual(h.editor.getJSON(),automatic);
  h.element('#paragraph-typography-open').click();const background=h.element<HTMLSelectElement>('[data-paragraph-background]');assert.equal(background.disabled,false);assert.equal(h.element<HTMLInputElement>('[data-typography=fontSize]').disabled,true);background.value='blue';background.dispatchEvent(new h.dom.window.Event('change'));h.element('#paragraph-typography-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));assert.equal(h.editor.state.doc.firstChild!.attrs.noteBackground,'blue');
 }finally{h.dispose();}
});

test('paragraph appearance keeps its captured target when another UI changes the selection',()=>{
 const h=harness([{type:'paragraph',attrs:{id:'appearance-first'},content:[text('Original first paragraph')]},{type:'paragraph',attrs:{id:'appearance-second'},content:[text('Deferred find target')]}]);
 try{
  h.editor.commands.setTextSelection(3);const before=h.editor.getJSON(),selected=h.editor.state.selection.toJSON();h.element('#paragraph-typography-open').click();h.editor.commands.setTextSelection(h.editor.state.doc.firstChild!.nodeSize+3);
  h.element<HTMLInputElement>('[data-typography=fontSize]').value='22';h.element('#paragraph-typography-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  assert.equal(h.editor.state.doc.firstChild!.attrs.schemaStyle.fontSize,22);assert.equal(h.editor.state.doc.child(1).attrs.schemaStyle,null);assert.deepEqual(h.editor.state.selection.toJSON(),selected);h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('custom table insertion keeps its captured paragraph when a deferred selection changes',()=>{
 const h=harness([{type:'paragraph',attrs:{id:'table-first'},content:[text('Original first paragraph')]},{type:'paragraph',attrs:{id:'table-second'},content:[text('Deferred find target')]}]);
 try{
  h.editor.commands.setTextSelection(3);const before=h.editor.getJSON();h.element<HTMLSelectElement>('#table-action').value='customTable';h.element('#table-action').dispatchEvent(new h.dom.window.Event('change'));h.editor.commands.setTextSelection(h.editor.state.doc.firstChild!.nodeSize+3);
  h.element('#table-insert-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));assert.deepEqual(h.editor.state.doc.content.content.map(node=>node.type.name),['paragraph','table','paragraph']);assert.equal(h.editor.state.doc.child(2).attrs.id,'table-second');h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('paragraph appearance retains deliberate stored marks for subsequent typing',()=>{
 const h=harness([paragraph(text('Original'))]);
 try{
  h.editor.commands.setTextSelection(9);h.editor.commands.setBold();h.element('#paragraph-typography-open').click();h.element<HTMLInputElement>('[data-typography=fontSize]').value='22';h.element('#paragraph-typography-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));h.editor.commands.insertContent(' new');let found=false;
  h.editor.state.doc.descendants(node=>{if(node.isText&&node.text===' new'){found=true;assert.equal(node.marks.some(mark=>mark.type.name==='bold'),true);}});assert.equal(found,true);
 }finally{h.dispose();}
});

test('toolbar follows caret marks, stored marks before typing, and mixed selections', () => {
  const h = harness([paragraph(text('Bold', [{ type: 'bold' }]), text(' plain')), { type: 'codeBlock', content: [text('Code')] }]);
  try {
    h.editor.commands.setTextSelection(2);
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'true');
    assert.equal(h.button('bold').classList.contains('is-active'), true);
    h.editor.commands.setTextSelection(8);
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'false');
    const before = h.editor.getJSON();
    h.button('bold').click();
    assert.deepEqual(h.editor.getJSON(), before, 'toggling at the caret changes the next typed text only');
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'true');
    h.button('bold').click();
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'false');
    h.editor.commands.setTextSelection({ from: 1, to: 11 });
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'mixed');
    assert.equal(h.button('bold').classList.contains('is-mixed'), true);
    h.editor.commands.setTextSelection({ from: 1, to: 5 });
    assert.equal(h.button('bold').getAttribute('aria-pressed'), 'true');
    h.editor.commands.setTextSelection(14);
    assert.equal(h.button('italic').disabled, true, 'code blocks cannot carry inline formatting');
  } finally { h.dispose(); }
});

test('custom text color previews without edits, cancels, and applies as one undoable selection change', () => {
  const h=harness([paragraph(text('Original words'))]);
  try {
    h.editor.commands.setTextSelection({from:1,to:9});const before=h.editor.getJSON();
    h.element('#custom-color-open').click();const field=h.element<HTMLInputElement>('#custom-color-value');
    field.value='#AbC';field.dispatchEvent(new h.dom.window.Event('input'));
    assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.element<HTMLInputElement>('#custom-color-picker').value,'#aabbcc');
    assert.match(h.element('[data-color-ratio=light]').textContent!,/contrast/);
    h.element('[data-color-close]').click();assert.deepEqual(h.editor.getJSON(),before);
    assert.equal(document.activeElement?.id,'custom-color-open');
    h.element('#custom-color-open').click();field.value='#123456';field.dispatchEvent(new h.dom.window.Event('input'));
    h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
    const after=h.editor.getJSON();assert.equal(h.editor.state.doc.textContent,'Original words');
    assert.equal(h.editor.getAttributes('textStyle').color,'#123456');assert.equal(h.element<HTMLDialogElement>('#text-color-dialog').inert,true);
    assert.equal(h.editor.commands.undo(),true);assert.deepEqual(h.editor.getJSON(),before);
    assert.equal(h.editor.commands.redo(),true);assert.deepEqual(h.editor.getJSON(),after);
    h.element('#custom-color-open').click();assert.equal(field.value,'#123456');
    h.element('[data-color-default]').click();assert.equal(h.editor.getAttributes('textStyle').color,undefined);
    h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),after);
  }finally{h.dispose();}
});

test('custom color rejects invalid input and changed or unavailable documents',()=>{
  const h=harness([paragraph(text('Original words'))]);
  try{
    h.editor.commands.setTextSelection({from:1,to:9});h.element('#custom-color-open').click();
    const field=h.element<HTMLInputElement>('#custom-color-value'),before=h.editor.getJSON();field.value='url(x)';field.dispatchEvent(new h.dom.window.Event('input'));
    h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
    assert.equal(h.element<HTMLButtonElement>('[data-color-apply]').disabled,true);assert.equal(field.getAttribute('aria-invalid'),'true');assert.deepEqual(h.editor.getJSON(),before);
    field.value='#123456';field.dispatchEvent(new h.dom.window.Event('input'));
    h.editor.commands.insertContent('Changed');const changed=h.editor.getJSON();
    h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
    assert.deepEqual(h.editor.getJSON(),changed);assert.match(String(h.errors.at(-1)),/note changed/);
    h.element('#custom-color-open').click();h.useEditor(null);
    h.element('[data-color-default]').click();assert.deepEqual(h.editor.getJSON(),changed);
    assert.equal(h.element<HTMLDialogElement>('#text-color-dialog').open,false);
  }finally{h.dispose();}
});

test('custom color at the caret affects new typing only and code blocks cannot open it',()=>{
  const h=harness([paragraph(text('Original')),{type:'codeBlock',content:[text('Code')]}]);
  try{
    h.editor.commands.setTextSelection(9);const before=h.editor.getJSON();h.element('#custom-color-open').click();
    const field=h.element<HTMLInputElement>('#custom-color-value');field.value='#246';field.dispatchEvent(new h.dom.window.Event('input'));
    h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
    assert.deepEqual(h.editor.getJSON(),before);h.editor.commands.insertContent(' new');
    assert.equal(h.editor.state.doc.firstChild!.lastChild!.marks.find(m=>m.type.name==='textStyle')?.attrs.color,'#224466');
    h.editor.commands.setTextSelection(h.editor.state.doc.content.size-2);h.ui.sync();
    assert.equal(h.element<HTMLButtonElement>('#custom-color-open').disabled,true);
  }finally{h.dispose();}
});

test('custom color preserves full-document selection instead of converting it into a text range',()=>{
 const h=harness([paragraph(text('Original words'))]);
 try{
  h.editor.commands.selectAll();const selection=h.editor.state.selection.toJSON();h.element('#custom-color-open').click();h.element<HTMLInputElement>('#custom-color-value').value='#2468ac';h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));assert.deepEqual(h.editor.state.selection.toJSON(),selection);
 }finally{h.dispose();}
});

test('custom color respects disjoint table selections and never colors the cells between them',()=>{
 const cell=(i:number)=>({type:'tableCell',attrs:{id:'color-cell-'+i},content:[{type:'paragraph',attrs:{id:'color-paragraph-'+i},content:[text('Cell '+i,[{type:'textStyle',attrs:{color:'#111111'}}])]}]});
 const h=harness([{type:'table',attrs:{id:'color-table'},content:[{type:'tableRow',attrs:{id:'color-row-0'},content:[0,1,2].map(cell)},{type:'tableRow',attrs:{id:'color-row-1'},content:[3,4,5].map(cell)}]}]);
 try{
  const positions:number[]=[];h.editor.state.doc.descendants((node,pos)=>{if(node.type.name==='tableCell')positions.push(pos);});h.editor.view.dispatch(h.editor.state.tr.setSelection(CellSelection.create(h.editor.state.doc,positions[1],positions[4])));const selection=h.editor.state.selection.toJSON(),before=h.editor.getJSON();
  h.element('#custom-color-open').click();h.element<HTMLInputElement>('#custom-color-value').value='#2468ac';h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  let i=0;h.editor.state.doc.descendants(node=>{if(node.isText){assert.equal(node.marks.find(mark=>mark.type.name==='textStyle')!.attrs.color,[1,4].includes(i)?'#2468ac':'#111111');i++;}});assert.equal(i,6);assert.deepEqual(h.editor.state.selection.toJSON(),selection);h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('custom color preserves deliberate stored emphasis and links for the next typed text',()=>{
 const h=harness([paragraph(text('Original'))]);
 try{
  h.editor.commands.setTextSelection(9);h.editor.commands.setBold();h.editor.commands.setLink({href:'https://example.invalid/synthetic'});const before=h.editor.getJSON();h.element('#custom-color-open').click();h.element<HTMLInputElement>('#custom-color-value').value='#2468ac';h.element('#text-color-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));assert.deepEqual(h.editor.getJSON(),before);
  h.editor.commands.insertContent(' new');let found=false;h.editor.state.doc.descendants(node=>{if(node.isText&&node.text===' new'){found=true;assert.deepEqual(node.marks.map(mark=>mark.type.name).sort(),['bold','link','textStyle']);assert.equal(node.marks.find(mark=>mark.type.name==='textStyle')!.attrs.color,'#2468ac');}});assert.equal(found,true);
 }finally{h.dispose();}
});

test('URL formatting keeps disjoint selected cells and existing emphasis without touching other cells',()=>{
 const cell=(i:number)=>({type:'tableCell',attrs:{id:'link-cell-'+i},content:[{type:'paragraph',attrs:{id:'link-paragraph-'+i},content:[text('Cell '+i,[{type:'bold'}])]}]});
 const h=harness([{type:'table',attrs:{id:'link-table'},content:[{type:'tableRow',attrs:{id:'link-row-0'},content:[0,1,2].map(cell)},{type:'tableRow',attrs:{id:'link-row-1'},content:[3,4,5].map(cell)}]}]);
 try{
  const positions:number[]=[];h.editor.state.doc.descendants((node,pos)=>{if(node.type.name==='tableCell')positions.push(pos);});h.editor.view.dispatch(h.editor.state.tr.setSelection(CellSelection.create(h.editor.state.doc,positions[1],positions[4])));const selection=h.editor.state.selection.toJSON(),before=h.editor.getJSON();
  h.button('url').click();h.element<HTMLInputElement>('#url-value').value='https://example.invalid/selection';h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  let i=0;h.editor.state.doc.descendants(node=>{if(node.isText){assert.equal(node.marks.some(mark=>mark.type.name==='link'),[1,4].includes(i));assert.equal(node.marks.some(mark=>mark.type.name==='bold'),true);i++;}});assert.equal(i,6);assert.deepEqual(h.editor.state.selection.toJSON(),selection);h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('a new URL label inherits deliberate stored bold and color at the caret',()=>{
 const h=harness([paragraph(text('Original'))]);
 try{
  h.editor.commands.setTextSelection(9);h.editor.commands.setBold();h.editor.commands.setColor('#13579b');const before=h.editor.getJSON();h.button('url').click();h.element<HTMLInputElement>('#url-value').value='https://example.invalid/selection';h.element<HTMLInputElement>('#url-label').value=' synthetic link';h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  let found=false;h.editor.state.doc.descendants(node=>{if(node.isText&&node.text===' synthetic link'){found=true;assert.deepEqual(node.marks.map(mark=>mark.type.name).sort(),['bold','link','textStyle']);assert.equal(node.marks.find(mark=>mark.type.name==='textStyle')!.attrs.color,'#13579b');}});assert.equal(found,true);h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('manual paragraph typography preserves words, inline marks, IDs and unrelated style through Undo/Redo',()=>{
 const h=harness([paragraph(text('Original', [{type:'bold'}]),text(' words')),{type:'heading',attrs:{id:'heading',level:2},content:[text('Heading')]}]);
 try{
  h.editor.commands.setTextSelection({from:1,to:h.editor.state.doc.content.size-1});
  const before=h.editor.getJSON(),words=h.editor.state.doc.textContent;
  assert.equal(paragraphTargets(h.editor).targets.length,2);
  assert.equal(applyParagraphTypography(h.editor,{fontFamily:'serif',fontSize:21,lineHeight:1.9,spacing:18},h.editor.state.doc),2);
  const after=h.editor.getJSON();assert.equal(h.editor.state.doc.textContent,words);
  assert.equal(h.editor.state.doc.firstChild!.attrs.id,'paragraph');assert.equal(h.editor.state.doc.firstChild!.firstChild!.marks[0].type.name,'bold');
  assert.equal(h.editor.state.doc.firstChild!.attrs.schemaStyle.fontSize,21);
  assert.equal(h.editor.commands.undo(),true);assert.deepEqual(h.editor.getJSON(),before);
  assert.equal(h.editor.commands.redo(),true);assert.deepEqual(h.editor.getJSON(),after);
  applyParagraphTypography(h.editor,null);assert.equal(h.editor.state.doc.firstChild!.attrs.schemaStyle,null);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),after);
 }finally{h.dispose();}
});

test('bulk typography preserves full selection and exact history without thousands of mapping steps',()=>{
 const h=harness(Array.from({length:200},(_,i)=>({type:'paragraph',attrs:{id:'bulk-'+i},content:[text('Generated words '+i)]})));
 try{
  h.editor.commands.selectAll();assert.ok(h.editor.state.selection instanceof AllSelection);
  const before=h.editor.getJSON(),selection=h.editor.state.selection.toJSON(),steps:number[]=[];
  h.editor.on('transaction',({transaction})=>{if(transaction.docChanged)steps.push(transaction.steps.length);});
  assert.equal(applyParagraphTypography(h.editor,{fontSize:20}),200);
  assert.deepEqual(h.editor.state.selection.toJSON(),selection);assert.ok(steps.length>0&&steps.every(count=>count===1));
  h.editor.state.doc.forEach((node,_offset,index)=>{assert.equal(node.attrs.id,'bulk-'+index);assert.equal(node.attrs.schemaStyle.fontSize,20);assert.equal(node.textContent,'Generated words '+index);});
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('batched paragraph typography does not trigger automatic schema changes outside the selection',()=>{
 const h=harness([paragraph(text('First')),{type:'paragraph',attrs:{id:'second'},content:[text('Second')]},{type:'paragraph',attrs:{id:'third'},content:[text('Third')]}]);
 try{
  bindSchemaRegistry(h.editor,new SchemaRegistry());
  h.editor.view.dispatch(h.editor.state.tr.setDocAttribute('schemaReference',{id:'default',version:1}).setDocAttribute('schemaPolicy',{mode:'automatic',enabledRules:['fontSize']}));
  h.editor.commands.setTextSelection({from:1,to:14});assert.equal(h.editor.state.doc.child(2).attrs.schemaStyle,null);
  applyParagraphTypography(h.editor,{spacing:18});
  assert.equal(h.editor.state.doc.child(0).attrs.schemaStyle.spacing,18);assert.equal(h.editor.state.doc.child(1).attrs.schemaStyle.spacing,18);
  assert.equal(h.editor.state.doc.child(0).attrs.schemaStyle.fontSize,16);
  assert.equal(h.editor.state.doc.child(2).attrs.schemaStyle,null,'an unselected paragraph must not be normalized by the batch');
 }finally{h.dispose();}
});

test('batched typography across nested paragraph boundaries preserves container attributes and later content',()=>{
 const inside:JSONContent={type:'paragraph',attrs:{id:'inside'},content:[text('Inside')]};
 const h=harness([paragraph(text('First')),{type:'notePanel',attrs:{id:'box',width:640,layoutKind:'column',padding:24},content:[inside]},{type:'paragraph',attrs:{id:'after'},content:[text('After')]}]);
 try{
  let end=0;h.editor.state.doc.descendants((node,pos)=>{if(node.attrs.id==='inside')end=pos+node.nodeSize-1;});
  h.editor.commands.setTextSelection({from:1,to:end});const before=h.editor.getJSON();
  assert.equal(applyParagraphTypography(h.editor,{fontSize:22}),2);
  assert.equal(h.editor.state.doc.child(1).attrs.padding,24);assert.equal(h.editor.state.doc.child(1).firstChild!.attrs.id,'inside');
  assert.equal(h.editor.state.doc.child(1).firstChild!.attrs.schemaStyle.fontSize,22);assert.equal(h.editor.state.doc.child(2).attrs.schemaStyle,null);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('paragraph typography rejects invalid, stale, code and automatically governed changes atomically',()=>{
 const h=harness([paragraph(text('Original')),{type:'codeBlock',content:[text('Code')]}]);
 try{
  h.editor.commands.setTextSelection(2);let before=h.editor.getJSON();
  for(const change of [{fontSize:9},{lineHeight:4},{spacing:-1},{fontFamily:'url(x)'},{color:'#ffffff'}]){
   assert.throws(()=>applyParagraphTypography(h.editor,change as never));assert.deepEqual(h.editor.getJSON(),before);
  }
  const captured=h.editor.state.doc;h.editor.commands.insertContent(' changed');before=h.editor.getJSON();
  assert.throws(()=>applyParagraphTypography(h.editor,{fontSize:22},captured),/note changed/);assert.deepEqual(h.editor.getJSON(),before);
  h.editor.commands.setTextSelection({from:1,to:h.editor.state.doc.content.size-1});
  assert.throws(()=>applyParagraphTypography(h.editor,{fontSize:22}),/outside tables and code/);assert.deepEqual(h.editor.getJSON(),before);
  h.editor.commands.setTextSelection(2);h.editor.view.dispatch(h.editor.state.tr.setDocAttribute('schemaPolicy',{mode:'automatic',enabledRules:['fontSize']}));before=h.editor.getJSON();
  assert.throws(()=>applyParagraphTypography(h.editor,{fontSize:22}),/Automatic schema/);assert.deepEqual(h.editor.getJSON(),before);
  assert.throws(()=>applyParagraphTypography(h.editor,null),/Automatic schema/);assert.deepEqual(h.editor.getJSON(),before);
  assert.equal(applyParagraphTypography(h.editor,{spacing:16}),1);
  h.editor.setEditable(false);assert.throws(()=>applyParagraphTypography(h.editor,{spacing:18}),/no longer editable/);
 }finally{h.dispose();}
});

test('paragraph appearance previews and cancels without changes and applies only filled fields',()=>{
 const h=harness([paragraph(text('Original words'))]);
 try{
  h.editor.commands.setTextSelection(2);const before=h.editor.getJSON();h.element('#paragraph-typography-open').click();
  const size=h.element<HTMLInputElement>('[data-typography=fontSize]');size.value='22';size.dispatchEvent(new h.dom.window.Event('input'));
  assert.deepEqual(h.editor.getJSON(),before);assert.equal(h.element('[data-typography-example]').style.fontSize,'22px');
  h.element('[data-typography-close]').click();assert.deepEqual(h.editor.getJSON(),before);
  assert.equal(document.activeElement?.id,'paragraph-typography-open');
  h.element('#paragraph-typography-open').click();size.value='22';size.dispatchEvent(new h.dom.window.Event('input'));
  h.element('#paragraph-typography-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  assert.deepEqual(h.editor.state.doc.firstChild!.attrs.schemaStyle,{fontSize:22});h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
  h.editor.view.dispatch(h.editor.state.tr.setDocAttribute('schemaPolicy',{mode:'automatic',enabledRules:['fontSize']}));h.element('#paragraph-typography-open').click();
  assert.equal(size.disabled,true);assert.equal(h.element<HTMLButtonElement>('[data-typography-reset]').disabled,true);
  assert.match(h.element('[data-typography-scope]').textContent!,/Automatic schema/);h.element('[data-typography-close]').click();
 }finally{h.dispose();}
});

test('inherited typography preserves color and indentation and no-op typography does not create history',()=>{
 const h=harness([paragraph(text('Original'))]);
 try{
  h.editor.commands.setTextSelection(2);assert.equal(applyParagraphTypography(h.editor,{}),0);assert.equal(h.editor.can().undo(),false);
  h.editor.view.dispatch(h.editor.state.tr.setNodeMarkup(0,undefined,{...h.editor.state.doc.firstChild!.attrs,indent:2,schemaStyle:{color:'#123456',indent:2,fontSize:20}}));
  const before=h.editor.getJSON();applyParagraphTypography(h.editor,null);
  assert.deepEqual(h.editor.state.doc.firstChild!.attrs.schemaStyle,{color:'#123456',indent:2});assert.equal(h.editor.state.doc.firstChild!.attrs.indent,2);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('paragraph typography refuses table selections without partially styling adjacent prose',()=>{
 const cell:JSONContent={type:'tableCell',content:[{type:'paragraph',attrs:{id:'cell'},content:[text('Inside table')]}]};
 const table:JSONContent={type:'table',content:[{type:'tableRow',content:[cell]}]};
 const h=harness([paragraph(text('Outside table')),table]);
 try{
  h.editor.commands.setTextSelection({from:1,to:h.editor.state.doc.content.size-1});const before=h.editor.getJSON();
  assert.throws(()=>applyParagraphTypography(h.editor,{fontSize:20}),/outside tables and code/);assert.deepEqual(h.editor.getJSON(),before);
  let cell=0;h.editor.state.doc.descendants((node,pos)=>{if(node.attrs.id==='cell')cell=pos+1;});h.editor.commands.setTextSelection(cell);h.ui.sync();
  assert.equal(h.element<HTMLButtonElement>('#paragraph-typography-open').disabled,true);
 }finally{h.dispose();}
});

test('quick 3x3 table insertion keeps the selected words and inserts after their paragraph',()=>{
 const h=harness([paragraph(text('Keep these selected words'))]);
 try{
  h.editor.commands.setTextSelection({from:1,to:5});const words=h.editor.state.doc.textContent;
  const select=h.element<HTMLSelectElement>('#table-action');select.value='insertTable';select.dispatchEvent(new h.dom.window.Event('change'));
  assert.equal(h.editor.state.doc.textContent,words);
  assert.equal(h.editor.state.doc.child(1).type.name,'table');assert.equal(h.editor.state.doc.child(1).childCount,3);
 }finally{h.dispose();}
});

test('custom table insertion preserves selected prose and is one exact Undo/Redo step',()=>{
 const h=harness([paragraph(text('Selected words', [{type:'bold'}])),{type:'paragraph',attrs:{id:'following'},content:[text('Following paragraph')]}]);
 try{
  h.editor.commands.setTextSelection({from:1,to:9});const before=h.editor.getJSON(),words=h.editor.state.doc.textContent;
  assert.equal(insertStartingTable(h.editor,{rows:4,columns:2,header:true},h.editor.state.doc),true);
  const after=h.editor.getJSON();assert.equal(h.editor.state.doc.textContent,words);const table=h.editor.state.doc.child(1);
  assert.equal(table.type.name,'table');assert.equal(table.childCount,4);assert.equal(table.firstChild!.childCount,2);assert.equal(table.firstChild!.firstChild!.type.name,'tableHeader');
  assert.equal(table.child(1).firstChild!.type.name,'tableCell');assert.equal(h.editor.state.doc.child(2).attrs.id,'following');
  assert.equal(h.editor.commands.undo(),true);assert.deepEqual(h.editor.getJSON(),before);
  assert.equal(h.editor.commands.redo(),true);assert.deepEqual(h.editor.getJSON(),after);
  assert.equal(tableInsertionTarget(h.editor),null,'the cursor is in the inserted table');
 }finally{h.dispose();}
});

test('custom table rejects invalid dimensions, stale content and unsupported locations without deleting prose',()=>{
 const h=harness([paragraph(text('Original words')),{type:'codeBlock',content:[text('Code')]}]);
 try{
  h.editor.commands.setTextSelection(2);let before=h.editor.getJSON();
  for(const size of [{rows:0,columns:2,header:true},{rows:21,columns:2,header:true},{rows:2,columns:13,header:true},{rows:2.5,columns:2,header:true},{rows:2,columns:2,header:'yes'}]){
   assert.throws(()=>insertStartingTable(h.editor,size as never));assert.deepEqual(h.editor.getJSON(),before);
  }
  const captured=h.editor.state.doc;h.editor.commands.insertContent(' changed');before=h.editor.getJSON();
  assert.throws(()=>insertStartingTable(h.editor,{rows:2,columns:2,header:false},captured),/note changed/);assert.deepEqual(h.editor.getJSON(),before);
  h.editor.commands.setTextSelection(h.editor.state.doc.content.size-2);assert.equal(tableInsertionTarget(h.editor),null);
  assert.throws(()=>insertStartingTable(h.editor,{rows:2,columns:2,header:false}),/outside tables and code/);assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('custom table dialog previews and cancels safely, validates size, and honors the header choice',()=>{
 const h=harness([paragraph(text('Original words'))]);
 try{
  h.editor.commands.setTextSelection(2);const before=h.editor.getJSON(),select=h.element<HTMLSelectElement>('#table-action');
  select.value='customTable';select.dispatchEvent(new h.dom.window.Event('change'));assert.equal(h.element<HTMLDialogElement>('#table-insert-dialog').open,true);
  assert.equal(h.element('[data-start-table-body]').querySelectorAll('tr').length,3);assert.deepEqual(h.editor.getJSON(),before);
  h.element('[data-table-close]').click();assert.equal(document.activeElement?.id,'table-action');assert.deepEqual(h.editor.getJSON(),before);
  select.value='customTable';select.dispatchEvent(new h.dom.window.Event('change'));
  const rows=h.element<HTMLInputElement>('#table-start-rows');rows.value='0';rows.dispatchEvent(new h.dom.window.Event('input'));
  assert.equal(h.element<HTMLButtonElement>('[data-start-table-apply]').disabled,true);assert.deepEqual(h.editor.getJSON(),before);
  rows.value='2';h.element<HTMLInputElement>('#table-start-columns').value='4';h.element<HTMLInputElement>('#table-start-header').checked=false;rows.dispatchEvent(new h.dom.window.Event('input'));
  h.element('#table-insert-form').dispatchEvent(new h.dom.window.Event('submit',{cancelable:true}));
  assert.equal(h.editor.state.doc.child(1).firstChild!.firstChild!.type.name,'tableCell');assert.equal(h.editor.state.doc.child(1).firstChild!.childCount,4);
  h.editor.commands.undo();assert.deepEqual(h.editor.getJSON(),before);
 }finally{h.dispose();}
});

test('undo and redo buttons track actual history availability', () => {
  const h = harness([paragraph(text('Original'))]);
  try {
    assert.equal(h.button('undo').disabled, true);
    assert.equal(h.button('redo').disabled, true);
    h.editor.commands.insertContent('Added ');
    assert.equal(h.button('undo').disabled, false);
    assert.equal(h.button('redo').disabled, true);
    h.button('undo').click();
    assert.equal(h.editor.state.doc.textContent, 'Original');
    assert.equal(h.button('undo').disabled, true);
    assert.equal(h.button('redo').disabled, false);
    h.button('redo').click();
    assert.equal(h.editor.state.doc.textContent, 'Added Original');
    assert.equal(h.button('redo').disabled, true);
  } finally { h.dispose(); }
});

test('find replaces matches crossing inline marks in one undoable edit, preserving unrelated structure', () => {
  const h = harness([
    paragraph(text('Before '), text('nee', [{ type: 'bold' }]), text('dle', [{ type: 'italic' }]), text(' and needle after.')),
    { type: 'heading', attrs: { id: 'untouched-heading', level: 3 }, content: [text('Keep this heading')] },
  ]);
  try {
    const before = h.editor.getJSON();
    h.find('needle');
    assert.equal(h.element('#find-count').textContent, '1 of 2');
    h.element<HTMLInputElement>('#replace-text').value = 'thread';
    h.element('#replace-all').click();
    assert.equal(h.editor.state.doc.child(0).textContent, 'Before thread and thread after.');
    assert.deepEqual(h.editor.getJSON().content![1], before.content![1]);
    assert.equal(h.element('#find-count').textContent, 'No matches');
    assert.equal(h.element<HTMLButtonElement>('#replace-all').disabled, true);
    h.button('undo').click();
    assert.deepEqual(h.editor.getJSON(), before, 'one undo restores every match and its original marks');
    assert.deepEqual(h.errors, []);
  } finally { h.dispose(); }
});

test('replace all remains separate from immediately preceding typing in undo history', () => {
  const h = harness([paragraph(text('needle'))]);
  try {
    h.editor.commands.setTextSelection(7);
    h.editor.commands.insertContent(' needle');
    const afterTyping = h.editor.getJSON();
    h.find('needle');
    h.element<HTMLInputElement>('#replace-text').value = 'thread';
    h.element('#replace-all').click();
    h.button('undo').click();
    assert.deepEqual(h.editor.getJSON(), afterTyping, 'undo replacement keeps earlier user typing');
    h.button('undo').click();
    assert.equal(h.editor.state.doc.textContent, 'needle');
  } finally { h.dispose(); }
});

test('color indication honors cleared stored marks and mixed text color selections', () => {
  const h = harness([paragraph(text('Green', [{ type: 'textStyle', attrs: { color: '#365b32' } }]), text(' Plain'))]);
  try {
    h.editor.commands.setTextSelection(3);
    assert.equal(h.element<HTMLSelectElement>('#text-color').value, '#365b32');
    h.editor.commands.unsetColor();
    assert.equal(h.element<HTMLSelectElement>('#text-color').value, '', 'cleared next-character color must show Default');
    h.editor.commands.setTextSelection({ from: 1, to: 12 });
    assert.equal(h.element<HTMLSelectElement>('#text-color').value, 'mixed');
  } finally { h.dispose(); }
});

test('alignment shows mixed state across default-left and centered paragraphs', () => {
  const h = harness([paragraph(text('Left')), { type: 'paragraph', attrs: { id: 'center', textAlign: 'center' }, content: [text('Center')] }]);
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 13 });
    assert.equal(h.element<HTMLSelectElement>('#text-align').value, 'mixed');
  } finally { h.dispose(); }
});

test('Highlight keyboard shortcut does not also open Find', () => {
  const h = harness([paragraph(text('Highlight me'))]);
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 13 });
    h.editor.view.dom.dispatchEvent(new h.dom.window.KeyboardEvent('keydown', { key: 'H', code: 'KeyH', keyCode: 72, ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true }));
    assert.equal(h.editor.isActive('highlight'), true);
    assert.equal(h.element('#find-panel').hidden, true);
  } finally { h.dispose(); }
});

test('find and link shortcuts preserve composition and do not repeat their action', () => {
  const h = harness([paragraph(text('needle and needle'))]);
  try {
    const key = (value: string, extra: KeyboardEventInit = {}) => {
      const event = new h.dom.window.KeyboardEvent('keydown', { key: value, ctrlKey: true, bubbles: true, cancelable: true, ...extra });
      h.element('#find-query').dispatchEvent(event);
      return event.defaultPrevented;
    };
    for (const value of ['f', 'h', 'k']) {
      assert.equal(key(value, { shiftKey: value === 'k', isComposing: true }), false, `${value} must leave composition alone`);
      assert.equal(h.element('#find-panel').hidden, true);
      assert.equal(key(value, { shiftKey: value === 'k', repeat: true }), true, `${value} repeat must not reach browser commands`);
      assert.equal(h.element('#find-panel').hidden, true);
    }
    assert.equal(key('f'), true);
    assert.equal(h.element('#find-panel').hidden, false);
    assert.equal(document.activeElement, h.element('#find-query'));
  } finally { h.dispose(); }
});

test('find Enter and Escape leave composition alone and retain normal match navigation', () => {
  const h = harness([paragraph(text('needle and needle'))]);
  try {
    h.find('needle');
    const before = h.editor.state.selection.toJSON();
    const key = (value: string, extra: KeyboardEventInit = {}) => {
      const event = new h.dom.window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true, ...extra });
      h.element('#find-query').dispatchEvent(event);
      return event.defaultPrevented;
    };
    for (const value of ['Enter', 'Escape']) {
      assert.equal(key(value, { isComposing: true }), false);
      assert.equal(h.element('#find-panel').hidden, false);
      assert.deepEqual(h.editor.state.selection.toJSON(), before);
      assert.equal(h.element('#find-count').textContent, '1 of 2');
    }
    for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
      assert.equal(key('Enter', { [modifier]: true }), false);
      assert.equal(h.element('#find-count').textContent, '1 of 2');
    }
    assert.equal(key('Enter'), true);
    assert.equal(h.element('#find-count').textContent, '2 of 2');
    assert.equal(key('Enter', { shiftKey: true }), true);
    assert.equal(h.element('#find-count').textContent, '1 of 2');
    assert.equal(key('Escape'), true);
    assert.equal(h.element('#find-panel').hidden, true);
  } finally { h.dispose(); }
});

test('a link dialog cannot apply stale positions after the open document changes', () => {
  const h = harness([paragraph(text('Alpha Beta'))]);
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 6 });
    h.button('url').click();
    h.editor.commands.insertContentAt(1, 'Changed ');
    const before = h.editor.getJSON();
    h.element<HTMLInputElement>('#url-value').value = 'https://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.deepEqual(h.editor.getJSON(), before, 'the stale range must not mark different words');
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open, false);
    assert.match(String(h.errors[0]), /changed.*reopen/i);
  } finally { h.dispose(); }
});

test('a link dialog cannot redirect its selection into another editor', () => {
  const h = harness([paragraph(text('Alpha Beta'))]);
  const otherRoot = document.createElement('div'); document.body.append(otherRoot);
  const other = new Editor({ element: otherRoot, extensions: createEditorExtensions(), content: { type: 'doc', content: [paragraph(text('Other note'))] } });
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 6 });
    h.button('url').click();
    h.useEditor(other);
    const before = other.getJSON();
    h.element<HTMLInputElement>('#url-value').value = 'https://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.deepEqual(other.getJSON(), before, 'another note must remain unchanged');
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open, false);
    assert.match(String(h.errors[0]), /changed.*reopen/i);
  } finally { h.useEditor(h.editor); other.destroy(); h.dispose(); }
});

test('an unchanged link context preserves its chosen text and closes after applying', () => {
  const h = harness([paragraph(text('Alpha Beta'))]);
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 6 });
    h.button('url').click();
    h.editor.commands.setTextSelection(10);
    h.element<HTMLInputElement>('#url-value').value = 'https://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(h.editor.state.doc.textContent, 'Alpha Beta');
    assert.equal(h.editor.state.doc.rangeHasMark(1, 6, h.editor.schema.marks.link), true);
    assert.equal(h.editor.state.doc.rangeHasMark(7, 11, h.editor.schema.marks.link), false);
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open, false);
    const before = h.editor.getJSON();
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit', { bubbles: true, cancelable: true }));
    assert.deepEqual(h.editor.getJSON(), before, 'a closed dialog cannot replay its old range');
    assert.deepEqual(h.errors, []);
  } finally { h.dispose(); }
});

test('a link dialog refuses a no-longer-editable or closed note', () => {
  const h = harness([paragraph(text('Alpha Beta'))]);
  try {
    h.editor.commands.setTextSelection({ from: 1, to: 6 }); h.button('url').click();
    h.editor.setEditable(false); const before=h.editor.getJSON();
    h.element<HTMLInputElement>('#url-value').value='https://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.deepEqual(h.editor.getJSON(),before);
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,false);
    assert.match(String(h.errors[0]),/no longer editable/i);
    h.editor.setEditable(true); h.ui.sync(); h.button('url').click(); h.useEditor(null);
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.deepEqual(h.editor.getJSON(),before);
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,false);
    assert.equal(h.errors.length,2);
  } finally { h.useEditor(h.editor); h.dispose(); }
});

test('a link inserted at the caret remains one undoable edit', () => {
  const h = harness([paragraph()]);
  try {
    const before=h.editor.getJSON(); h.button('url').click();
    h.element<HTMLInputElement>('#url-value').value='https://example.com/';
    h.element<HTMLInputElement>('#url-label').value='Example';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(h.editor.state.doc.textContent,'Example');
    assert.equal(h.editor.state.doc.rangeHasMark(1,8,h.editor.schema.marks.link),true);
    h.button('undo').click(); assert.deepEqual(h.editor.getJSON(),before);
    assert.deepEqual(h.errors,[]);
  } finally { h.dispose(); }
});

test('a delayed close event cannot clear a newly opened link context', () => {
  const h=harness([paragraph(text('Alpha Beta'))]);
  try {
    h.editor.commands.setTextSelection({from:1,to:6}); h.button('url').click();
    h.element('#url-cancel').click(); h.button('url').click();
    h.element('#url-dialog').dispatchEvent(new h.dom.window.Event('close'));
    h.element<HTMLInputElement>('#url-value').value='https://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(h.editor.state.doc.rangeHasMark(1,6,h.editor.schema.marks.link),true);
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,false);
  } finally { h.dispose(); }
});

test('undoing an inserted link preserves immediately preceding typing', () => {
  const h=harness([paragraph(text('Before'))]);
  try {
    h.editor.commands.setTextSelection(7); h.editor.commands.insertContent(' more');
    const beforeLink=h.editor.getJSON(); h.button('url').click();
    h.element<HTMLInputElement>('#url-value').value='https://example.com/';
    h.element<HTMLInputElement>('#url-label').value='Example';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(h.editor.state.doc.textContent,'Before moreExample');
    h.button('undo').click(); assert.deepEqual(h.editor.getJSON(),beforeLink);
    h.button('undo').click(); assert.equal(h.editor.state.doc.textContent,'Before');
  } finally { h.dispose(); }
});

test('reopening a link dialog clears validation from an earlier rejected URL', () => {
  const h=harness([paragraph(text('Alpha',[{type:'link',attrs:{href:'https://example.com/'}}]))]);
  try {
    h.editor.commands.setTextSelection(2); h.button('url').click();
    const field=h.element<HTMLInputElement>('#url-value'); field.value='ftp://example.com/';
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(field.validity.customError,true);
    h.element('#url-cancel').click(); h.button('url').click();
    assert.equal(field.value,'https://example.com/');
    assert.equal(field.checkValidity(),true,'a valid saved link must not inherit the previous error');
    assert.equal(field.validationMessage,'');
  } finally { h.dispose(); }
});

test('link controls reject code selections and recover in ordinary text', () => {
  const h=harness([{type:'codeBlock',content:[text('const value = true;')]},paragraph(text('Ordinary text'))]);
  try {
    h.editor.commands.setTextSelection({from:1,to:6});const before=h.editor.getJSON();
    assert.equal(h.button('url').disabled,true);
    assert.equal(h.element<HTMLButtonElement>('#insert-link').disabled,true);
    h.editor.view.dom.dispatchEvent(new h.dom.window.KeyboardEvent('keydown',{key:'k',ctrlKey:true,shiftKey:true,bubbles:true,cancelable:true}));
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,false);
    assert.match(String(h.errors[0]),/ordinary text/i);
    assert.deepEqual(h.editor.getJSON(),before);
    h.editor.commands.setTextSelection(h.editor.state.doc.firstChild!.nodeSize+1);
    assert.equal(h.button('url').disabled,false);
    assert.equal(h.element<HTMLButtonElement>('#insert-link').disabled,false);
    h.button('url').click();assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,true);
  } finally { h.dispose(); }
});

test('URL validation keeps rejected addresses open and applies a canonical valid address', () => {
  const h=harness([paragraph(text('Alpha Beta'))]);
  try {
    h.editor.commands.setTextSelection({from:1,to:6});h.button('url').click();const before=h.editor.getJSON();
    const field=h.element<HTMLInputElement>('#url-value');
    for(const value of ['https://user:password@example.com/','https://example.com/'+ 'a'.repeat(2048)]){
      field.value=value;field.dispatchEvent(new h.dom.window.Event('input'));
      h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
      assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,true,'the rejected address must remain editable');
      assert.equal(field.validity.customError,true);assert.deepEqual(h.editor.getJSON(),before);
    }
    field.value='HTTPS://EXAMPLE.COM/path';field.dispatchEvent(new h.dom.window.Event('input'));
    h.element('#url-form').dispatchEvent(new h.dom.window.Event('submit',{bubbles:true,cancelable:true}));
    assert.equal(h.element<HTMLDialogElement>('#url-dialog').open,false);
    assert.equal(h.editor.getAttributes('link').href,'https://example.com/path');
    assert.equal(h.editor.state.doc.textContent,'Alpha Beta');
    h.button('url').click();assert.equal(field.value,'https://example.com/path');
  } finally { h.dispose(); }
});

test('Hide note bullets keeps nesting, block IDs, tasks and numbering through undo and reopen', () => {
  const item = (id: string, ...content: JSONContent[]) => ({ type: 'listItem', attrs: {id}, content });
  const row = (id: string) => ({type: 'paragraph', attrs: {id}, content: [text(id)]});
  const lists = [{type: 'bulletList', attrs: {id: 'page'}, content: [item('outer', row('parent'),
    {type: 'bulletList', attrs: {id: 'nested'}, content: [item('inner', row('child'))]},
    {type: 'orderedList', attrs: {id: 'numbers', start: 3}, content: [item('number', row('third'))]},
    {type: 'taskList', attrs: {id: 'tasks'}, content: [{type:'taskItem', attrs:{id:'task',checked:true}, content:[row('done')]}]},
  )]}];
  const h = harness(lists);
  try {
    const before = h.editor.getJSON();
    const button = h.button('hideBullets');
    button.click();
    const formatted = h.editor.getJSON();
    assert.equal(button.getAttribute('aria-pressed'), 'true');
    const saved = documentFromEditor(formatted, 'synthetic');
    const restored = documentToEditor(saved);
    const reopened = harness(restored.content!);
    try {
      const dom = reopened.editor.view.dom;
      assert.equal(dom.querySelectorAll('ul[data-hide-bullets="true"]').length, 2);
      assert.ok(dom.querySelector('ul[data-hide-bullets] > li > ul[data-hide-bullets] > li'));
      assert.ok(dom.querySelector('ol[start="3"] > li'));
      assert.ok(dom.querySelector('li[data-checked="true"]'));
      reopened.button('hideBullets').click();
      assert.equal(dom.querySelectorAll('[data-hide-bullets]').length, 0);
    } finally { reopened.dispose(); }
    assert.ok(h.editor.commands.undo());
    assert.deepEqual(h.editor.getJSON(), before);
    assert.ok(h.editor.commands.redo());
    assert.deepEqual(h.editor.getJSON(), formatted);
  } finally { h.dispose(); }
});
