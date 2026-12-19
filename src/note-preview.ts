import type { JSONContent } from '@tiptap/core';
import type { Note } from './model.ts';

type PreviewSource = {
  load(id:string):Promise<Note>;
  assetUrl(id:string,asset:string):Promise<string>;
  releaseAssetUrl(url:string):void;
};

// Construct inert elements only. No editor, component runtime, remote media, or live links.
export function previewBody(note:Note, image:(node:HTMLImageElement,asset:string)=>void) {
  const body=document.createElement('div');body.className='glimpse-body';
  const tags:Record<string,string>={paragraph:'p',bulletList:'ul',orderedList:'ol',listItem:'li',blockquote:'blockquote',codeBlock:'pre',taskList:'ul',taskItem:'li',table:'table',tableRow:'tr',tableCell:'td',tableHeader:'th',horizontalRule:'hr',hardBreak:'br'};
  let remaining=4000;
  function append(parent:HTMLElement,n:JSONContent){
    if(--remaining<0)return;
    const type=n.type??'';
    if(type==='text'){
      const span=document.createElement('span');span.textContent=n.text??'';
      for(const mark of n.marks??[]){
        if(mark.type==='bold')span.style.fontWeight='bold';
        if(mark.type==='italic')span.style.fontStyle='italic';
        if(mark.type==='strike')span.style.textDecoration='line-through';
        if(mark.type==='underline'||mark.type==='link')span.style.textDecoration='underline';
        if(mark.type==='highlight')span.style.background='var(--note-highlight)';
        if(mark.type==='code')span.style.fontFamily='monospace';
      }
      parent.append(span);return;
    }
    if(type==='localImage'){
      const img=document.createElement('img');img.alt=String(n.attrs?.alt||'Local image');parent.append(img);
      if(typeof n.attrs?.assetId==='string')image(img,n.attrs.assetId);
      return;
    }
    if(type==='interactiveComponent'){
      const p=document.createElement('p');p.textContent=String(n.attrs?.fallback||n.attrs?.fallbackText||'Interactive component');parent.append(p);return;
    }
    const tag=type==='heading'?'h'+Math.min(6,Math.max(1,Number(n.attrs?.level)||2)):Object.hasOwn(tags,type)?tags[type]:'div';
    const el=document.createElement(tag);
    if(type==='taskItem')el.append(n.attrs?.checked?'☑ ':'☐ ');
    if(type==='indentGroup'&&n.attrs?.inset)el.style.paddingInlineStart='1em';
    if(type==='paragraph'&&Number.isInteger(n.attrs?.indent)&&n.attrs!.indent>0)
      el.style.marginInlineStart=Math.min(8,n.attrs!.indent)+'em';
    if(type==='notePanel')el.classList.add('glimpse-panel');
    if(n.attrs?.latex)el.textContent=String(n.attrs.latex);
    for(const child of n.content??[]){if(remaining<=0)break;append(el,child);}
    parent.append(el);
  }
  for(const child of note.content.content??[]){if(remaining<=0)break;append(body,child);}
  if(remaining<=0)body.append('Open the note to continue reading.');
  else if(!body.textContent?.trim()&&!body.querySelector('img'))body.append('Blank note');
  return body;
}

