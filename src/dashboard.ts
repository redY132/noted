import { api } from './api';
import type { Note, NoteSummary, DashboardEdge } from './model';
import { connectionHandle } from './connections-ui';
import { cardRelationships, edgeAt, type CardRelationship, frequentIds, icon, iconButton, noteTile, recentIds, recordVisit, strengthMarkup, type Visit } from './dashboard-model';
import { initializeDashboardGraph } from './dashboard-graph';
import { initializePreview } from './note-preview';
import { initializeSettings } from './workspace-settings';

export const dashboardMarkup=`
<div id="browse-edges">
  <button type="button" data-edge="top" aria-label="Open note dashboard" title="Search all notes (Ctrl+K)" aria-controls="note-dashboard" aria-keyshortcuts="Control+K"></button>
  <button type="button" data-edge="right" aria-label="Open file explorer" title="File explorer (Ctrl+Shift+E)" aria-controls="navigation-panel" aria-keyshortcuts="Control+Shift+E"></button>
</div>
<section id="note-dashboard" aria-label="Note dashboard" data-searching="false" hidden>
  <svg class="orbit-leaders" aria-hidden="true"></svg>
  <header>
    <label for="dashboard-query">${icon('search')}<input type="search" id="dashboard-query" placeholder="Search all notes" aria-label="Search all notes" autocomplete="off" spellcheck="false"><kbd>Ctrl K</kbd></label>
    ${iconButton('dashboard-explorer','folder','File explorer (Ctrl+Shift+E)')}
    ${iconButton('dashboard-new','plus','New note (Ctrl+N)')}
    ${iconButton('dashboard-settings','settings','Settings (Ctrl+,)')}
    ${iconButton('dashboard-close','close','Close dashboard (Esc)')}
  </header>
  <div class="result-curtain"><div class="result-window">
    <div id="dashboard-results" role="group" aria-label="Search results"></div>
    <div class="dashboard-pages">
      <span id="dashboard-result-count" role="status"></span>
      ${iconButton('results-prev','back','Previous results')}${iconButton('results-next','next','Next results')}
    </div>
  </div></div>
  <div class="orbit-stage" role="group" aria-label="3D note graph. Drag to turn, scroll to zoom. Solid lines are saved connections. Dashed lines are references.">
    <svg class="orbit-scene" aria-hidden="true"></svg>
    <div class="orbit-points"></div>
    <div class="orbit-controls">
      ${iconButton('dashboard-pause','pause','Pause graph rotation')}${iconButton('dashboard-reset','refresh','Reset view')}
    </div>
    <div class="orbit-key" aria-hidden="true"><span>Connection</span><span>Reference</span></div>
    <span id="orbit-status" role="status"></span>
  </div>
  <footer>
    <div class="connected-heading"><span id="dashboard-connect"></span><strong id="dashboard-source"></strong><span id="connected-count"></span>
      <div>${iconButton('strip-prev','back','Scroll connections left')}${iconButton('strip-next','next','Scroll connections right')}</div>
    </div>
    <div id="connected-strip" role="group" aria-label="Connected notes"></div>
  </footer>
</section>`;

const $=<T extends HTMLElement>(s:string)=>document.querySelector<T>(s)!;
type DashboardOptions={
  current:()=>Note|null; open:(id:string)=>Promise<void>; focus:()=>void;
  explorer:()=>boolean; setExplorer:(open:boolean)=>void;
  blocked:()=>boolean; closeConnections:()=>void; dragging:()=>boolean; refreshEdges:()=>void;
};

type StripEntry = {note:NoteSummary|null; edge?:DashboardEdge};
async function pairsFor(notes:NoteSummary[],current?:string) {
  const ids=Array.from(new Set([...notes.map(n=>n.id),...(current?[current]:[])]));
  return ids.length>1?api.dashboardEdges(ids,current):[];
}
function stamp(container:HTMLElement,values:Map<string,CardRelationship>,current?:string){
  for(const b of container.querySelectorAll<HTMLElement>('[data-tile]')){
    const id=b.dataset.tile!;
    b.querySelector('.tile-strength')!.outerHTML=strengthMarkup(values.get(id),current===id);
  }
}
function visitKey(path:string) {
  let code=2166136261;
  for(const char of path)code=Math.imul(code^char.charCodeAt(0),16777619);
  return 'noted-visits-v1-'+(code>>>0).toString(36);
}

