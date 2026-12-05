import type { Folder, NoteSummary, PairState } from './model.ts';
import { folderAppearance, folderIconMarkup } from './folder-appearance.ts';
import { forceSimulation, forceCollide, forceManyBody, forceX, forceY, forceLink } from 'd3-force';

export type Collection = 'all' | string | null;
const escape = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
export const navigationMarkup = `
<aside id="navigation-panel" class="dynamic-navigation" aria-label="Workspace navigation">
 <svg class="directory-branch" aria-hidden="true"><path/></svg>
 <div class="navigation-tree">
  <header class="navigation-heading"><span>Browse notes</span><button type="button" id="navigation-close" aria-label="Close navigation">×</button></header>
  <button type="button" class="primary" id="new-note">New note <kbd>Ctrl N</kbd></button>
  <nav class="navigation" aria-label="Collections"><button type="button" class="nav-item selected" id="all-notes" aria-current="true">All notes <small id="total-count">0</small></button><button type="button" class="nav-item" id="daily-note">Today's note</button></nav>
  <div class="section-label">Folders<button type="button" id="add-folder" aria-label="Create folder" title="Create folder">+</button></div>
  <nav id="folders" class="folders" aria-label="Folders"><div id="directory-folders"></div><div id="directory-notes"></div></nav>
  <div class="library-actions"><button type="button" id="manage-folders">Manage folders</button><button type="button" id="open-trash">Trash</button><button type="button" id="open-review">Review notes</button><button type="button" id="open-study">Study notes</button><button type="button" id="open-agent">Agent access</button></div>
  <div class="sidebar-bottom"><span id="workspace-label">Local workspace</span><button type="button" id="workspace-info" aria-label="Workspace details" title="Workspace details">ⓘ</button></div>
 </div>
 <section id="notes-panel" class="collection-directory" aria-label="Notes">
  <header class="list-heading"><div><nav class="folder-path" aria-label="Folder path"><span id="folder-ancestors"></span><button type="button" id="navigation-back">Back to folders</button></nav><h1 id="collection-title">All notes</h1><span id="list-description">Recently written</span></div><span id="list-count">0</span></header>
  <div class="collection-actions"><button type="button" id="customize-folder" hidden>Customize folder</button><button type="button" id="collection-new-note">New note</button></div>
  <label class="collection-search" for="search"><span id="collection-search-label">Find in this collection</span><input id="search" type="search" placeholder="Search notes" aria-label="Search notes" autocomplete="off"></label>
  <p id="collection-status" role="status" hidden></p><div id="note-list" class="note-list" aria-label="Notes in this collection"></div>
 </section>
 <section id="folder-graph" class="folder-graph" aria-label="Collection graph">
  <header><h2>Saved connections</h2><button type="button" id="folder-graph-refresh" aria-label="Refresh collection graph" title="Refresh collection graph">↻</button></header>
  <p id="folder-graph-summary" role="status"></p>
  <div id="folder-graph-canvas" class="folder-graph-canvas"><svg aria-hidden="true" width="100%" height="100%"></svg><div id="folder-graph-nodes"></div></div>
  <p id="folder-graph-caption">Hover or focus a note to locate it.</p>
 </section>
</aside>`;

