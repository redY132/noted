import type { DashboardEdge, Folder, NoteSummary } from './model.ts';

// Keep the edge accessible above the toolbar while leaving its buttons usable.
export function edgeAt(x:number,y:number,width:number,overControl:boolean) {
  if(x<0||y<0||x>width)return '';
  if(y<=(overControl?9:18))return 'top';
  if(width-x<=(overControl?8:24))return 'right';
  return '';
}

export type Visit = { id: string; count: number };
export function recordVisit(visits:Visit[], id:string) {
  if (visits[0]?.id === id) return visits;
  const previous = visits.find(v=>v.id===id);
  return [{id, count:Math.min(1_000_000,(previous?.count??0)+1)}, ...visits.filter(v=>v.id!==id)].slice(0,100);
}
export function recentIds(visits:Visit[], current?:string) {
  return visits.filter(v=>v.id!==current).slice(0,3).map(v=>v.id);
}
export function frequentIds(visits:Visit[], current?:string) {
  return visits.filter(v=>v.id!==current).sort((a,b)=>b.count-a.count).slice(0,3).map(v=>v.id);
}
export function shape(value:unknown) {
  return value==='square'||value==='round'||value==='ticket'? value : 'paper';
}
export function directFolderMatches(folders:Folder[],parent:string|null,query:string) {
  const words=query.trim().toLocaleLowerCase().split(/\s+/);
  return folders.filter(f=>f.parentId===parent&&words.every(word=>f.name.toLocaleLowerCase().includes(word)));
}
export const encode=(text:string)=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const dateFormat=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric',year:'numeric'});
export type CardRelationship={strength?:number; incoming?:number; outgoing?:number};

export function cardRelationships(source:string|undefined,edges:DashboardEdge[]){
  const result=new Map<string,CardRelationship>();
  for(const edge of edges){
    const from=edge.a===source;
    if(!from&&edge.b!==source)continue;
    result.set(from?edge.b:edge.a,{
      strength:edge.strength??undefined,
      incoming:from?edge.reverse:edge.forward,
      outgoing:from?edge.forward:edge.reverse,
    });
  }
  return result;
}
export function strengthMarkup(value?:CardRelationship|number,current=false) {
  const {strength,outgoing=0,incoming=0}=typeof value==='number'?{strength:value}:value??{};
  if(current)return '<span class="tile-strength" role="img" aria-label="Open note" title="Open note">●</span>';
  if(!strength&&!incoming&&!outgoing)return '<span class="tile-strength" hidden></span>';
  const direction=[outgoing?outgoing+' outgoing':'',incoming?incoming+' incoming':''].filter(Boolean).join(', ');
  const label=[strength?'Connection strength '+strength+' of 5':'',direction?'References · '+direction:''].filter(Boolean).join(' · ');
  const content=strength?Array.from({length:5},(_,i)=>'<i'+(i<strength?' class="filled"':'')+'></i>').join(''):
    icon(incoming&&outgoing?'twoWayRef':outgoing?'outgoingRef':'incomingRef');
  return '<span class="tile-strength" data-kind="'+(strength?'saved':'reference')+'" role="img" aria-label="'+label+'" title="'+label+'">'+content+'</span>';
}
export function noteTile(note:NoteSummary,strength?:CardRelationship|number,active=false,explorer=false) {
  const id=encode(note.id), title=encode(note.title||'Untitled');
  const tags=note.tags.map(t=>'#'+encode(t)).join('  '),date=new Date(note.updatedAt);
  const formatted=Number.isFinite(date.getTime())?dateFormat.format(date):'';
  return `<button type="button" class="note-object${explorer?' note-card':''}${active?' active':''}" data-tile="${id}" data-note-target="${id}" ${explorer?'data-note="'+id+'"':''} ${active?'aria-current="page"':''}>
    <span class="tile-meta"><time datetime="${encode(note.updatedAt)}">${formatted}</time>${strengthMarkup(strength,active)}</span>
    <strong class="tile-title note-card-title">${title}</strong>
    <span class="tile-tags">${tags}</span>
  </button>`;
}

const symbols:Record<string,string>={
  outgoingRef:'M3 12h17m-6-6 6 6-6 6',incomingRef:'M21 12H4m6-6-6 6 6 6',
  twoWayRef:'M3 8h17m-5-5 5 5-5 5M21 16H4m5 5-5-5 5-5',
  plus:'M12 5v14M5 12h14', close:'m6 6 12 12M18 6 6 18', search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
  folder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z',
  newFolder:'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM12 10v7m-3.5-3.5h7',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16m-12 5h3',
  settings:'M9.5 5 10 2.8h4l.5 2.2 2 1.2 2.3-.7 2 3.5-1.6 1.7v2.6l1.6 1.7-2 3.5-2.3-.7-2 1.2-.5 2.2h-4L9.5 19l-2-1.2-2.3.7-2-3.5 1.6-1.7v-2.6L3.2 9l2-3.5 2.3.7ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  pencil:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM13 7l4 4M4 16l4 4',
  map:'M3 9h7v6H3zM15 3h6v5h-6zm0 13h6v5h-6zm-5-4h2.5V5.5H15m-2.5 6.5v6.5H15',
  tools:'M5 12h.01M12 12h.01M19 12h.01', back:'m14 6-6 6 6 6', next:'m10 6 6 6-6 6',
  pause:'M8 5v14M16 5v14', play:'m7 4 12 8-12 8Z',refresh:'M20 11a8 8 0 1 0-1 5M20 5v6h-6',
  notes:'M4 6v15h13M8 3h12v14H8zM11 7h6m-6 4h4',check:'m4 12 5 5L20 6',
  open:'M14 4h6v6m0-6L10 14m-1-9H5v14h14v-4',sliders:'M4 7h4m4 0h8M4 17h8m4 0h4M8 5h4v4H8zm4 10h4v4h-4z',
};
export function icon(name: string) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="'+(name==='tools'?3.6:1.65)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+symbols[name]+'"/></svg>';
}
export function iconButton(id:string, symbol:string, label:string) {
  return '<button type="button" class="desk-icon" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+icon(symbol)+'</button>';
}