export function initializeDashboard(o:DashboardOptions){
  const pane=$('#note-dashboard'), query=$<HTMLInputElement>('#dashboard-query');
  const results=$('#dashboard-results'), strip=$('#connected-strip'), shelf=$('#visit-notes');
  const stage=$('.orbit-stage');
  const graph=initializeDashboardGraph(stage,go);
  let pendingEnter=false;
  const preview=initializePreview(api,go,o.current);
  const bar=$('#writing-hotbar');
  bar.prepend($('.note-history-controls'));
  bar.append($('#save-state'));
  bar.insertAdjacentHTML('beforeend',iconButton('editor-settings','settings','Settings (Ctrl+,)'));

  let historyKey='',visits:Visit[]=[],visitMode='recent';
  let explorerGeneration=0,shelfGeneration=0,searchGeneration=0,stripGeneration=0,graphGeneration=0;
  let explorerNotes:NoteSummary[]=[], cards:StripEntry[]=[], more:number|null=null, loading=false;
  let stripKind:'saved'|'references'|'recent'='saved';
  let resultPage=0, total=0, graphRange='', anchorFrame=0;
  let hover:ReturnType<typeof setTimeout>|undefined,debounce:ReturnType<typeof setTimeout>|undefined;
  let edge='',origin:HTMLElement|null=null;
  const edgeHandles=$('#browse-edges');
  const settings=initializeSettings(()=>{hide();preview.close();o.closeConnections();},clearVisits);
  function storage(path:string){
    historyKey=visitKey(path);
    try{
      const entries:unknown=JSON.parse(localStorage.getItem(historyKey)??'[]');
      visits=Array.isArray(entries)?entries.filter(v=>v&&typeof v.id==='string'&&Number.isSafeInteger(v.count)&&v.count>0).slice(0,100):[];
    }catch{visits=[];}
  }
  function persist(){
    if(historyKey)try{localStorage.setItem(historyKey,JSON.stringify(visits));}catch{}
  }
  function clearVisits(){visits=[];persist();void refreshShelf();}
  $('[data-history-clear]').addEventListener('click',clearVisits);
  function visit(id:string){
    visits=recordVisit(visits,id);persist();
    if(!pane.hidden)hide();
    void refreshShelf();
  }
  async function refreshShelf(){
    const ticket=++shelfGeneration;
    if(!o.explorer())return;
    const current=o.current()?.id;
    try{
      const recent=visits.filter(v=>v.id!==current);
      const ids=visitMode==='frequent'?frequentIds(recent):recentIds(recent);
      const nearby=visitMode==='nearby';
      const page=nearby&&current?await api.connections(current,0,12):null;
      let notes=nearby?(page?.items.flatMap(v=>v.note?[v.note]:[])??[]).slice(0,3):
        ids.length?await api.dashboardNotes(ids):[];
      if(nearby&&current&&notes.length<3){
        const refs=await api.references(current,0,12);
        const shown=new Set(notes.map(n=>n.id));
        notes.push(...refs.items.flatMap(r=>r.note&&!shown.has(r.noteId)?[r.note]:[]).slice(0,3-notes.length));
      }
      if(!nearby&&notes.length<3&&recent.length>3){
        const rest=visitMode==='frequent'?[...recent].sort((a,b)=>b.count-a.count):recent;
        notes=(await api.dashboardNotes(rest.slice(0,24).map(v=>v.id))).slice(0,3);
      }
      const values=cardRelationships(current,await pairsFor(notes,current));
      if(ticket!==shelfGeneration)return;
      shelf.innerHTML=notes.map(n=>noteTile(n,values.get(n.id))).join('')||
        '<p>'+(nearby?'No connections yet.':'Other notes you visit will appear here.')+'</p>';
    }catch{if(ticket===shelfGeneration)shelf.textContent='Could not load notes.';}
  }
  // Load strengths close to the viewport. Paged folders can keep thousands of
  // cards, while the graph endpoint accepts just 60 IDs including the source.
  let strengthObserver:IntersectionObserver|undefined;
  function decorateExplorer(notes:NoteSummary[]){
    explorerNotes=notes;
    const current=o.current()?.id, ticket=++explorerGeneration;
    strengthObserver?.disconnect();
    if(!o.explorer()||!current)return;
    const list=$('#note-list');
    const near=new Map<string,HTMLElement>();
    strengthObserver=new IntersectionObserver(changes=>{
      if(ticket!==explorerGeneration)return;
      const cards=changes.filter(c=>c.isIntersecting).map(c=>c.target as HTMLElement);
      for(const b of cards){
        strengthObserver!.unobserve(b);
        const id=b.dataset.tile!;
        near.set(id,b);
        b.querySelector('.tile-strength')!.outerHTML=strengthMarkup(undefined,id===current);
      }
      for(let i=0;i<cards.length;i+=59){
        const ids=cards.slice(i,i+59).map(b=>b.dataset.tile!).filter(id=>id!==current);
        if(!ids.length)continue;
        void api.dashboardEdges([...ids,current],current).then(pairs=>{
          if(ticket!==explorerGeneration)return;
          for(const [id,value] of cardRelationships(current,pairs)){
            const indicator=near.get(id)?.querySelector('.tile-strength');
            if(indicator)indicator.outerHTML=strengthMarkup(value);
          }
        },()=>{ /* An unavailable strength does not prevent opening the note. */ });
      }
    },{root:list,rootMargin:'350px 0px'});
    for(const card of list.querySelectorAll<HTMLElement>('[data-tile]'))strengthObserver.observe(card);
  }
  function explorerChanged(open:boolean){
    resetEdge();
    if(open){hide();void refreshShelf();void decorateExplorer(explorerNotes);}
    else{++shelfGeneration;++explorerGeneration;strengthObserver?.disconnect();preview.close();}
  }
  function go(id:string){
    preview.close();hide();void o.open(id);
  }
  function hide(restore=false){
    if(pane.hidden)return;
    ++stripGeneration;++graphGeneration;++searchGeneration;
    clearTimeout(debounce);cancelAnimationFrame(anchorFrame);anchorFrame=0;
    preview.close();graph.clear();pane.hidden=true;resetEdge();
    cards=[];stripKind='saved';more=null;graphRange='';loading=false;query.value='';
    pendingEnter=false;results.inert=false;results.replaceChildren();strip.replaceChildren();pane.dataset.searching='false';
    if(restore){
      if(origin?.isConnected&&!origin.closest('[hidden]')&&origin!==document.body)origin.focus({preventScroll:true});else o.focus();
    }
    origin=null;
  }
  function show(focus=true){
    if(o.blocked()||o.dragging()||document.querySelector('dialog[open]'))return;
    if(!pane.hidden){if(focus){query.focus();query.select();}return;}
    origin=document.activeElement as HTMLElement;
    preview.close();o.closeConnections();pane.hidden=false;resetEdge();
    $('#orbit-status').textContent='';
    graph.reset();void loadConnections(true);
    if(focus)query.focus({preventScroll:true});
  }
  function connectedView(){
    if(pane.hidden||query.value.trim())return;
    const source=o.current();
    const first=strip.querySelector<HTMLElement>('[data-tile]');
    const step=first?first.offsetWidth+Number.parseFloat(getComputedStyle(strip).columnGap||'0'):150;
    const offset=Math.max(0,Math.min(cards.length-48,Math.floor(strip.scrollLeft/((step||150)*16))*16-16));
    const visible=cards.slice(offset,offset+48);
    const notes=visible.flatMap(c=>c.note?[c.note]:[]);
    const key=offset+':'+notes.length+':'+(source?.id??'');
    if(key===graphRange){graph.anchors();return;}
    graphRange=key;
    const ticket=++graphGeneration;
    const items=source?[source,...notes]:notes;
    graph.update(items,visible.flatMap(c=>c.note&&c.edge?[c.edge]:[]),source?.id);
    if(notes.length>1)void pairsFor(notes,source?.id).then(pairs=>{
      if(ticket===graphGeneration)graph.update(items,pairs,source?.id);
    },()=>{if(ticket===graphGeneration)$('#orbit-status').textContent='Showing direct connections only.';});
  }
  function arrows(){
    const remaining=strip.scrollWidth-strip.clientWidth-strip.scrollLeft;
    $<HTMLButtonElement>('#strip-prev').disabled=strip.scrollLeft<1;
    $<HTMLButtonElement>('#strip-next').disabled=remaining<1&&more===null;
    if(remaining<strip.clientWidth*.5&&more!==null&&!loading)void loadConnections(false);
  }
  async function loadConnections(reset:boolean){
    const current=o.current();
    if(reset){
      ++stripGeneration;cards=[];stripKind='saved';more=null;graphRange='';strip.replaceChildren();
      strip.setAttribute('aria-label','Connected notes');
      $('#dashboard-source').textContent=current?.title||(current?'Untitled':'No note open');
      $('#dashboard-connect').innerHTML=current?connectionHandle(current.id,current.title):'';
      $('#connected-count').textContent='';
    }

    const ticket=stripGeneration;loading=true;
    try{
      let next:StripEntry[]=[];
      const count=$('#connected-count');
      if(current&&stripKind==='saved'){
        const page=await api.connections(current.id,reset?0:more,40);
        if(ticket!==stripGeneration)return;
        more=page.nextCursor;
        next=page.items.map(({note,state})=>({note,edge:{a:state.a,b:state.b,strength:state.strength,forward:0,reverse:0}}));
        if(page.total)count.textContent=page.total+' connected';
        else stripKind='references';
      }
      if(current&&stripKind==='references'){
        const page=await api.references(current.id,reset?0:more,40);
        if(ticket!==stripGeneration)return;
        more=page.nextCursor;
        next=page.items.map(({note,noteId,outgoing,incoming})=>({
          note,edge:{a:current.id,b:noteId,strength:null,forward:outgoing,reverse:incoming}
        }));
        if(page.total){
          strip.setAttribute('aria-label','Referenced notes and backlinks');
          count.textContent=page.total+(page.total===1?' reference':' references');
        }else stripKind='recent';
      }
      if(!current||stripKind==='recent'){
        const latest=await api.pageNotes('',undefined,0,17);
        if(ticket!==stripGeneration)return;
        next=latest.items.filter(n=>n.id!==current?.id).slice(0,16).map(note=>({note}));
        strip.setAttribute('aria-label','Recently edited notes');
        if(next.length)count.textContent='Recently edited';
        else strip.innerHTML='<p>Use + to create another note.</p>';
      }
      cards.push(...next);
      const badges=cardRelationships(current?.id,next.flatMap(c=>c.edge?[c.edge]:[]));
      strip.insertAdjacentHTML('beforeend',next.map(c=>c.note?noteTile(c.note,badges.get(c.note.id)):
        '<span class="missing-tile">Unavailable note</span>').join(''));
      connectedView();
    }catch{if(ticket===stripGeneration){more=null;strip.insertAdjacentHTML('beforeend','<p>Could not load connections.</p>');}}
    finally{if(ticket===stripGeneration){loading=false;arrows();}}
  }
  async function search(page:number){
    const term=query.value.trim(),source=o.current()?.id;
    const ticket=++searchGeneration;++graphGeneration;graphRange='';
    if(!term||pane.hidden)return;
    const limit=40,status=$('#dashboard-result-count');
    status.textContent='Searching…';results.inert=true;
    try{
      const data=await api.pageNotes(term,undefined,page*limit,limit);
      if(ticket!==searchGeneration)return;
      results.inert=false;
      resultPage=page;total=data.total;
      const entries=data.items;
      results.innerHTML=entries.map(n=>noteTile(n,undefined,n.id===source)).join('')||'<p>No notes found.</p>';
      results.scrollTop=0;
      status.textContent=data.total>limit?(page*limit+1)+'–'+(page*limit+entries.length)+' of '+total:
        total+(total===1?' result':' results');
      $<HTMLButtonElement>('#results-prev').disabled=page===0;
      $<HTMLButtonElement>('#results-next').disabled=data.nextCursor===null;
      if(pendingEnter){pendingEnter=false;if(entries.length){go(entries[0].id);return;}}
      graph.update(entries,[]);
      const pairs=await pairsFor(entries,source);
      if(ticket!==searchGeneration)return;
      stamp(results,cardRelationships(source,pairs),source);
      graph.update(entries,pairs);
    }catch{if(ticket===searchGeneration){pendingEnter=false;results.inert=false;status.textContent='Could not finish search. Try again.';}}
  }
  function scheduleSearch(){
    clearTimeout(debounce);++searchGeneration;++graphGeneration;graphRange='';
    const active=Boolean(query.value.trim());
    pane.dataset.searching=String(active);$('#orbit-status').textContent='';
    pendingEnter=false;results.inert=active;
    if(active){
      $('#dashboard-result-count').textContent='Searching…';
      debounce=setTimeout(()=>void search(0),115);
    }else{results.replaceChildren();connectedView();}
  }
  query.oninput=scheduleSearch;
  $('#results-prev').onclick=()=>void search(Math.max(0,resultPage-1));
  $('#results-next').onclick=()=>void search(resultPage+1);
  $('#dashboard-reset').onclick=graph.reset;
  $('#dashboard-close').onclick=()=>hide(true);
  $('#dashboard-explorer').onclick=()=>{hide();o.setExplorer(true);$('#search').focus();};
  $('#dashboard-new').onclick=()=>{hide();$('#new-note').click();};
  $('#strip-prev').onclick=()=>strip.scrollBy({left:-strip.clientWidth*.72});
  $('#strip-next').onclick=()=>strip.scrollBy({left:strip.clientWidth*.72});
  function scroll(){
    if(!anchorFrame)anchorFrame=requestAnimationFrame(()=>{anchorFrame=0;arrows();if(!query.value.trim())connectedView();else graph.anchors();});
  }
  strip.onscroll=results.onscroll=scroll;
  strip.addEventListener('wheel',e=>{
    if(!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY)||e.ctrlKey)return;
    e.preventDefault();strip.scrollBy({left:e.deltaY*(e.deltaMode===1?24:1),behavior:'instant'});
  },{passive:false});
  window.addEventListener('resize',()=>{if(!pane.hidden)scroll();});
  for(const group of [results,strip,shelf]){
    group.onclick=e=>{const b=(e.target as Element).closest<HTMLElement>('[data-tile]');if(b)go(b.dataset.tile!);};
    if(group===shelf)continue;
    const point=(e:Event)=>graph.setHighlight((e.target as Element).closest<HTMLElement>('[data-tile]')?.dataset.tile);
    group.onpointerover=point;group.addEventListener('focusin',point);
    group.onpointerleave=()=>graph.setHighlight();group.addEventListener('focusout',()=>graph.setHighlight());
  }
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-visits]'))b.onclick=()=>{
    visitMode=b.dataset.visits!;
    for(const item of document.querySelectorAll<HTMLElement>('[data-visits]'))item.setAttribute('aria-pressed',String(item===b));
    void refreshShelf();
  };
  document.addEventListener('noted-rotation',()=>graph.pause(document.documentElement.dataset.rotation==='off'));
  let connectionTimer:ReturnType<typeof setTimeout>|undefined;
  document.addEventListener('noted-connections-changed',()=>{
    clearTimeout(connectionTimer);connectionTimer=setTimeout(refreshConnections,100);
  });
  function refreshConnections(){
    if(o.explorer()){o.refreshEdges();void refreshShelf();void decorateExplorer(explorerNotes);}
    if(!pane.hidden){void loadConnections(true);if(query.value.trim())void search(resultPage);}
  }
  document.addEventListener('beforeinput',e=>{
    if(!pane.hidden&&(e.target as HTMLElement).closest('#editor,#note-title'))hide();
  },true);
  document.addEventListener('noted-connections-open',()=>hide());
  document.addEventListener('pointerdown',e=>{
    resetEdge();
    if(!pane.hidden&&!(e.target as Element).closest('#note-dashboard,#note-glimpse'))hide();
  },true);
  function resetEdge(){
    clearTimeout(hover);
    if(edge)delete edgeHandles.dataset.near;
    edge='';
  }
  function openExplorer(){
    if(!pane.hidden||o.explorer())return;
    o.setExplorer(true);
  }
  $('[data-edge=top]').onclick=()=>show();
  $('[data-edge=right]').onclick=()=>{openExplorer();$('#search').focus();};
  document.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse'||e.buttons||!pane.hidden){resetEdge();return;}
    const control=e.target instanceof Element&&e.target.closest('button:not([data-edge]),input,select,textarea,a,[role=button]');
    const candidate=edgeAt(e.clientX,e.clientY,innerWidth,!!control);
    const target=candidate==='right'&&o.explorer()?'':candidate;
    if(target===edge)return;
    resetEdge();
    if(!target)return;
    edge=target;edgeHandles.dataset.near=target;
    hover=setTimeout(()=>{
      if(o.blocked()||o.dragging()||document.hidden||document.querySelector('dialog[open],#connections-panel:not([hidden])')){resetEdge();return;}
      if(target==='top')show(false);else openExplorer();
    },145);
  },{passive:true});
  window.addEventListener('blur',resetEdge);
  document.documentElement.addEventListener('pointerleave',resetEdge);
  document.addEventListener('keydown',e=>{
    resetEdge();
    if(e.defaultPrevented||e.isComposing||e.altKey||document.querySelector('dialog[open]'))return;
    const key=e.key.toLowerCase(),command=e.ctrlKey||e.metaKey;
    let run:(()=>void)|undefined;
    if(command&&!e.shiftKey&&['k','p'].includes(key))run=()=>show();
    else if(command&&e.shiftKey&&key==='e')run=()=>{hide();const open=!o.explorer();o.setExplorer(open);if(open)$('#search').focus();else o.focus();};
    else if(command&&!e.shiftKey&&key===',')run=()=>settings.show();
    else if(key==='escape'&&!pane.hidden)run=()=>hide(true);
    else if(key==='escape'&&o.explorer()&&!document.querySelector('#connections-panel:not([hidden]),#find-panel:not([hidden])')&&!o.dragging())run=()=>{o.setExplorer(false);o.focus();};
    else if(!pane.hidden&&!command&&e.target===query&&(key==='enter'||key==='arrowdown'))run=()=>{
      if(results.inert&&query.value.trim()){pendingEnter=key==='enter';return;}
      const first=(query.value.trim()?results:strip).querySelector<HTMLElement>('[data-tile]');
      if(!first)return;
      if(key==='enter')first.click();else first.focus();
    };
    else if(!pane.hidden&&!command&&(e.target as HTMLElement)?.dataset?.tile&&key.startsWith('arrow'))run=()=>{
      const target=e.target as HTMLElement,group=target.parentElement!;
      const cards=[...group.querySelectorAll<HTMLElement>('[data-tile]')];
      const columns=cards.filter(b=>b.offsetTop===cards[0].offsetTop).length;
      const offset=key==='arrowleft'?-1:key==='arrowright'?1:key==='arrowdown'?columns:-columns;
      const next=cards[cards.indexOf(target)+offset];
      if(next)next.focus();else if(offset<0)query.focus();
    };
    if(run){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat||key.startsWith('arrow'))run();}
  },true);
  return {show,hide,storage,visit,explorerChanged,decorateExplorer};
}
