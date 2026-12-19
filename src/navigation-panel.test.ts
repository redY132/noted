import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { initializeNavigation, navigationMarkup, folderAncestors, graphPositions, graphWindow, graphCapacity } from './navigation-panel.ts';
import { folderAppearance, folderIconMarkup, validFolderIcon } from './folder-appearance.ts';
import type { Folder, NoteSummary, DashboardEdge } from './model.ts';
const id = (n: number) => `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
const note = (n: number): NoteSummary => ({ id: id(n), title: `Synthetic note ${n}`, folderId: id(1), tags: [], revision: 1, createdAt: '2026-11-05T00:00:00Z', updatedAt: '2026-11-05T00:00:00Z' });
const folders: Folder[] = [{ id: id(1), name: 'Parent', parentId: null }, { id: id(2), name: 'Child', parentId: id(1) }, { id: id(3), name: 'Leaf', parentId: id(2) }, { id: id(4), name: 'Empty', parentId: null }];
const delay = (ms = 120) => new Promise(resolve => setTimeout(resolve, ms));
async function waitUntil(condition: () => boolean) {
  const deadline = Date.now() + 5000;
  while (!condition()) { assert.ok(Date.now() < deadline, 'Navigation fixture did not reach the expected state'); await delay(10); }
}
function setup(edges: (ids: string[]) => Promise<DashboardEdge[]> = async () => [], open: () => Promise<boolean> = async () => true, parentNotes?: (folder:string,cursor:number)=>Promise<{items:NoteSummary[];total:number;nextCursor:number|null}>,reduced=false) {
  const dom = new JSDOM(`${navigationMarkup}<button data-panel-toggle="navigation">Browse</button><main><div id="editor" tabindex="0">Synthetic writer</div></main>`, { url: 'http://localhost', pretendToBeVisual: true });
  for (const [key, value] of Object.entries({ window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement, Element: dom.window.Element, localStorage: dom.window.localStorage, innerWidth: 1200, innerHeight: 800, requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window), cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window) })) Object.defineProperty(globalThis, key, { value, configurable: true });
  const root = document.querySelector<HTMLElement>('#navigation-panel')!, selected: unknown[] = [];
  if(reduced){const media=new dom.window.EventTarget();Object.assign(media,{matches:true});Object.defineProperty(dom.window,'matchMedia',{value:()=>media});}
  const ui = initializeNavigation(root, { select: value => selected.push(value), open, close: () => ui.setOpen(false), focusEditor: () => document.querySelector<HTMLElement>('#editor')!.focus(), edges, parentNotes });
  ui.setOpen(true); ui.choose('all');
  return { dom, ui, root, selected, close() { ui.destroy(); dom.window.close(); } };
}
test('edge arrival and canvas resize preserve existing graph hit targets',async()=>{
 const pending:Array<(pairs:DashboardEdge[])=>void>=[];const h=setup(()=>new Promise(resolve=>pending.push(resolve)));
 try{
  h.ui.setNotes([note(100),note(101)],2,null);await waitUntil(()=>pending.length>0);
  const target=document.querySelector(`[data-folder-graph-note="${id(100)}"]`)!;
  pending[0]([{a:id(100),b:id(101),forward:0,reverse:0,strength:1}]);await delay();
  assert.equal(document.querySelector(`[data-folder-graph-note="${id(100)}"]`),target,'an async link update must not replace an unchanged hit target');
  Object.defineProperty(document.querySelector('#folder-graph-canvas'),'clientWidth',{value:420,configurable:true});
  window.dispatchEvent(new window.Event('resize'));await delay();
  assert.equal(document.querySelector(`[data-folder-graph-note="${id(100)}"]`),target,'resizing must not replace an unchanged hit target');
 }finally{h.close();}
});
test('reduced-motion busy graphs preserve separated targets while shrinking from a larger canvas',async()=>{
 const h=setup(async ids=>ids.slice(1).map((b,i)=>({a:ids[i],b,forward:0,reverse:0,strength:1})),undefined,undefined,true);
 let width=506,height=768;
 try{
  const canvas=document.querySelector<HTMLElement>('#folder-graph-canvas')!;Object.defineProperties(canvas,{clientWidth:{get:()=>width},clientHeight:{get:()=>height}});
  h.ui.setFolders(folders,id(1));h.ui.choose(id(1));h.ui.setNotes(Array.from({length:95},(_,i)=>note(100+i)),95,null);
  for(const [w,hh]of [[506,768],[459,588],[320,588],[216,436],[374,119]]){
   width=w;height=hh;window.dispatchEvent(new window.Event('resize'));await delay(180);
   const positions=[...document.querySelectorAll<HTMLElement>('[data-folder-graph-note]')].map(el=>({x:parseFloat(el.style.left),y:parseFloat(el.style.top)}));
   assert.equal(positions.length,Math.min(60,graphCapacity(width,height)));assert.equal(canvas.dataset.simulating,'false');
   for(const p of positions)assert.ok(p.x>=24&&p.x<=width-24&&p.y>=24&&p.y<=height-24);
   for(let i=0;i<positions.length;i++)for(let j=i+1;j<positions.length;j++)assert.ok(Math.hypot(positions[i].x-positions[j].x,positions[i].y-positions[j].y)>=44,`Targets overlap after shrink to ${width}×${height}`);
  }
 }finally{h.close();}
});

test('an arriving edge update preserves a running node drag and suppresses its click',async()=>{
 const pending:Array<(pairs:DashboardEdge[])=>void>=[];let opened=0;
 const h=setup(()=>new Promise(resolve=>pending.push(resolve)),async()=>{opened++;return true;});
 try{
  h.ui.setNotes([note(100),note(101)],2,null);await waitUntil(()=>pending.length>0);
  const canvas=document.querySelector<HTMLElement>('#folder-graph-canvas')!,target=document.querySelector<HTMLElement>(`[data-folder-graph-note="${id(100)}"]`)!;
  assert.equal(document.querySelector('#folder-graph')!.getAttribute('aria-busy'),'true');
  target.dispatchEvent(new window.MouseEvent('pointerdown',{bubbles:true,clientX:10,clientY:10,button:0}));
  canvas.dispatchEvent(new window.MouseEvent('pointermove',{bubbles:true,clientX:50,clientY:60}));
  pending[0]([{a:id(100),b:id(101),forward:0,reverse:0,strength:1}]);await delay(20);
  canvas.dispatchEvent(new window.MouseEvent('pointermove',{bubbles:true,clientX:100,clientY:100}));
  assert.equal(target.style.left,'100px');assert.equal(document.querySelector('#folder-graph')!.getAttribute('aria-busy'),'false');
  canvas.dispatchEvent(new window.MouseEvent('pointerup',{bubbles:true}));target.dispatchEvent(new window.MouseEvent('click',{bubbles:true,detail:1}));await delay(10);
  assert.equal(opened,0);h.ui.setOpen(false);assert.equal(document.querySelector('#folder-graph')!.getAttribute('aria-busy'),'false');
 }finally{h.close();}
});

test('hierarchy expands at the selected branch and has a keyboard path back to its parent', () => {
  const h = setup();
  try {
    h.ui.setFolders(folders, 'all'); assert.equal(document.querySelector(`[data-folder="${id(2)}"]`), null);
    document.querySelector<HTMLButtonElement>(`[data-folder="${id(1)}"]`)!.click();
    assert.deepEqual(h.selected, [id(1)]); assert.ok(document.querySelector(`[data-folder="${id(2)}"]`));
    const child = document.querySelector<HTMLButtonElement>(`[data-folder="${id(2)}"]`)!; child.focus();
    child.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    assert.ok(document.querySelector(`[data-folder="${id(3)}"]`));
    document.querySelector<HTMLButtonElement>(`[data-folder="${id(3)}"]`)!.focus();
    document.activeElement!.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    assert.equal((document.activeElement as HTMLElement).dataset.folder, id(2));
    assert.deepEqual(folderAncestors(folders, id(3)), [id(1), id(2), id(3)]);
    const search = document.querySelector<HTMLInputElement>('#search')!; search.focus();
    const composing = new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, isComposing: true }); search.dispatchEvent(composing);
    assert.equal(composing.defaultPrevented, false); assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden, false); assert.equal(document.activeElement, search);
  } finally { h.close(); }
});

test('folder navigation preserves unchanged rows and lets a reader jump to any ancestor', () => {
  const h = setup();
  try {
    h.ui.setFolders(folders,'all');
    const row = (folder:string) => h.root.querySelector<HTMLButtonElement>('[data-folder="'+folder+'"]')!;
    const parent = row(id(1)), search = h.root.querySelector('#search');
    parent.click();
    assert.equal(row(id(1)), parent);
    const child = row(id(2));
    h.ui.setFolders([...folders], id(1));
    assert.equal(row(id(2)), child);
    child.click();
    row(id(3)).click();
    h.root.querySelector<HTMLButtonElement>('[data-ancestor="'+id(1)+'"]')!.click();
    assert.equal(h.selected.at(-1), id(1));
    assert.equal(h.root.querySelector('#search'), search);
    assert.equal(document.activeElement, row(id(1)));
  } finally { h.close(); }
});

test('progressive directories start collapsed and Back reverses each level without retaining ancestors', () => {
  const h=setup();
  try {
    h.ui.setFolders(folders,'all');h.ui.setOpen(false);h.ui.setOpen(true);
    assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden,true);
    document.querySelector<HTMLButtonElement>('[data-folder="'+id(1)+'"]')!.click();
    assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden,false);
    assert.ok(document.querySelector('#folder-children [data-folder="'+id(2)+'"]'));
    assert.equal(document.querySelector('[data-folder="'+id(3)+'"]'),null);
    document.querySelector<HTMLButtonElement>('[data-folder="'+id(2)+'"]')!.click();
    assert.equal(document.querySelector('[data-folder="'+id(1)+'"]'),null);
    assert.ok(document.querySelector('#folder-children [data-folder="'+id(3)+'"]'));
    document.querySelector<HTMLButtonElement>('[data-folder="'+id(3)+'"]')!.click();
    assert.equal(document.querySelector('[data-folder="'+id(2)+'"]'),null);
    for(const expected of [id(2),id(1),'all']) {
      document.querySelector<HTMLButtonElement>('#navigation-back')!.click();
      assert.equal(h.selected.at(-1),expected);
    }
    assert.equal(h.root.dataset.explorerExpanded,'true');
    assert.equal(document.querySelector<HTMLElement>('#folder-graph')!.inert,false);
  } finally {h.close();}
});
test('directory keys traverse note titles and mixed parent rows while leaving search and modifier keys alone',async()=>{
 const h=setup(undefined,undefined,async()=>({items:[note(500),note(501)],total:2,nextCursor:null}));
 const key=(name:string,flags={})=>{const e=new window.KeyboardEvent('keydown',{key:name,bubbles:true,cancelable:true,...flags});document.activeElement!.dispatchEvent(e);return e;};
 try{
  h.ui.setFolders(folders,id(1));h.ui.choose(id(1));h.ui.setNotes(Array.from({length:95},(_,i)=>note(100+i)),95,null);
  document.querySelector('#note-list')!.innerHTML=Array.from({length:95},(_,i)=>`<button data-note="${id(100+i)}">Generated title ${i}</button>`).join('');
  const titles=[...document.querySelectorAll<HTMLElement>('#note-list [data-note]')];titles[0].focus();key('ArrowDown');assert.equal(document.activeElement,titles[1]);key('End');assert.equal(document.activeElement,titles.at(-1));key('Home');assert.equal(document.activeElement,titles[0]);key('ArrowUp');assert.equal(document.activeElement,titles[0]);
  assert.equal(key('End',{shiftKey:true}).defaultPrevented,false);assert.equal(document.activeElement,titles[0]);
  const search=document.querySelector<HTMLInputElement>('#search')!;search.focus();assert.equal(key('ArrowDown').defaultPrevented,false);assert.equal(document.activeElement,search);
  h.ui.choose('all');h.ui.choose(id(2));await waitUntil(()=>document.querySelectorAll('[data-explorer-parent-note]').length===2);
  const folder=document.querySelector<HTMLElement>('#folders [data-folder]')!,files=[...document.querySelectorAll<HTMLElement>('[data-explorer-parent-note]')];folder.focus();key('ArrowDown');assert.equal(document.activeElement,files[0]);key('End');assert.equal(document.activeElement,files[1]);key('Home');assert.equal(document.activeElement,folder);
 }finally{h.close();}
});

test('failed note opening retains the explorer and closing stops its graph', async () => {
  const h=setup(undefined,async()=>false);
  try {
    h.ui.setNotes([note(100)],1,null);await delay();
    document.querySelector<HTMLButtonElement>('[data-folder-graph-note]')!.click();await delay(10);
    assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden,false);
    h.ui.setOpen(false);
    assert.equal(document.querySelector<HTMLElement>('#folder-graph-canvas')!.dataset.simulating,'false');
  } finally {h.close();}
});
test('long lists keep the focused note in the bounded graph and survive an async edge refresh', async () => {
  const calls: string[][] = [], h = setup(async ids => { calls.push(ids); return []; });
  try {
    h.ui.setFolders(folders, id(1));
    const notes = Array.from({ length: 95 }, (_, i) => note(100 + i));
    document.querySelector('#note-list')!.innerHTML = notes.map(n => `<div class="note-card-shell"><button data-note="${n.id}">${n.title}</button></div>`).join('');
    h.ui.setNotes(notes, 95, null); await delay();
    document.querySelector<HTMLButtonElement>(`[data-note="${notes[94].id}"]`)!.focus();
    await delay(); assert.ok(document.querySelector(`[data-folder-graph-note="${notes[94].id}"].highlighted`));
    assert.ok(calls.every(ids => ids.length <= 60));
    const focusNotifications: string[] = [];
    document.querySelector('#folder-graph-nodes')!.addEventListener('focusin', () => focusNotifications.push('focus'));
    const node = document.querySelector<HTMLButtonElement>(`[data-folder-graph-note="${notes[94].id}"]`)!; node.focus();
    document.querySelector<HTMLButtonElement>('#folder-graph-refresh')!.click(); await delay();
    assert.equal((document.activeElement as HTMLElement).dataset.folderGraphNote, notes[94].id);
    assert.equal(focusNotifications.length, 1, 'Unchanged connection refresh must not repeat keyboard focus announcements');
    let statusWrites = 0;
    const statusObserver = new h.dom.window.MutationObserver(records => { statusWrites += records.length; });
    statusObserver.observe(document.querySelector('#folder-graph-summary')!, { childList: true });
    window.dispatchEvent(new window.Event('resize')); await delay(); statusObserver.disconnect();
    assert.equal(statusWrites, 0, 'Layout-only updates must not repeat an unchanged live summary');
    h.ui.setNotes(notes.map(n => n.id === notes[94].id ? { ...n, title: 'Renamed synthetic note' } : n), 95, notes[94].id); await delay();
    assert.equal(document.querySelector(`[data-folder-graph-note="${notes[94].id}"]`)!.getAttribute('aria-label'), 'Open Renamed synthetic note');
    h.ui.setOpen(false); assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.inert, true);
  } finally { h.close(); }
});
test('the previous directory keeps its files, pages them, and stays visible after opening one', async () => {
  const requests:unknown[]=[];
  const h=setup(undefined,async()=>true,async(folder,cursor)=>{requests.push([folder,cursor]);return{items:[note(101)],total:2,nextCursor:null};});
  try {
    h.ui.setFolders(folders,id(1));h.ui.choose(id(1));h.ui.setNotes([note(100)],2,null,1);
    h.ui.choose(id(2));
    assert.ok(document.querySelector(`[data-explorer-parent-note="${id(100)}"]`));
    assert.ok(document.querySelector(`[data-folder="${id(2)}"]`));
    document.querySelector<HTMLButtonElement>('[data-parent-more]')!.click();
    await waitUntil(()=>document.querySelectorAll('[data-explorer-parent-note]').length===2);
    assert.deepEqual(requests,[[id(1),1]]);assert.equal(document.querySelector('[data-parent-more]'),null);
    document.querySelector<HTMLButtonElement>(`[data-explorer-parent-note="${id(101)}"]`)!.click();await delay(10);
    assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden,false);
  } finally{h.close();}
});

test('obsolete parent-directory results cannot replace a newer level and failures can retry',async()=>{
  const pending:Array<{folder:string;resolve(value:{items:NoteSummary[];total:number;nextCursor:number|null}):void;reject(reason:Error):void}>=[];
  const h=setup(undefined,undefined,folder=>new Promise((resolve,reject)=>pending.push({folder,resolve,reject})));
  try {
    h.ui.setFolders(folders,id(2));await waitUntil(()=>pending.length===1);
    h.ui.choose(id(3));await waitUntil(()=>pending.length===2);
    pending[0].resolve({items:[note(100)],total:1,nextCursor:null});pending[1].reject(new Error('Synthetic directory failure'));
    await waitUntil(()=>document.querySelector('[data-parent-more]')?.textContent==='Retry loading notes');
    assert.equal(document.querySelector('[data-explorer-parent-note]'),null);
    document.querySelector<HTMLButtonElement>('[data-parent-more]')!.click();await waitUntil(()=>pending.length===3);
    pending[2].resolve({items:[note(101)],total:1,nextCursor:null});
    await waitUntil(()=>Boolean(document.querySelector(`[data-explorer-parent-note="${id(101)}"]`)));
    assert.equal(document.querySelector(`[data-explorer-parent-note="${id(100)}"]`),null);
  }finally{h.close();}
});

test('opening a note keeps the explorer available until explicitly closed', async () => {
  const h = setup();
  try {
    h.ui.setNotes([note(100)], 1, null); await delay();
    document.querySelector<HTMLButtonElement>('[data-folder-graph-note]')!.click(); await delay(10);
    h.ui.setActive(id(100));
    assert.equal(document.querySelector('[data-folder-graph-note]')!.getAttribute('aria-current'),'true');
    h.ui.noteOpened();
    document.querySelector('#editor')!.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    assert.equal(document.querySelector<HTMLElement>('#notes-panel')!.hidden, false);
    assert.equal(document.querySelector<HTMLElement>('#folder-graph')!.hidden, false);
    assert.equal(document.activeElement!.id, 'editor');
    h.ui.setOpen(false);
    assert.equal(document.querySelector<HTMLElement>('#folder-graph')!.inert, true);
    h.ui.setOpen(true);
    assert.equal(document.querySelector<HTMLElement>('#folder-graph')!.hidden, true);
  } finally { h.close(); }
});

test('leaving the graph restores the open note while keyboard focus keeps its own highlight', async () => {
  const h = setup();
  try {
    const notes = [note(100), note(101)];
    document.querySelector('#note-list')!.innerHTML = notes.map(n => `<div class="note-card-shell"><button data-note="${n.id}">${n.title}</button></div>`).join('');
    h.ui.setNotes(notes, 2, notes[0].id); await delay();
    const canvas = document.querySelector('#folder-graph-nodes')!;
    const other = document.querySelector<HTMLButtonElement>(`[data-folder-graph-note="${notes[1].id}"]`)!;
    const highlighted = () => document.querySelector<HTMLElement>('[data-folder-graph-note].highlighted')?.dataset.folderGraphNote;
    other.dispatchEvent(new window.Event('pointerover', { bubbles: true }));
    assert.equal(highlighted(), notes[1].id);
    canvas.dispatchEvent(new window.Event('pointerleave'));
    assert.equal(highlighted(), notes[0].id, 'An old pointer target must not remain highlighted after leaving');
    other.focus(); canvas.dispatchEvent(new window.Event('pointerleave'));
    assert.equal(highlighted(), notes[1].id, 'Leaving with the pointer must preserve keyboard focus');
    document.querySelector<HTMLButtonElement>('#folder-graph-refresh')!.focus();
    assert.equal(highlighted(), notes[0].id, 'Moving focus to another control must clear the graph target');
    assert.equal(document.querySelector('#folder-graph-caption')!.textContent, notes[0].title);
  } finally { h.close(); }
});

test('title and graph previews trace saved neighbors without selecting or opening them',async()=>{
  let opened=0;
  const notes=[note(100),note(101),note(102)];
  const h=setup(async()=>[{a:notes[1].id,b:notes[2].id,forward:0,reverse:0,strength:1}],async()=>{opened++;return true;},undefined,true);
  try{
    document.querySelector('#note-list')!.innerHTML=notes.map(n=>`<button data-note="${n.id}"><span>${n.title}</span></button>`).join('');
    h.ui.setNotes(notes,3,notes[0].id);await delay();
    const rows=[...document.querySelectorAll<HTMLElement>('[data-note]')];
    const positions=()=>[...document.querySelectorAll<HTMLElement>('[data-folder-graph-note]')].map(el=>[el.dataset.folderGraphNote,el.style.left,el.style.top]);
    const before=positions();
    const scene=document.querySelector('#folder-graph-canvas svg.browse-scene')!;
    const dots=Array.from(scene.querySelectorAll('circle'));
    assert.equal(dots.length,3);
    assert.ok(dots.every(dot=>dot.getAttribute('fill')?.startsWith('url(#folder-light-')));
    assert.ok(new Set(dots.map(dot=>dot.getAttribute('opacity'))).size>1);
    assert.equal(scene.querySelector('circle.focused')?.getAttribute('data-point'),notes[0].id);
    rows[1].querySelector('span')!.dispatchEvent(new window.MouseEvent('pointerover',{bubbles:true}));
    const path=document.querySelector('#folder-graph-canvas path')!;
    assert.ok(path.classList.contains('highlighted'));
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[2].id}"].related`));
    assert.equal(document.querySelector('[data-folder-graph-note][aria-current]')?.getAttribute('data-folder-graph-note'),notes[0].id);
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[1].id);
    assert.deepEqual(positions(),before,'Preview must not reposition an already visible graph');
    assert.equal(document.querySelector('#note-list')!.scrollTop,0);assert.equal(opened,0);assert.deepEqual(h.selected,[]);
    rows[1].dispatchEvent(new window.MouseEvent('pointerout',{bubbles:true,relatedTarget:document.querySelector('#note-list')}));
    assert.ok(!path.classList.contains('highlighted'),'Leaving a title for list whitespace clears its edges');
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[0].id);
    rows[1].focus();rows[2].dispatchEvent(new window.MouseEvent('pointerover',{bubbles:true}));
    rows[2].dispatchEvent(new window.MouseEvent('pointerout',{bubbles:true,relatedTarget:document.querySelector('#note-list')}));
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[1].id,'Pointer exit restores the keyboard target');
    document.querySelector<HTMLElement>('#search')!.focus();
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[0].id);
    assert.equal(opened,0);
  }finally{h.close();}
});

