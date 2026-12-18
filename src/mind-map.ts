import {
  addTopic, arrangeTopics, bounds, center, copySelection, createMap, defaultInk, duplicateItems, isLine, isNode,
  itemBounds, makeNode, mapHistory, mapId, mapNode, moveItems, parseMap, pointBounds, removeItems,
  validateMap, type Anchor, type Box, type MapItem, type MapNode, type MapScene, type Point, type Style,
} from './mind-map-model.ts';
import { readScene } from './mind-map-png.ts';
import { drawItem, drawScene, el, fitLabel, mapPNG, mapSVG } from './mind-map-render.ts';
import { tools, mapMarkup, type Tool } from './mind-map-ui.ts';
import './mind-map.css';

type Options={
  bytes?:Uint8Array;
  save:(file:File,alt:string)=>Promise<void>;
  closed:()=>void;
};
type Drag={
  id:number; start:Point; last:Point; origin:Point; moved:boolean; kind:'pan'|'move'|'resize'|'marquee'|'draw'|'erase';
  translated?:Point; item?:MapItem; initialIds:string[]; initialBox?:Box;
};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const overlaps=(a:Box,b:Box)=>a.x<=b.x+b.w&&b.x<=a.x+a.w&&a.y<=b.y+b.h&&b.y<=a.y+a.h;
const visual=(n:number)=>Math.round(n*100)/100;

export function openMindMap(options:Options){
  let scene=options.bytes?readScene(options.bytes):createMap();
  if(!scene)throw Error('This image has no editable Noted map data. Its preview is still available.');
  return edit(scene,options);
}