export function initializePreview(api:PreviewSource, open:(id:string)=>void, active:()=>Note|null){
  const preview=document.createElement('section');preview.id='note-glimpse';preview.hidden=true;
  preview.setAttribute('aria-label','Read-only note preview');
  document.body.append(preview);
  let timer:ReturnType<typeof setTimeout>|undefined, dismiss:ReturnType<typeof setTimeout>|undefined;
  let source:HTMLElement|null=null,ticket=0;
  const urls=new Set<string>();
  const observe=new IntersectionObserver(entries=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      observe.unobserve(entry.target);
      const img=entry.target as HTMLImageElement, id=source?.dataset.tile, key=img.dataset.asset;
      if(!id||!key)continue;
      const epoch=ticket;
      void api.assetUrl(id,key).then(url=>{
        if(ticket!==epoch||!preview.contains(img)){api.releaseAssetUrl(url);return;}
        urls.add(url);img.src=url;
      },()=>{img.alt='Local image unavailable';});
    }
  },{root:preview});
  function close(){
    ++ticket;clearTimeout(timer);clearTimeout(dismiss);observe.disconnect();
    for(const url of urls)api.releaseAssetUrl(url);urls.clear();
    preview.hidden=true;preview.replaceChildren();source=null;
  }
  function leave(){clearTimeout(dismiss);dismiss=setTimeout(close,210);}
  function place(anchor:HTMLElement){
    const r=anchor.getBoundingClientRect();
    const x=Math.min(innerWidth-preview.offsetWidth-12,Math.max(12,r.left+r.width/2-preview.offsetWidth/2));
    let y=r.top-preview.offsetHeight+6;
    if(y<12)y=r.bottom-6;
    if(anchor.closest('#navigation-panel')){
      const edge=anchor.closest('#navigation-panel')!.getBoundingClientRect().right;
      if(edge+preview.offsetWidth+10<=innerWidth){preview.style.left=Math.round(r.right-4)+'px';preview.style.top=Math.max(10,Math.min(r.top-20,innerHeight-preview.offsetHeight-10))+'px';return;}
    }
    preview.style.left=x+'px';preview.style.top=Math.max(12,Math.min(y,innerHeight-preview.offsetHeight-12))+'px';
  }
  async function show(anchor:HTMLElement,epoch:number) {
    const id=anchor.dataset.tile!;
    if(ticket!==epoch||!anchor.isConnected||anchor.closest('[hidden]')||document.querySelector('dialog[open]')||document.body.classList.contains('connection-dragging'))return;
    preview.replaceChildren();preview.hidden=false;preview.dataset.noteTarget=id;
    const button=document.createElement('button');button.type='button';button.className='glimpse-heading';button.textContent=anchor.querySelector('.tile-title')?.textContent||'Untitled';
    const action=document.createElement('small');action.textContent='Open ↗';button.append(action);
    const status=document.createElement('p');status.textContent='Loading preview…';preview.append(button,status);place(anchor);
    try {
      const current=active(), note=current?.id===id?current:await api.load(id);
      if(epoch!==ticket)return;
      const tags=document.createElement('div');tags.className='glimpse-tags';tags.textContent=note.tags.map(t=>'#'+t).join(' ');
      status.replaceWith(tags,previewBody(note,(img,key)=>{img.dataset.asset=key;observe.observe(img);}));
    } catch {if(epoch===ticket)status.textContent='Preview unavailable.';}
  }
  function schedule(anchor:HTMLElement,delay:number){
    clearTimeout(dismiss);
    if(source===anchor)return;
    close();source=anchor;const epoch=ticket;timer=setTimeout(()=>void show(anchor,epoch),delay);
  }
  document.addEventListener('pointerover',e=>{
    const el=e.target as Element;
    if(preview.contains(el)){clearTimeout(dismiss);return;}
    const tile=el.closest<HTMLElement>('[data-tile]');
    if(tile&&e.pointerType!=='touch'&&!e.buttons)schedule(tile,315);
  });
  document.addEventListener('pointerout',e=>{
    if(source?.contains(e.target as Node)&&!(e.relatedTarget instanceof Node&&source.contains(e.relatedTarget)))leave();
  });
  preview.onpointerleave=leave;
  preview.onpointerenter=()=>clearTimeout(dismiss);
  preview.addEventListener('focusin',()=>clearTimeout(dismiss));
  preview.onclick=()=>{if(!source||window.getSelection()?.toString()&&preview.contains(window.getSelection()?.anchorNode??null))return;const id=source.dataset.tile!;close();open(id);};
  document.addEventListener('pointerdown',e=>{if(!preview.contains(e.target as Node))close();},true);
  document.addEventListener('keydown',e=>{
    const target=e.target as HTMLElement;
    if(e.key===' '&&target?.dataset?.tile){e.preventDefault();schedule(target,0);return;}
    if(e.key==='Escape'&&!preview.hidden){e.preventDefault();e.stopImmediatePropagation();const anchor=source;close();anchor?.focus({preventScroll:true});}
    if(!preview.hidden&&['PageDown','PageUp'].includes(e.key)){e.preventDefault();preview.scrollBy(0,preview.offsetHeight*(e.key==='PageUp'?-.7:.7));}
  },true);
  document.addEventListener('scroll',e=>{if(source&&!preview.contains(e.target as Node))close();},true);
  window.addEventListener('resize',close);
  return {close};
}