test('rapid preview changes and summary refresh keep the latest keyboard target until it leaves',async()=>{
  const notes=[note(100),note(101),note(102)],h=setup(undefined,undefined,undefined,true);
  try{
    document.querySelector('#note-list')!.innerHTML=notes.map(n=>`<button data-note="${n.id}">${n.title}</button>`).join('');
    h.ui.setNotes(notes,3,notes[0].id);await delay();
    const rows=[...document.querySelectorAll<HTMLElement>('[data-note]')];
    for(let i=0;i<12;i++)rows[i%3].dispatchEvent(new window.MouseEvent('pointerover',{bubbles:true}));
    rows[1].focus();h.ui.setNotes(notes,3,notes[0].id);await delay();
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[1].id);
    assert.equal(document.querySelector('#folder-graph-caption')!.textContent,notes[1].title);
    document.querySelector<HTMLElement>('#editor')!.focus();
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[0].id);
    h.ui.setOpen(false);h.ui.setOpen(true);h.ui.choose('all');await delay();
    assert.equal(document.querySelector('[data-folder-graph-note].highlighted')?.getAttribute('data-folder-graph-note'),notes[0].id);
  }finally{h.close();}
});

test('leaving a late-title preview restores the open note in a bounded graph',async()=>{
  const notes=Array.from({length:95},(_,i)=>note(100+i)),h=setup(undefined,undefined,undefined,true);
  try{
    document.querySelector('#note-list')!.innerHTML=notes.map(n=>`<button data-note="${n.id}">${n.title}</button>`).join('');
    h.ui.setNotes(notes,notes.length,notes[93].id);await delay();
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[93].id}"][aria-current=true]`));
    const late=document.querySelector<HTMLElement>(`[data-note="${notes[94].id}"]`)!;
    late.dispatchEvent(new window.MouseEvent('pointerover',{bubbles:true}));await delay();
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[94].id}"].highlighted`));
    late.dispatchEvent(new window.MouseEvent('pointerout',{bubbles:true,relatedTarget:document.querySelector('#note-list')}));await delay();
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[93].id}"].highlighted[aria-current=true]`),'A preview must not permanently displace the open note from the bounded graph');
    assert.ok(document.querySelectorAll('[data-folder-graph-note]').length<=60);
  }finally{h.close();}
});