function edit(initial:MapScene,o:Options){
  const dialog=document.createElement('dialog');
  dialog.id='mind-map-editor';dialog.setAttribute('aria-label','Mind map editor');
  dialog.innerHTML=mapMarkup(!!o.bytes);
  document.body.append(dialog);
  const $=<T extends HTMLElement>(s:string)=>dialog.querySelector<T>(s)!;
  const action=(id:string)=>$<HTMLButtonElement>('[data-map-action="'+id+'"]');
  const view=$('.mm-view'),label=$<HTMLTextAreaElement>('.mm-label'),inspector=$('.mm-inspector');
  const canvas=dialog.querySelector<SVGSVGElement>('.mm-canvas')!;
  const camera=canvas.querySelector<SVGGElement>('.mm-camera')!;
  const objects=canvas.querySelector<SVGGElement>('.mm-objects')!;
  const overlay=canvas.querySelector<SVGGElement>('.mm-overlay')!;
  const confirm=$('.mm-confirm'),menu=$('.mm-export'),help=$('.mm-help'),status=$('.mm-message');
  let scale=1,pan={x:0,y:0},grid=true,snap=false,holdSpace=false;
  let tool:Tool='select',selected:string[]=[],drag:Drag|undefined,editing:string|undefined;
  let scene=structuredClone(initial),saving=false,closed=false,redraw=0;
  let style:Style & {fill:string;size:number}={...defaultInk,fill:'#f3f8fd',size:17};
  let messageTimer:ReturnType<typeof setTimeout>|undefined;
  let hoverId:string|undefined;
  let tap:{id?:string;time:number;point:Point}|undefined;
  let clipboard:MapScene|undefined;
  const history=mapHistory(initial);
  const original=JSON.stringify(initial);
  const dirty=()=>Boolean(editing&&mapNode(scene,editing)?.text!==label.value||JSON.stringify(scene)!==original);
  const primary=()=>selected.length===1?mapNode(scene,selected[0]):undefined;
  const world=(p:Point):Point=>({x:(p.x-pan.x)/scale,y:(p.y-pan.y)/scale});
  const local=(e:MouseEvent)=>{const b=canvas.getBoundingClientRect();return {x:e.clientX-b.left,y:e.clientY-b.top};};
  const gridPoint=(p:Point)=>snap?{x:Math.round(p.x/16)*16,y:Math.round(p.y/16)*16}:p;
  const viewCenter=()=>({x:view.clientWidth/2,y:view.clientHeight/2});
  const hit=(target:EventTarget|null)=>(target as Element|null)?.closest<SVGElement>('[data-item]')?.dataset.item;
  function message(value:string|unknown){
    status.textContent=value instanceof Error?value.message:String(value);
    status.hidden=false;clearTimeout(messageTimer);messageTimer=setTimeout(()=>{status.hidden=true;},4200);
  }
  function placeLabel(){
    const node=primary();if(!node||label.hidden)return;
    const w=Math.min(view.clientWidth-40,Math.max(190,node.w*scale));
    const h=Math.min(view.clientHeight-100,Math.max(56,node.h*scale));
    const p=center(node);
    Object.assign(label.style,{
      left:clamp(p.x*scale+pan.x-w/2,12,view.clientWidth-w-12)+'px',
      top:clamp(p.y*scale+pan.y-h/2,60,view.clientHeight-h-40)+'px',
      width:w+'px',height:h+'px',fontSize:clamp(node.size*scale,14,30)+'px',
    });
  }
  function updateCamera(){
    camera.setAttribute('transform','translate('+pan.x+' '+pan.y+') scale('+scale+')');
    view.style.backgroundPosition=(pan.x-1)+'px '+(pan.y-1)+'px';
    const step=16*scale*(scale<.45?4:scale<.9?2:1);
    view.style.backgroundSize=step+'px '+step+'px';
    action('zoom').textContent=Math.round(scale*100)+'%';
    placeLabel();
  }
  function zoomAt(value:number,p=viewCenter()){
    const before=world(p);scale=clamp(value,.005,6);pan={x:p.x-before.x*scale,y:p.y-before.y*scale};updateCamera();highlight();
  }
  function fit(){
    const margin=inspector.hidden?0:Math.min(308,view.clientWidth*.4);
    const r=bounds(scene),p=center(r),centerView={x:(view.clientWidth-margin)/2,y:view.clientHeight/2};
    scale=clamp(Math.min((view.clientWidth-margin-135)/Math.max(r.w,1),(view.clientHeight-206)/Math.max(r.h,1)),.001,1.25);
    pan={x:centerView.x-p.x*scale,y:centerView.y-p.y*scale};updateCamera();highlight();
  }
  function reveal(node:MapNode){
    const right=view.clientWidth-(inspector.hidden?54:280), bottom=view.clientHeight-100;
    const left=node.x*scale+pan.x,top=node.y*scale+pan.y;
    if(left+node.w*scale>right)pan.x+=right-left-node.w*scale;
    if(top+node.h*scale>bottom)pan.y+=bottom-top-node.h*scale;
    if(left<32)pan.x+=32-left;
    if(top<86)pan.y+=86-top;
    updateCamera();
  }
  function highlight(){
    overlay.replaceChildren();
    const node=primary();
    if(drag?.kind==='marquee'){
      const box=pointBounds([drag.start,drag.last]);
      overlay.append(el('rect',{...box,class:'mm-marquee','vector-effect':'non-scaling-stroke'}));
    }
    if(editing)return;
    for(const item of scene.items){
      if(!selected.includes(item.id)&&hoverId!==item.id)continue;
      const box=itemBounds(scene,item);
      const d=5/scale;
      overlay.append(el('rect',{x:box.x-d,y:box.y-d,width:box.w+2*d,height:box.h+2*d,
        rx:5/scale,class:selected.includes(item.id)?'mm-bounds':'mm-target','vector-effect':'non-scaling-stroke'}));
    }
    if(!node||tool!=='select'||drag)return;
    const handle=el('g',{transform:'translate('+(node.x+node.w+5/scale)+' '+(node.y+node.h+5/scale)+') scale('+1/scale+')','data-resize':'true',class:'mm-handle'});
    handle.append(el('rect',{x:-6,y:-6,width:12,height:12,rx:3}));
    const add=el('g',{transform:'translate('+(node.x+node.w+24/scale)+' '+(node.y+node.h/2)+') scale('+1/scale+')','data-child':'true',class:'mm-child'});
    const title=el('title');title.textContent='Add child topic (Tab)';
    add.append(title,el('circle',{r:11}),el('path',{d:'M-4 0h8M0-4v8',stroke:'white','stroke-width':1.7,'stroke-linecap':'round'}));
    overlay.append(handle,add);
  }
  function sync(){
    const node=primary();
    const active=scene.items.find(i=>selected.includes(i.id));
    const color={...style,...active};
    for(const button of dialog.querySelectorAll<HTMLButtonElement>('[data-map-tool]'))button.setAttribute('aria-pressed',String(button.dataset.mapTool===tool));
    for(const button of dialog.querySelectorAll<HTMLButtonElement>('[data-map-action]')){
      const name=button.dataset.mapAction;
      const disabled=name==='undo'?!history.canUndo():name==='redo'?!history.canRedo():
        ['copy','delete','front','backLayer'].includes(name!)?!selected.length:
        ['branch','edit'].includes(name!)?!node:
        ['left','level','middle'].includes(name!)?scene.items.filter(i=>isNode(i)&&selected.includes(i.id)).length<2:
        name==='map'?!scene.items.some(i=>i.kind==='branch'):name==='save'?!scene.items.length:false;
      button.disabled=disabled||saving;
    }
    for(const [k,value] of Object.entries({grid,snap,sliders:!inspector.hidden,help:!help.hidden}))action(k).setAttribute('aria-pressed',String(value));
    for(const input of dialog.querySelectorAll<HTMLInputElement>('[data-map-input]')){
      const key=input.dataset.mapInput!;
      const value=color[key as keyof typeof color];
      if(['x','y','w','h'].includes(key)){
        input.disabled=!node;
        input.value=node?String(visual(node[key as keyof Box])):'';
      }else if(input.type==='checkbox')input.checked=!!value;
      else if(value!=='none')input.value=String(value);
    }
    for(const b of dialog.querySelectorAll<HTMLButtonElement>('[data-paint]')){
      b.setAttribute('aria-pressed',String(b.dataset.paint===color[b.parentElement!.dataset.field as 'fill'|'stroke']));
    }
    view.dataset.tool=holdSpace?'hand':tool;view.dataset.grid=String(grid);
  }
  const rendered=new Map<string,SVGGElement>();
  function draw(){
    if(redraw)cancelAnimationFrame(redraw);redraw=0;
    // Leave unrelated SVG and labels alone while a pointer is moving.
    // The final commit rebuilds the scene once and clears temporary transforms.
    if(drag&&(drag.kind==='move'||drag.kind==='resize'||drag.kind==='draw')){
      const affected=new Set(selected);
      for(const item of scene.items){
        if(!affected.has(item.id)&&(!isLine(item)||![item.from,item.to].some(a=>'node' in a&&affected.has(a.node))))continue;
        const old=rendered.get(item.id);
        if(!old)continue;
        if(drag.translated&&!isLine(item)){
          old.setAttribute('transform','translate('+drag.translated.x+' '+drag.translated.y+')');
        }else{
          const next=drawItem(scene,item);
          old.replaceWith(next);rendered.set(item.id,next);
        }
      }
    }else if(drag?.kind!=='marquee'){
      drawScene(objects,scene);
      rendered.clear();
      for(const group of objects.querySelectorAll<SVGGElement>('[data-item]'))rendered.set(group.dataset.item!,group);
    }
    highlight();
  }
  function animate(){if(!redraw)redraw=requestAnimationFrame(draw);}
  function render(){draw();sync();}
  function commit(){
    try{history.commit(scene);}
    catch(e){scene=history.current();selected=selected.filter(id=>scene.items.some(i=>i.id===id));message(e);}
    render();
  }
  function choose(value:Tool){
    tool=value;hoverId=undefined;holdSpace=false;
    if(!['select','hand'].includes(tool))selected=[];
    highlight();sync();view.focus({preventScroll:true});
  }
  function changeHistory(redo=false){
    const next=redo?history.redo():history.undo();
    if(next){scene=next;selected=[];render();}
  }
  function finishText(apply=true){
    if(!editing)return;
    const node=mapNode(scene,editing);
    editing=undefined;label.hidden=true;
    if(apply&&node){
      node.text=label.value;
      try{fitLabel(node);commit();}catch(error){scene=history.current();message(error);render();}
    }else render();
  }
  function editText(node:MapNode){
    if(editing)finishText();
    selected=[node.id];tool='select';editing=node.id;reveal(node);
    label.value=node.text;label.hidden=false;placeLabel();render();
    label.focus({preventScroll:true});label.select();
  }
  function branch(sibling:boolean){
    const base=primary();if(!base){message('Select a topic first.');return;}
    const child=addTopic(scene,base.id,sibling);selected=[child.id];commit();
    if(primary())editText(child);
  }
  function erase(id:string){
    removeItems(scene,[id]);selected=selected.filter(v=>scene.items.some(i=>i.id===v));
  }
  function removeSelection(){removeItems(scene,selected);selected=[];commit();}
  function changeStyle(field:string,value:string|number|boolean){
    const node=primary();
    if(['x','y','w','h'].includes(field)){
      if(!node)return;
      node[field as keyof Box]=Number(value);
    }else{
      Object.assign(style,{[field]:value});
      for(const item of scene.items){
        if(!selected.includes(item.id)||(!(field in item)))continue;
        Object.assign(item,{[field]:value});
        if(isNode(item)&&field==='size')fitLabel(item);
      }
    }
    commit();
  }
  function align(kind:string){
    const r=bounds(scene,scene.items.filter(i=>isNode(i)&&selected.includes(i.id)).map(i=>i.id));
    for(const n of scene.items)if(isNode(n)&&selected.includes(n.id)){
      if(kind==='left')n.x=r.x;
      if(kind==='middle')n.x=r.x+(r.w-n.w)/2;
      if(kind==='level')n.y=r.y+(r.h-n.h)/2;
    }
    commit();
  }

  function anchor(q:Point,excluded?:string):Anchor{
    for(let i=scene.items.length-1;i>=0;i--){
      const n=scene.items[i];
      if(!isNode(n)||n.id===excluded)continue;
      const margin=8/scale;
      if(q.x>=n.x-margin&&q.x<=n.x+n.w+margin&&q.y>=n.y-margin&&q.y<=n.y+n.h+margin)return {node:n.id};
    }
    return gridPoint(q);
  }
  const ink=()=>({stroke:style.stroke,weight:style.weight,dashed:style.dashed,rough:style.rough});
  canvas.addEventListener('pointerdown',e=>{
    if(e.button!==0&&e.button!==1||drag||saving||!confirm.hidden)return;
    if(editing)finishText();
    menu.hidden=true;help.hidden=true;view.focus({preventScroll:true});
    const raw=local(e),p=world(raw),start=gridPoint(p),id=hit(e.target);
    if((e.target as Element).closest('[data-child]')){branch(false);return;}
    e.preventDefault();
    if(tool==='select'&&!holdSpace&&!e.shiftKey&&!e.metaKey&&!e.ctrlKey&&e.button===0){
      const now=performance.now();
      if(tap&&tap.id===id&&now-tap.time<410&&Math.hypot(tap.point.x-raw.x,tap.point.y-raw.y)<5){
        tap=undefined;
        if(id){const n=mapNode(scene,id);if(n)editText(n);}
        else{const node=makeNode('text',p.x-90,p.y-18);scene.items.push(node);selected=[node.id];commit();if(primary())editText(node);}
        return;
      }
      tap={id,time:now,point:raw};
    }else tap=undefined;
    const active=primary();
    const gesture:Drag={id:e.pointerId,start:p,last:p,origin:raw,moved:false,kind:'pan',initialIds:[...selected]};
    if(!holdSpace&&e.button!==1&&tool!=='hand'){
      if(tool==='select'){
        if((e.target as Element).closest('[data-resize]')&&active){
          gesture.kind='resize';gesture.initialBox=itemBounds(scene,active);
        }else if(id){
          if(e.shiftKey||e.ctrlKey||e.metaKey)selected=selected.includes(id)?selected.filter(n=>n!==id):[...selected,id];
          else if(!selected.includes(id))selected=[id];
          if(e.altKey)selected=duplicateItems(scene,selected);
          gesture.kind='move';gesture.translated={x:0,y:0};
        }else{
          if(!e.shiftKey)selected=[];
          gesture.kind='marquee';gesture.initialIds=[...selected];
        }
      }else if(tool==='eraser'){
        gesture.kind='erase';if(id)erase(id);
      }else{
        gesture.kind='draw';gesture.start=start;
        let item:MapItem;
        if(tool==='line'||tool==='arrow'){
          const from=anchor(p);
          item={...ink(),id:mapId(),kind:tool,from,to:start};
        }else if(tool==='pen')item={...ink(),id:mapId(),kind:'pen',points:[p]};
        else{
          const n=makeNode(tool,start.x,start.y);
          Object.assign(n,ink(),{size:style.size});
          if(tool!=='text'&&(tool!=='sticky'||style.fill!=='#f3f8fd'))n.fill=style.fill;
          item=n;
        }
        scene.items.push(item);gesture.item=item;selected=[item.id];
      }
    }
    if(gesture.kind==='draw'||(gesture.kind==='move'&&e.altKey))draw();
    drag=gesture;canvas.setPointerCapture(e.pointerId);canvas.classList.toggle('panning',gesture.kind==='pan');
    highlight();sync();
  });
  function dragTo(e:PointerEvent){
    if(!drag||drag.id!==e.pointerId)return;
    const raw=local(e),p=world(raw),next=gridPoint(p),d=drag;
    if(Math.hypot(raw.x-d.origin.x,raw.y-d.origin.y)>3)d.moved=true;
    if(d.moved)tap=undefined;
    if(!d.moved&&d.kind!=='erase')return;
    if(d.kind==='pan'){
      pan.x+=raw.x-d.origin.x;pan.y+=raw.y-d.origin.y;d.origin=raw;updateCamera();return;
    }
    d.last=p;
    if(d.kind==='move'&&d.translated){
      const delta=gridPoint({x:p.x-d.start.x,y:p.y-d.start.y});
      moveItems(scene,selected,delta.x-d.translated.x,delta.y-d.translated.y);
      d.translated=delta;
    }else if(d.kind==='resize'&&d.initialBox){
      const n=primary();if(!n)return;
      n.w=clamp(d.initialBox.w+next.x-d.start.x,32,12000);
      n.h=clamp(e.shiftKey?n.w*d.initialBox.h/d.initialBox.w:d.initialBox.h+next.y-d.start.y,24,12000);
    }else if(d.kind==='marquee'){
      const rect=pointBounds([d.start,p]);
      selected=Array.from(new Set([...d.initialIds,...scene.items.filter(i=>!isLine(i)&&overlaps(rect,itemBounds(scene,i))).map(i=>i.id)]));
    }else if(d.kind==='erase'){
      const id=hit(document.elementFromPoint(e.clientX,e.clientY));if(id)erase(id);
    }else if(d.kind==='draw'&&d.item){
      const item=d.item;
      if(isLine(item)){
        const end=anchor(p,'node' in item.from?item.from.node:undefined);
        hoverId='node' in end?end.node:undefined;
        if(e.shiftKey&&'x' in end&&'x' in item.from){
          if(Math.abs(end.x-item.from.x)<Math.abs(end.y-item.from.y))end.x=item.from.x;else end.y=item.from.y;
        }
        item.to=end;
      }else if(isNode(item)){
        const dx=next.x-d.start.x,dy=next.y-d.start.y;
        const w=Math.max(24,Math.abs(dx)),h=Math.max(24,Math.abs(dy));
        item.w=e.shiftKey?Math.max(w,h):w;item.h=e.shiftKey?item.w:h;
        item.x=d.start.x-(dx<0?item.w:0);item.y=d.start.y-(dy<0?item.h:0);
      }else{
        const last=item.points.at(-1)!;
        if(Math.hypot(p.x-last.x,p.y-last.y)*scale>=1.3&&item.points.length<20000)item.points.push(p);
      }
    }
    animate();
  }
  canvas.addEventListener('pointermove',dragTo);
  function release(e?:PointerEvent){
    const d=drag;if(!d||e&&d.id!==e.pointerId)return;
    if(e?.type==='pointerup')dragTo(e);
    drag=undefined;hoverId=undefined;canvas.classList.remove('panning');
    if(canvas.hasPointerCapture(d.id))canvas.releasePointerCapture(d.id);
    if(e?.type!=='pointerup'){
      scene=history.current();selected=d.initialIds;render();return;
    }
    if(d.kind==='draw'&&d.item){
      const item=d.item;
      if(!d.moved&&isNode(item)){item.x-=item.w/2;item.y-=item.h/2;}
      if(!d.moved&&isLine(item))item.to={x:d.start.x+132,y:d.start.y+55};
      if(item.kind!=='pen')tool='select';
      const text=item.kind==='text'||item.kind==='sticky';
      if(item.kind==='pen')selected=[];
      commit();
      if(text&&isNode(item)&&primary())editText(item);
    }else if(d.kind==='pan'||d.kind==='marquee')render();else commit();
  }
  canvas.addEventListener('pointerup',release);
  canvas.addEventListener('pointercancel',release);
  canvas.addEventListener('lostpointercapture',release);
  view.addEventListener('wheel',e=>{
    if(e.target===label||drag)return;
    e.preventDefault();
    if(e.shiftKey){pan.x-=e.deltaY;pan.y-=e.deltaX;updateCamera();return;}
    zoomAt(scale*Math.exp(-e.deltaY*(e.deltaMode===1?.025:.0016)),local(e));
  },{passive:false});
  label.onblur=()=>finishText();
  label.onkeydown=e=>{
    if(e.isComposing)return;
    if(e.key==='Escape'||e.key==='Tab'||(e.key==='Enter'&&!e.shiftKey)){
      e.preventDefault();e.stopPropagation();finishText(e.key!=='Escape');view.focus({preventScroll:true});
      if(e.key==='Tab')branch(false);
    }
  };

  function download(blob:Blob,name:string){
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=name;dialog.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function close(){
    if(closed)return;
    closed=true;
    if(redraw)cancelAnimationFrame(redraw);
    window.removeEventListener('blur',blur);window.removeEventListener('resize',fit);
    clearTimeout(messageTimer);dialog.close();dialog.remove();o.closed();
  }
  function cancel(){
    if(saving)return;
    if(drag){release();return;}
    if(editing){finishText(false);view.focus();return;}
    if(!confirm.hidden){keep();return;}
    if(!menu.hidden||!help.hidden){menu.hidden=true;help.hidden=true;sync();return;}
    if(!dirty()){close();return;}
    confirm.hidden=false;
    for(const c of dialog.children)if(c!==confirm)(c as HTMLElement).inert=true;
    action('keep').focus();
  }
  function keep(){
    for(const c of dialog.children)(c as HTMLElement).inert=false;
    confirm.hidden=true;view.focus();
  }
  async function save(){
    if(saving||drag||!confirm.hidden)return;
    finishText();
    if(!scene.items.length){message('Add a topic or shape first.');return;}
    saving=true;sync();dialog.setAttribute('aria-busy','true');view.inert=true;
    try{
      const content=await mapPNG(scene);
      const title=scene.items.filter(isNode).find(n=>n.text.trim())?.text.trim().replace(/\s+/g,' ').slice(0,140);
      const file=new File([content],'mind-map.png',{type:'image/png'});
      await o.save(file,'Mind map · '+(title||'Drawing'));
      close();
    }catch(error){message(error);}
    finally{saving=false;if(!closed){dialog.removeAttribute('aria-busy');view.inert=false;sync();}}
  }
  function run(name:string){
    if(saving||drag)return;
    if(!confirm.hidden&&name!=='keep'&&name!=='discard')return;
    if(name!=='download')menu.hidden=true;
    if(name!=='help')help.hidden=true;
    switch(name){
      case 'close':cancel();return;
      case 'discard':close();return;
      case 'keep':keep();return;
      case 'save':void save();return;
      case 'undo':changeHistory();break;
      case 'redo':changeHistory(true);break;
      case 'minus':zoomAt(scale/1.2);break;
      case 'plus':zoomAt(scale*1.2);break;
      case 'zoom':zoomAt(1);break;
      case 'fit':fit();break;
      case 'grid':grid=!grid;break;
      case 'snap':snap=!snap;break;
      case 'download':menu.hidden=!menu.hidden;if(!menu.hidden)action('png').focus();return;
      case 'png':void mapPNG(scene,false).then(blob=>download(blob,'mind-map.png')).catch(message);break;
      case 'svg':download(new Blob([mapSVG(scene).source],{type:'image/svg+xml'}),'mind-map.svg');break;
      case 'data':download(new Blob([JSON.stringify(scene)],{type:'application/json'}),'mind-map.noted.json');break;
      case 'sliders':inspector.hidden=!inspector.hidden;fit();break;
      case 'closeStyle':inspector.hidden=true;fit();break;
      case 'help':help.hidden=!help.hidden;break;
      case 'branch':branch(false);return;
      case 'edit':{const n=primary();if(n)editText(n);return;}
      case 'map':arrangeTopics(scene);commit();fit();break;
      case 'copy':selected=duplicateItems(scene,selected);commit();break;
      case 'delete':removeSelection();break;
      case 'left':case 'middle':case 'level':align(name);break;
      case 'front':case 'backLayer':{
        const moved=scene.items.filter(i=>selected.includes(i.id)),rest=scene.items.filter(i=>!selected.includes(i.id));
        scene.items=name==='front'?[...rest,...moved]:[...moved,...rest];commit();break;
      }
    }
    sync();view.focus({preventScroll:true});
  }
  dialog.addEventListener('click',e=>{
    const button=(e.target as Element).closest('button');
    if(!button||button.disabled||saving)return;
    if(button.dataset.mapTool)choose(button.dataset.mapTool as Tool);
    else if(button.dataset.paint)changeStyle(button.parentElement!.dataset.field!,button.dataset.paint);
    else if(button.dataset.mapAction)run(button.dataset.mapAction);
  });
  dialog.addEventListener('change',e=>{
    const field=e.target as HTMLInputElement,name=field.dataset.mapInput;
    if(!name||saving)return;
    const value=field.type==='checkbox'?field.checked:field.type==='color'?field.value:Number(field.value);
    try{changeStyle(name,value);}catch(reason){scene=history.current();message(reason);render();}
  });
  const upload=$<HTMLInputElement>('[data-import-map]');
  upload.onchange=async()=>{
    const file=upload.files?.[0];if(!file||saving)return;
    upload.value='';menu.hidden=true;
    try{
      if(file.size>10*1024*1024)throw Error('Choose a map smaller than 10 MiB.');
      const imported=file.name.toLowerCase().endsWith('.png')?readScene(new Uint8Array(await file.arrayBuffer())):parseMap(await file.text());
      if(!imported)throw Error('No editable scene found. Choose an editable Noted map file.');
      if(saving||closed||drag)return;
      scene=imported;selected=[];commit();fit();message('Imported. Undo to return to the previous map.');
    }catch(e){message(e);}
  };
  dialog.addEventListener('cancel',e=>{e.preventDefault();cancel();});
  dialog.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    const key=e.key.toLowerCase(),mod=e.ctrlKey||e.metaKey;
    if(key==='escape'){
      e.preventDefault();e.stopPropagation();
      if(!confirm.hidden||editing||drag||!menu.hidden||!help.hidden)cancel();
      else if(tool!=='select')choose('select');
      else if(!inspector.hidden)run('closeStyle');
      else cancel();
      return;
    }
    if(!confirm.hidden)return;
    if(mod&&key==='s'){e.preventDefault();void save();return;}
    if((e.target as HTMLElement).closest('input,textarea,select')||saving||drag)return;
    if((e.target as HTMLElement).closest('button')&&['enter',' ','tab'].includes(key))return;
    let fn:(()=>void)|undefined;
    if(mod){
      if(key==='z'||key==='y')fn=()=>changeHistory(e.shiftKey||key==='y');
      else if((key==='c'||key==='x')&&selected.length)fn=()=>{
        clipboard=copySelection(scene,selected);
        if(key==='x')removeSelection();
      };
      else if(key==='v'&&clipboard?.items.length)fn=()=>{
        const block=structuredClone(clipboard!);
        selected=duplicateItems(block,block.items.map(i=>i.id));
        scene.items.push(...block.items.filter(i=>selected.includes(i.id)));commit();
      };
      else if(key==='d')fn=()=>run('copy');
      else if(key==='a')fn=()=>{selected=scene.items.map(i=>i.id);highlight();sync();};
      else if(['=','+','-','0'].includes(key))fn=()=>run(key==='0'?'fit':key==='-'?'minus':'plus');
    }else if(!e.altKey){
      const choice=tools.find(([, ,k])=>k.toLowerCase()===key);
      if(key==='tab'&&primary()&&!e.shiftKey)fn=()=>branch(false);
      else if(key==='enter'&&primary())fn=()=>branch(true);
      else if(key==='f2')fn=()=>run('edit');
      else if(key==='delete'||key==='backspace')fn=removeSelection;
      else if(key===' ')fn=()=>{holdSpace=true;sync();};
      else if(key==='?')fn=()=>run('help');
      else if(key==='0')fn=fit;
      else if(key.startsWith('arrow'))fn=()=>{
        const step=e.shiftKey?10:1;
        moveItems(scene,selected,key==='arrowright'?step:key==='arrowleft'?-step:0,key==='arrowup'?-step:key==='arrowdown'?step:0);
        commit();
      };
      else if(choice)fn=()=>choose(choice[0]);
    }
    if(fn){e.preventDefault();e.stopPropagation();if(!e.repeat||key.startsWith('arrow'))fn();}
  });
  dialog.addEventListener('keyup',e=>{if(e.key===' '){holdSpace=false;sync();}});
  function blur(){if(drag)release();holdSpace=false;sync();}
  window.addEventListener('blur',blur);window.addEventListener('resize',fit);
  dialog.showModal();
  selected=initial.items.length?[initial.items[0].id]:[];
  validateMap(scene);render();fit();view.focus();
  if(!o.bytes)editText(primary()!);
  return {dirty,requestClose(){
    if(saving||!confirm.hidden)return;
    if(drag)release();
    finishText();
    menu.hidden=true;help.hidden=true;
    cancel();
  }};
}