export function folderAncestors(folders: Folder[], id: Collection): string[] {
  const path: string[] = [], seen = new Set<string>();
  while (id && id !== 'all' && !seen.has(id)) {
    seen.add(id); const folder = folders.find(f => f.id === id); if (!folder) break;
    path.unshift(id); id = folder.parentId;
  }
  return path;
}
export function graphWindow(notes: NoteSummary[], highlighted: string | null, capacity: number) {
  const items = notes.slice(0, Math.max(1, Math.min(60, capacity)));
  const note = notes.find(n => n.id === highlighted);
  if (note && !items.some(n => n.id === note.id)) items.splice(items.length - 1, 1, note);
  return items;
}
export function graphCapacity(width: number, height: number) {
  return Math.max(1, Math.min(60, Math.floor(Math.floor((width - 8) / 50) * Math.floor((height - 8) / 50) * .65)));
}
function boundNodes(nodes:{x:number;y:number}[],width:number,height:number){for(const node of nodes){node.x=Math.max(24,Math.min(Math.max(24,width-24),node.x));node.y=Math.max(24,Math.min(Math.max(24,height-24),node.y));}}
export function graphPositions(count: number, width: number, height: number, edges: { a: number; b: number }[] = []) {
  const nodes = Array.from({ length: count }, (_, index) => ({ id: String(index), x: width / 2 + Math.cos(index * 2.39996) * Math.sqrt(index) * 24, y: height / 2 + Math.sin(index * 2.39996) * Math.sqrt(index) * 24 }));
  const simulation = forceSimulation(nodes).stop().force('collision', forceCollide(25).iterations(5)).force('charge', forceManyBody().strength(-25))
    .force('x', forceX(width / 2).strength(.025)).force('y', forceY(height / 2).strength(.025))
    .force('links', forceLink(edges.map(e => ({ source: String(e.a), target: String(e.b) }))).id(n => (n as typeof nodes[number]).id).distance(62).strength(.12));
  // A finite solve leaves the writing path free of a continuous animation loop.
  for (let step = 0; step < 180; step++) { simulation.tick(); for (const n of nodes) { n.x = Math.max(24, Math.min(width - 24, n.x)); n.y = Math.max(24, Math.min(height - 24, n.y)); } }
  return nodes.map(n => ({ x: n.x, y: n.y }));
}
interface NavigationOptions {
  select(collection: Collection): void;
  open(id: string): Promise<boolean>;
  close(): void;
  focusEditor(): void;
  edges(ids: string[]): Promise<PairState[]>;
  parentNotes?(folder: string, cursor: number): Promise<{items: NoteSummary[]; total: number; nextCursor: number | null}>;
}
export function initializeNavigation(root: HTMLElement, options: NavigationOptions) {
  const $ = <T extends HTMLElement>(s: string) => root.querySelector<T>(s)!;
  const directory = $('.navigation-tree'), popup = $('#notes-panel'), graph = $('#folder-graph'), canvas = $('#folder-graph-canvas');
  const children = document.createElement('nav'); children.id = 'folder-children'; children.className = 'folders'; children.setAttribute('aria-label','Child folders');
  popup.querySelector('.collection-actions')!.before(children);
  const parentButton = document.createElement('button'); parentButton.type = 'button'; parentButton.id = 'directory-parent'; parentButton.textContent = 'Back';
  directory.querySelector('.navigation-heading')!.after(parentButton);
  let folders: Folder[] = [], selected: Collection = 'all', notes: NoteSummary[] = [], total = 0, active: string | null = null, highlighted: string | null = null;
  let open = false, browsing = false, epoch = 0, frame = 0, edgeKey = '', layoutKey = '', edgeError = false, loading = false, destroyed = false;
  let edgeTimer: ReturnType<typeof setTimeout> | undefined;
  let edges: PairState[] = [], shown: NoteSummary[] = [];
  type GraphNode = {id:string;x:number;y:number;vx?:number;vy?:number;fx?:number|null;fy?:number|null};
  let nodes: GraphNode[] = [], simulation: ReturnType<typeof forceSimulation<GraphNode>> | null = null;
  let drag: {id:string;pointer:number;x:number;y:number;moved:boolean} | null = null, suppressClick: string | null = null;
  const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const animations = new Set<Animation>(), ghosts = new Set<HTMLElement>(), cleanup: (()=>void)[] = [];
  let transitionEpoch = 0;
  let nodeMarkupKey='';
  let pointerPreview: string | null = null;
  let pointerDriven=true, lastPointer:{x:number;y:number}|null=null;
  let pendingListSlide = 0;
  let notesQuery = '';
  const previousMarkup = new WeakMap<HTMLElement, string>();
  function updateRows(container: HTMLElement, markup: string) {
    if (previousMarkup.get(container) === markup) return;
    container.innerHTML = markup;
    previousMarkup.set(container, markup);
  }
  type DirectoryPage = {folder: string; items: NoteSummary[]; total: number; nextCursor: number | null; loading: boolean; failed: boolean};
  let parentPage: DirectoryPage | null = null, currentCursor: number | null = null, currentLoaded = false;
  function listen(target: EventTarget, name: string, action: EventListener) { target.addEventListener(name,action); cleanup.push(()=>target.removeEventListener(name,action)); }
  function text(selector:string,value:string) { if($(selector).textContent!==value) $(selector).textContent=value; }
  function stopMotion() {
    ++transitionEpoch;
    for(const animation of animations) animation.cancel(); animations.clear();
    for(const ghost of ghosts) ghost.remove(); ghosts.clear();
  }
  function animate(element:HTMLElement, frames:Keyframe[], duration=380) {
    if(motion?.matches || !element.animate) return;
    const animation=element.animate(frames,{duration,easing:'cubic-bezier(.22,.8,.25,1)'});
    animations.add(animation); void animation.finished.catch(()=>{}).finally(()=>animations.delete(animation));
    return animation;
  }
  function stopGraph() { simulation?.stop(); simulation=null; canvas.dataset.simulating='false'; drag=null; }
  function ghostOf(element:HTMLElement) {
    const ghost=element.cloneNode(true) as HTMLElement;
    ghost.removeAttribute('id'); for(const child of ghost.querySelectorAll('[id]')) child.removeAttribute('id');
    for(const child of [ghost,...ghost.querySelectorAll<HTMLElement>('*')]) {
      for(const attr of ['data-folder','data-note','data-explorer-parent-note','data-parent-more','data-folder-graph-note','data-note-target','data-connect-source','aria-controls','aria-labelledby','for'])child.removeAttribute(attr);
    }
    ghost.inert=true; ghost.setAttribute('aria-hidden','true'); ghost.classList.add('explorer-ghost'); ghosts.add(ghost); return ghost;
  }
  function graphArrival() {
    if(!open || !browsing || destroyed || motion?.matches || !canvas.animate) return;
    const source=document.querySelector<HTMLElement>('#header-connection-handle button'), target=canvas.getBoundingClientRect();
    if(!source || !target.width) return;
    const from=source.getBoundingClientRect(), ghost=ghostOf(source);
    Object.assign(ghost.style,{position:'fixed',left:from.left+'px',top:from.top+'px',width:from.width+'px',height:from.height+'px',zIndex:'100'});
    document.body.append(ghost);
    const dx=target.left+target.width/2-from.left-from.width/2, dy=target.top+target.height/2-from.top-from.height/2;
    const flight=animate(ghost,[{transform:'translate(0,0) scale(1)',opacity:1},{transform:'translate('+dx+'px,'+dy+'px) scale(1.2)',opacity:1,offset:.65},{transform:'translate('+dx+'px,'+dy+'px) scale(4)',opacity:0}],600);
    const previous=source.style.visibility; source.style.visibility='hidden';
    void flight?.finished.catch(()=>{}).finally(()=>{source.style.visibility=previous;ghost.remove();ghosts.delete(ghost);});
    animate(canvas,[{transform:'scale(.04)',opacity:0},{transform:'scale(.04)',opacity:0,offset:.45},{transform:'scale(1)',opacity:1}],600);
  }
  function paintHighlight() {
    const id=highlighted??active;
    const related=new Set(edges.filter(e=>e.connected&&(e.a===id||e.b===id)).flatMap(e=>[e.a,e.b]));
    for(const button of root.querySelectorAll<HTMLElement>('[data-folder-graph-note]')) {
      button.classList.toggle('highlighted',button.dataset.folderGraphNote===id);
      button.classList.toggle('related',button.dataset.folderGraphNote!==id&&related.has(button.dataset.folderGraphNote!));
      if(button.dataset.folderGraphNote===active)button.setAttribute('aria-current','true');else button.removeAttribute('aria-current');
    }
    for(const path of canvas.querySelectorAll<SVGPathElement>('path[data-a]')) path.classList.toggle('highlighted',path.dataset.a===id||path.dataset.b===id);
    for(const row of root.querySelectorAll<HTMLElement>('[data-note]')) row.classList.toggle('graph-highlight',row.dataset.note===id);
    text('#folder-graph-caption',notes.find(n=>n.id===id)?.title || (notes.length?'Hover or focus a note to locate it.':'Create a note to start this collection.'));
  }
  function draw() {
    const width=canvas.clientWidth||300,height=canvas.clientHeight||300,byId=new Map(nodes.map(n=>[n.id,n]));
    boundNodes(nodes,width,height);
    for(const node of nodes) {
      const button=root.querySelector<HTMLElement>('[data-folder-graph-note="'+node.id+'"]');
      if(button){button.style.left=node.x+'px';button.style.top=node.y+'px';}
    }
    const svg=canvas.querySelector('svg')!;svg.setAttribute('viewBox','0 0 '+width+' '+height);
    svg.innerHTML=edges.filter(e=>e.connected&&byId.has(e.a)&&byId.has(e.b)).map(e=>{
      const a=byId.get(e.a)!,b=byId.get(e.b)!,dx=b.x-a.x,dy=b.y-a.y;
      const preview=highlighted??active;
      return '<path data-a="'+escape(e.a)+'" data-b="'+escape(e.b)+'" class="'+(e.a===preview||e.b===preview?'highlighted':'')+'" d="M'+a.x+' '+a.y+' Q'+((a.x+b.x)/2-dy*.12)+' '+((a.y+b.y)/2+dx*.12)+' '+b.x+' '+b.y+'" fill="none"/>';
    }).join('');
  }
  function graphLayout() {
    if(!open || !browsing || destroyed) return;
    const width=canvas.clientWidth||300,height=canvas.clientHeight||300;
    const key=JSON.stringify([width,height,shown.map(n=>[n.id,n.title]),edges.filter(e=>e.connected).map(e=>[e.a,e.b])]);
    if(layoutKey!==key) {
      const gesture=drag;
      stopGraph();layoutKey=key;
      const old=new Map(nodes.map(n=>[n.id,n]));
      nodes=shown.map((n,i)=>({id:n.id,x:old.get(n.id)?.x??width/2+Math.cos(i*2.39996)*Math.sqrt(i)*24,y:old.get(n.id)?.y??height/2+Math.sin(i*2.39996)*Math.sqrt(i)*24}));
      drag=gesture&&nodes.some(n=>n.id===gesture.id)?gesture:null;
      const dragged=drag?.moved?nodes.find(n=>n.id===drag!.id):null;
      if(dragged){dragged.fx=dragged.x;dragged.fy=dragged.y;}
      const nextMarkupKey=JSON.stringify(shown.map(n=>[n.id,n.title]));
      if(nodeMarkupKey!==nextMarkupKey){
      nodeMarkupKey=nextMarkupKey;
      const focused=(document.activeElement as HTMLElement)?.dataset.folderGraphNote;
      $('#folder-graph-nodes').innerHTML=shown.map(n=>'<button type="button" class="folder-graph-node" data-folder-graph-note="'+escape(n.id)+'" data-note-target="'+escape(n.id)+'" aria-label="Open '+escape(n.title||'Untitled')+'" title="'+escape(n.title||'Untitled')+'"><span aria-hidden="true"></span></button>').join('');
      if(focused) root.querySelector<HTMLElement>('[data-folder-graph-note="'+focused+'"]')?.focus({preventScroll:true});
      }
      const ids=new Set(nodes.map(n=>n.id));
      simulation=forceSimulation(nodes).stop().alphaDecay(.07)
        .force('collision',forceCollide(25).iterations(3)).force('charge',forceManyBody().strength(-35))
        .force('x',forceX(width/2).strength(.025)).force('y',forceY(height/2).strength(.025))
        .force('links',forceLink(edges.filter(e=>e.connected&&ids.has(e.a)&&ids.has(e.b)).map(e=>({source:e.a,target:e.b}))).id(n=>(n as GraphNode).id).distance(62).strength(.12));
      if(!nodes.length || motion?.matches || document.hidden){for(let i=0;i<140;i++){simulation.tick();boundNodes(nodes,width,height);}stopGraph();}
      else {canvas.dataset.simulating='true';simulation.on('tick',draw).on('end',()=>{canvas.dataset.simulating='false';}).restart();}
    }
    draw();paintHighlight();
    graph.setAttribute('aria-busy',String(loading));
    const count=edges.filter(e=>e.connected&&shown.some(n=>n.id===e.a)&&shown.some(n=>n.id===e.b)).length;
    text('#folder-graph-summary',edgeError?'Connections could not load. Refresh to retry.':!notes.length?'This collection has no notes yet.':shown.length+' of '+total+' notes · '+count+' saved connections'+(loading?' · Updating':''));
  }
  function updateGraph(force=false) {
    if(!open||!browsing||destroyed)return;
    shown=graphWindow(notes,highlighted??active,graphCapacity(canvas.clientWidth||300,canvas.clientHeight||300));
    const key=shown.map(n=>n.id).join(',');
    graphLayout();if(key===edgeKey&&!force)return;
    const changed=key!==edgeKey;
    edgeKey=key;const request=++epoch;clearTimeout(edgeTimer);if(changed)edges=[];loading=!!shown.length;edgeError=false;graphLayout();
    if(!shown.length)return;
    edgeTimer=setTimeout(()=>void options.edges(shown.map(n=>n.id)).then(value=>{
      if(request!==epoch||!open||!browsing||destroyed)return;
      edges=value;loading=false;graphLayout();
    },()=>{if(request!==epoch||!open||!browsing||destroyed)return;edgeError=true;loading=false;graphLayout();}),70);
  }
  function position() {
    if(!open||destroyed)return;
    root.dataset.navigationMode=innerWidth<800||parseFloat(window.getComputedStyle(root).fontSize)>20?'compact':'docked';
    const path=root.querySelector<SVGPathElement>('.directory-branch path')!,svg=path.ownerSVGElement!;
    const anchor=selected==='all'?$('#all-notes'):$('#folders').querySelector<HTMLElement>('[data-folder="'+(selected??'')+'"]');
    const a=anchor?.getBoundingClientRect(),b=popup.getBoundingClientRect(),r=root.getBoundingClientRect();
    const directoryBounds=directory.getBoundingClientRect(),listBounds=(selected==='all'?directory:$('#folders')).getBoundingClientRect();
    const anchored=a&&a.top>=Math.max(directoryBounds.top,listBounds.top)&&a.bottom<=Math.min(directoryBounds.bottom,listBounds.bottom);
    svg.toggleAttribute('hidden',!browsing||!anchored);svg.setAttribute('viewBox','0 0 '+root.clientWidth+' '+root.clientHeight);
    if(a){const x=a.right-r.left,y=a.top+a.height/2-r.top,end=b.left-r.left+8,mid=(x+end)/2;
      if(b.top>=directoryBounds.bottom-1){const endY=b.top-r.top+20;path.setAttribute('d','M'+x+' '+y+' C'+(x+18)+' '+(y+28)+','+(end+24)+' '+(endY-24)+','+end+' '+endY);}
      else path.setAttribute('d','M'+x+' '+y+' C'+(mid+18)+' '+(y-28)+','+(mid-18)+' '+(y+44)+','+end+' '+(y+14));}
    updateGraph();
  }
  function layout(){cancelAnimationFrame(frame);frame=requestAnimationFrame(position);}
  function showNotes(){root.dataset.explorerExpanded=String(browsing);popup.hidden=graph.hidden=!open||!browsing;popup.inert=graph.inert=popup.hidden;layout();}
  function previewId(target:EventTarget|null){const el=target instanceof Element?target.closest<HTMLElement>('[data-note],[data-folder-graph-note]'):null;return el&&root.contains(el)?el.dataset.folderGraphNote??el.dataset.note??null:null;}
  function focusId(){return previewId(document.activeElement);}
  function highlight(value:string|null){const changed=highlighted!==value;highlighted=value;const id=value??active;if(id&&notes.some(n=>n.id===id)&&!shown.some(n=>n.id===id))updateGraph();else if(changed)paintHighlight();}
  function folderRow(folder:Folder){return '<button type="button" class="folder-row" data-folder="'+escape(folder.id)+'">'+folderIconMarkup(folderAppearance.get(folder.id))+'<span>'+escape(folder.name)+'</span></button>';}
  async function loadParent(page: DirectoryPage) {
    if(!options.parentNotes || page.loading || page.nextCursor===null)return;
    page.loading=true;page.failed=false;renderFolders();
    try {
      const result=await options.parentNotes(page.folder,page.nextCursor);
      if(destroyed||parentPage!==page)return;
      page.items=[...new Map([...page.items,...result.items].map(note=>[note.id,note])).values()];
      page.total=result.total;page.nextCursor=result.nextCursor;
    } catch {if(parentPage===page)page.failed=true;}
    finally {page.loading=false;if(!destroyed&&parentPage===page)renderFolders();}
  }
  function renderFolders() {
    const focused=(document.activeElement as HTMLElement)?.dataset.folder;
    const focusedNote=(document.activeElement as HTMLElement)?.dataset.explorerParentNote;
    const focusedMore=(document.activeElement as HTMLElement)?.hasAttribute('data-parent-more');
    const parent=selected&&selected!=='all'?folders.find(f=>f.id===selected)?.parentId??null:null;
    $('#folders').setAttribute('aria-label',parent?'Parent directory':'Folders');
    if(parentPage?.folder!==parent) {
      parentPage=parent&&options.parentNotes?{folder:parent,items:[],total:0,nextCursor:0,loading:false,failed:false}:null;
      if(parentPage){const page=parentPage;queueMicrotask(()=>{if(parentPage===page&&!destroyed)void loadParent(page);});}
    }
    const files=parentPage;
    updateRows($('#directory-folders'), (parent?'':'<button type="button" class="folder-row" data-folder="">'+folderIconMarkup()+'<span>Unfiled</span></button>')+
      folders.filter(f=>(f.parentId??null)===parent||!parent&&f.parentId&&!folders.some(p=>p.id===f.parentId)).map(folderRow).join('')+
      (folders.length?'':'<p class="folder-hint">Create a folder to organize your notes.</p>'));
    updateRows($('#directory-notes'), files?'<p class="parent-files-label">Notes ('+files.items.length+' / '+files.total+')</p>'+files.items.map(n=>'<button type="button" class="folder-row parent-file" data-explorer-parent-note="'+escape(n.id)+'" title="'+escape(n.title||'Untitled')+'"><span aria-hidden="true">·</span><span>'+escape(n.title||'Untitled')+'</span></button>').join('')+(files.loading?'<p class="folder-hint" role="status">Loading notes…</p>':files.nextCursor!==null?'<button type="button" class="folder-row" data-parent-more>'+ (files.failed?'Retry loading notes':'Show more notes')+'</button>':''):'');
    updateRows(children, selected&&selected!=='all'?folders.filter(f=>f.parentId===selected).map(folderRow).join(''):'');
    for (const row of root.querySelectorAll<HTMLElement>('[data-folder]')) {
      const current = (row.dataset.folder || null) === selected;
      row.classList.toggle('selected', current);
      row.setAttribute('aria-current', String(current));
    }
    const ancestors = folderAncestors(folders, selected).slice(0, -2);
    updateRows($('#folder-ancestors'), ancestors.map(id => '<button type="button" data-ancestor="'+escape(id)+'">'+
      escape(folders.find(folder => folder.id === id)!.name)+'</button><span aria-hidden="true"> / </span>').join(''));
    text('#collection-search-label', selected && selected !== 'all' ? 'Search this folder and subfolders' : 'Find in this collection');
    children.hidden=!children.childElementCount;
    parentButton.hidden=!parent||browsing;
    const parentName=parent?folders.find(f=>f.id===parent)?.name??'parent folder':null;
    parentButton.setAttribute('aria-label','Back to '+(parentName??'folders'));
    text('#navigation-back', parentName ?? 'Back to folders');
    $('#navigation-back').setAttribute('aria-label', 'Back to '+(parentName ?? 'folders'));
    text('.navigation-heading span',parent?folders.find(f=>f.id===parent)?.name??'Folders':'Browse notes');
    $('#all-notes').setAttribute('aria-current',String(selected==='all'));$('#all-notes').classList.toggle('selected',selected==='all');
    $('#customize-folder').hidden=!selected||selected==='all';
    text('#collection-title',selected==='all'?'All notes':selected===null?'Unfiled':folders.find(f=>f.id===selected)?.name??'Folder');
    if(focused!==undefined||focusedNote||focusedMore){
      root.querySelector<HTMLElement>(focusedNote?'[data-explorer-parent-note="'+focusedNote+'"]':focusedMore?'[data-parent-more]':'[data-folder="'+focused+'"]')?.focus({preventScroll:true});
    }
    layout();
  }
  function slideIn(element: HTMLElement, distance: number) {
    animate(element, [{transform:'translateX('+distance+'px)', opacity:.45}, {transform:'translateX(0)', opacity:1}], 220);
  }
  function choose(value:Collection) {
    const wasBrowsing = browsing;
    const from = folderAncestors(folders, selected), to = folderAncestors(folders, value);
    const changed = value !== selected;
    const distance = from.includes(value ?? '') || to.length < from.length ? -20 : 20;
    const parentChanged = from.at(-2) !== to.at(-2);
    const rows = $('#folders');
    stopMotion();
    pendingListSlide = open && changed ? distance : 0;
    if (open && browsing && parentChanged && !motion?.matches && typeof rows.animate === 'function') {
      const rect = rows.getBoundingClientRect(), bounds = root.getBoundingClientRect();
      const ghost = ghostOf(rows);
      Object.assign(ghost.style, {position:'absolute', left:rect.left-bounds.left+'px', top:rect.top-bounds.top+'px',
        width:rect.width+'px', height:rect.height+'px', minHeight:'0', zIndex:'2', overflow:'hidden'});
      root.append(ghost);
      ghost.scrollTop = rows.scrollTop;
      const exit = animate(ghost, [{transform:'translateX(0)', opacity:1}, {transform:'translateX('+(-distance)+'px)', opacity:0}], 180);
      void exit?.finished.catch(()=>{}).finally(()=>{ghost.remove();ghosts.delete(ghost);});
    }
    if(selected!==value){
      if(currentLoaded&&!notesQuery&&!$<HTMLInputElement>('#search').value&&selected&&selected!=='all'&&folders.find(f=>f.id===value)?.parentId===selected)
        parentPage={folder:selected,items:[...notes],total,nextCursor:currentCursor,loading:false,failed:false};
      currentLoaded=false;notes=[];total=0;edges=[];shown=[];highlighted=null;pointerPreview=null;$('#note-list').replaceChildren();++epoch;clearTimeout(edgeTimer);edgeKey='';layoutKey='';stopGraph();
    }
    selected=value;browsing=true;renderFolders();showNotes();
    if (parentChanged) rows.scrollTop = 0;
    if (changed) {
      children.scrollTop = 0;
      $('#note-list').scrollTop = 0;
      if (open && parentChanged) slideIn(rows, distance);
      if (open && !children.hidden) slideIn(children, distance);
    }
    if(!wasBrowsing){const ticket=transitionEpoch;requestAnimationFrame(()=>{if(ticket===transitionEpoch)graphArrival();});}
  }
  function back(){
    const parent=selected&&selected!=='all'?folders.find(f=>f.id===selected)?.parentId:null;
    if(parent){choose(parent);options.select(parent);}
    else{choose('all');browsing=false;stopMotion();stopGraph();showNotes();options.select('all');$('#all-notes').focus();}
  }
  $('#navigation-close').onclick=options.close;$('#navigation-back').onclick=back;parentButton.onclick=back;
  $('#collection-new-note').onclick=()=>$('#new-note').click();$('#folder-graph-refresh').onclick=()=>updateGraph(true);
  listen(root,'click',event=>{
    if((event.target as Element).closest('[data-parent-more]')){if(parentPage)void loadParent(parentPage);return;}
    const ancestor=(event.target as Element).closest<HTMLElement>('[data-ancestor]');
    if (ancestor) {
      choose(ancestor.dataset.ancestor!);
      options.select(selected);
      $('#folders').querySelector<HTMLElement>('[aria-current="true"]')?.focus({preventScroll:true});
      return;
    }
    const folder=(event.target as Element).closest<HTMLElement>('[data-folder]');
    if(folder){choose(folder.dataset.folder||null);options.select(selected);return;}
    const target=(event.target as Element).closest<HTMLElement>('[data-folder-graph-note],[data-explorer-parent-note]');
    const id=target?.dataset.folderGraphNote??target?.dataset.explorerParentNote;
    if(id){if((event as MouseEvent).detail&&suppressClick===id){suppressClick=null;return;}suppressClick=null;void options.open(id).then(success=>{if(success){options.close();options.focusEditor();}});}
  });
  listen(root,'focusin',event=>{pointerDriven=false;pointerPreview=null;highlight(previewId(event.target));});
  listen(root,'focusout',event=>highlight(pointerPreview??previewId((event as FocusEvent).relatedTarget)));
  listen(root,'pointermove',event=>{
    const e=event as PointerEvent,moved=!lastPointer||lastPointer.x!==e.clientX||lastPointer.y!==e.clientY;
    lastPointer={x:e.clientX,y:e.clientY};if(!moved)return;
    pointerDriven=true;pointerPreview=previewId(event.target);highlight(pointerPreview??focusId());
  });
  listen(root,'keydown',event=>{
    const e=event as KeyboardEvent;if(e.isComposing||document.querySelector('dialog[open]'))return;
    if(e.key==='Escape'){e.preventDefault();options.close();document.querySelector<HTMLElement>('[data-panel-toggle=navigation]')?.focus();return;}
    const row=(e.target as HTMLElement).closest<HTMLElement>('[data-folder],[data-note],[data-explorer-parent-note]');
    if(row&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&['ArrowUp','ArrowDown','Home','End'].includes(e.key)){
      const container=row.closest('#folders,#folder-children,#note-list');
      const items=container?[...container.querySelectorAll<HTMLElement>('[data-folder],[data-note],[data-explorer-parent-note]')].filter(item=>!item.matches(':disabled')):[],at=items.indexOf(row);
      if(at>=0){const index=e.key==='Home'?0:e.key==='End'?items.length-1:Math.max(0,Math.min(items.length-1,at+(e.key==='ArrowDown'?1:-1)));e.preventDefault();items[index].focus();return;}
    }
    const target=(e.target as HTMLElement).closest<HTMLElement>('[data-folder]');if(!target)return;
    const buttons=[...target.parentElement!.querySelectorAll<HTMLElement>('[data-folder]')],at=buttons.indexOf(target);
    let next:HTMLElement|undefined;
    if(e.key==='ArrowDown')next=buttons[Math.min(at+1,buttons.length-1)];
    if(e.key==='ArrowUp')next=buttons[Math.max(at-1,0)];
    if(e.key==='Home')next=buttons[0];if(e.key==='End')next=buttons.at(-1);
    if(e.key==='ArrowRight'){e.preventDefault();choose(target.dataset.folder||null);options.select(selected);next=children.querySelector<HTMLElement>('[data-folder]')??undefined;}
    if(e.key==='ArrowLeft'){
      e.preventDefault();
      const parent=folders.find(f=>f.id===target.dataset.folder)?.parentId;
      if(parent){if(parent!==selected){choose(parent);options.select(parent);}next=root.querySelector<HTMLElement>('[data-folder="'+parent+'"]')??undefined;}
      else back();
    }
    if(next){e.preventDefault();next.focus();}
  });
  for(const area of [$('#note-list'),$('#folder-graph-nodes')]){
    listen(area,'pointerover',event=>{if(!pointerDriven)return;pointerPreview=previewId(event.target);highlight(pointerPreview??focusId());});
    listen(area,'pointerout',event=>{if(!pointerDriven)return;pointerPreview=previewId((event as PointerEvent).relatedTarget);highlight(pointerPreview??focusId());});
    listen(area,'pointerleave',()=>{pointerPreview=null;highlight(focusId());});
  }
  listen(canvas,'pointerdown',event=>{
    const e=event as PointerEvent,id=(e.target as Element).closest<HTMLElement>('[data-folder-graph-note]')?.dataset.folderGraphNote;
    if(!id||e.button!==0)return;suppressClick=null;drag={id,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
  });
  listen(canvas,'pointermove',event=>{
    const e=event as PointerEvent;if(!drag||e.pointerId!==drag.pointer)return;
    const node=nodes.find(n=>n.id===drag!.id),rect=canvas.getBoundingClientRect();if(!node)return;
    drag.moved ||= Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4;
    if(!drag.moved)return;
    if(!canvas.hasPointerCapture?.(e.pointerId))canvas.setPointerCapture?.(e.pointerId);
    node.fx=node.x=e.clientX-rect.left;node.fy=node.y=e.clientY-rect.top;draw();
    if(!motion?.matches&&simulation){canvas.dataset.simulating='true';simulation.alpha(.35).restart();}
  });
  const endDrag=()=>{if(drag?.moved)suppressClick=drag.id;for(const n of nodes){n.fx=null;n.fy=null;}drag=null;};
  listen(canvas,'pointerup',endDrag);listen(canvas,'pointercancel',endDrag);listen(canvas,'lostpointercapture',endDrag);
  const resize=()=>{
    stopMotion();layout();
    requestAnimationFrame(()=>{
      if(!open||destroyed)return;
      const selectedRow=root.querySelector<HTMLElement>('[data-folder="'+(selected??'')+'"]');
      if(!selectedRow)return;
      for(const container of [$('#folders'),directory]) {
        const bounds=container.getBoundingClientRect(),row=selectedRow.getBoundingClientRect();
        if(row.top<bounds.top)container.scrollTop+=row.top-bounds.top;
        else if(row.bottom>bounds.bottom)container.scrollTop+=row.bottom-bounds.bottom;
      }
    });
  };
  listen(window,'resize',resize);listen(root,'scroll',layout);listen(directory,'scroll',layout);listen($('#folders'),'scroll',layout);
  listen(document,'visibilitychange',()=>{if(document.hidden){stopGraph();stopMotion();}else{layoutKey='';layout();}});
  if(motion)listen(motion,'change',()=>{stopMotion();stopGraph();layoutKey='';layout();});
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(layout);observer?.observe(canvas);observer?.observe(directory);
  showNotes();
  return {
    setOpen(value:boolean){open=value;if(!value){pendingListSlide=0;browsing=false;loading=false;highlighted=null;pointerPreview=null;graph.setAttribute('aria-busy','false');++epoch;clearTimeout(edgeTimer);edgeKey='';layoutKey='';stopGraph();stopMotion();}else{directory.scrollTop=0;renderFolders();}showNotes();},
    setFolders(value:Folder[],collection:Collection){folders=value;selected=collection;renderFolders();},
    choose,showNotes,
    setNotes(value:NoteSummary[],count:number,current:string|null,nextCursor:number|null=null){
      notesQuery=$<HTMLInputElement>('#search').value.trim();
      popup.classList.toggle('show-search-paths', Boolean(notesQuery));
      if (pendingListSlide && open && browsing) slideIn($('#note-list'), pendingListSlide);
      pendingListSlide=0;
      notes=value;total=count;currentCursor=nextCursor;currentLoaded=true;active=current;pointerPreview=null;const focused=focusId();highlighted=notes.some(n=>n.id===focused)?focused:null;popup.removeAttribute('aria-busy');$('#collection-status').hidden=true;layout();updateGraph(true);},
    loading(){popup.setAttribute('aria-busy','true');$('#collection-status').hidden=false;text('#collection-status','Loading notes in this collection.');},
    failed(){popup.removeAttribute('aria-busy');$('#collection-status').hidden=false;text('#collection-status','Notes could not load. Select the collection again to retry.');},
    noteOpened(){options.close();options.focusEditor();},
    destroy(){destroyed=true;stopMotion();stopGraph();++epoch;clearTimeout(edgeTimer);cancelAnimationFrame(frame);observer?.disconnect();for(const fn of cleanup)fn();},
  };
}