test('stationary pointer events during keyboard scrolling cannot steal a focused graph preview',async()=>{
  const notes=Array.from({length:95},(_,i)=>note(100+i)),h=setup(undefined,undefined,undefined,true);
  try{
    document.querySelector('#note-list')!.innerHTML=notes.map(n=>`<button data-note="${n.id}">${n.title}</button>`).join('');
    h.ui.setNotes(notes,notes.length,notes[0].id);await delay();
    const rows=[...document.querySelectorAll<HTMLElement>('[data-note]')];
    rows[0].dispatchEvent(new window.MouseEvent('pointermove',{bubbles:true,clientX:55,clientY:65}));
    rows[94].focus();
    rows[10].dispatchEvent(new window.MouseEvent('pointerover',{bubbles:true,clientX:55,clientY:65}));
    rows[10].dispatchEvent(new window.MouseEvent('pointermove',{bubbles:true,clientX:55,clientY:65}));
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[94].id}"].highlighted`));
    rows[10].dispatchEvent(new window.MouseEvent('pointermove',{bubbles:true,clientX:60,clientY:65}));
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[10].id}"].highlighted`),'Real pointer movement must resume pointer preview');
    rows[10].dispatchEvent(new window.MouseEvent('pointerout',{bubbles:true,relatedTarget:document.querySelector('#note-list')}));
    assert.ok(document.querySelector(`[data-folder-graph-note="${notes[94].id}"].highlighted`));
  }finally{h.close();}
});
test('late graph results cannot overwrite another collection and failed requests can retry', async () => {
  const pending: Array<{ resolve(value: DashboardEdge[]): void; reject(error: Error): void }> = [];
  const h = setup(() => new Promise((resolve, reject) => pending.push({ resolve, reject })));
  try {
    h.ui.setNotes([note(100), note(101)], 2, null); await waitUntil(() => pending.length >= 1);
    h.ui.setNotes([note(200)], 1, null); await waitUntil(() => pending.length >= 2);
    pending[0].resolve([{ a: id(100), b: id(101), forward: 0, reverse: 0, strength: 1 }]);
    pending[1].reject(new Error('Synthetic failure')); await delay(10);
    assert.match(document.querySelector('#folder-graph-summary')!.textContent!, /could not load/);
    assert.equal(document.querySelectorAll('#folder-graph-canvas line').length, 0);
    document.querySelector<HTMLButtonElement>('#folder-graph-refresh')!.click(); await waitUntil(() => pending.length >= 3); pending[2].resolve([]); await delay(10);
    assert.match(document.querySelector('#folder-graph-summary')!.textContent!, /1 of 1 notes/);
    h.ui.setNotes([], 0, null); await delay(30); assert.match(document.querySelector('#folder-graph-summary')!.textContent!, /no notes yet/);
    h.ui.loading(); assert.equal(document.querySelector('#notes-panel')!.getAttribute('aria-busy'), 'true');
    h.ui.failed(); assert.match(document.querySelector('#collection-status')!.textContent!, /Select the collection again/);
  } finally { h.close(); }
});
test('graph windows preserve source order, include late hovered notes, and leave room for native hit targets', () => {
  const notes = Array.from({ length: 100 }, (_, i) => note(i + 100));
  assert.equal(graphWindow(notes, notes[99].id, 60).length, 60); assert.equal(graphWindow(notes, notes[99].id, 60).at(-1)!.id, notes[99].id);
  for (const [width, height] of [[180, 200], [300, 300], [410, 410]]) {
    const capacity = graphCapacity(width, height), positions = graphPositions(capacity, width, height);
    assert.ok(positions.every(p => p.x >= 22 && p.x <= width - 22 && p.y >= 22 && p.y <= height - 22));
    for (let i = 0; i < positions.length; i++) for (let j = i + 1; j < positions.length; j++) assert.ok(Math.hypot(positions[i].x - positions[j].x, positions[i].y - positions[j].y) >= 44);
    const denseEdges = Array.from({ length: capacity }, (_, a) => Array.from({ length: a }, (_, b) => ({ a, b }))).flat();
    const dense = graphPositions(capacity, width, height, denseEdges);
    for (let i = 0; i < dense.length; i++) for (let j = i + 1; j < dense.length; j++) assert.ok(Math.hypot(dense[i].x - dense[j].x, dense[i].y - dense[j].y) >= 44, 'Dense connections must not collapse hit targets');
  }
  assert.equal(notes.length, 100);
});
test('device folder icons survive rename, reject markup and retain session fallback when writes fail', () => {
  const h = setup();
  try {
    assert.equal(validFolderIcon('<script>'), false); assert.ok(!folderIconMarkup('<script>').includes('<script>'));
    assert.equal(folderAppearance.set(id(1), 'book'), true); assert.equal(folderAppearance.get(id(1)), 'book');
    h.ui.setFolders([{ ...folders[0], name: 'Renamed folder' }], id(1)); assert.match(document.querySelector('[data-folder]')!.textContent!, /Unfiled/);
    assert.equal(folderAppearance.get(id(1)), 'book');
    h.dom.window.Storage.prototype.setItem = () => { throw new Error('Restricted'); };
    assert.equal(folderAppearance.set(id(1), 'leaf'), false); assert.equal(folderAppearance.get(id(1)), 'leaf');
  } finally { h.close(); }
});
