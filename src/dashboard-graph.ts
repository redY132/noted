import type { NoteSummary, DashboardEdge } from './model.ts';
import { projected, rotation, visibleEdges, spatialLayout, orbitGuides } from './spatial-graph.ts';

export function initializeDashboardGraph(stage:HTMLElement, open:(id:string)=>void) {
  const pane=stage.closest<HTMLElement>('#note-dashboard')!;
  const canvas=pane.querySelector('canvas')!;
  const context=canvas.getContext('2d')!;
  const layer=stage.querySelector<HTMLElement>('.orbit-points')!;
  let nodes:NoteSummary[]=[], edges:DashboardEdge[]=[], root:string|undefined;
  let positions=spatialLayout([],[]), buttons=new Map<string,HTMLButtonElement>();
  let pointers:{id:string;x:number;y:number}[]=[], highlight:string|undefined;
  let yaw=0, pitch=-.23, zoom=1, paused=false, running=false;
  let drag:{id:number;x:number;y:number}|undefined, scale=1,w=0,h=0,top=0;
  let ink='',accent='',muted='';
  const guides=orbitGuides();
  const spin=rotation(()=>paint(),()=>!!drag||paused||document.documentElement.dataset.rotation==='off'||!!document.querySelector('dialog[open]'));
  function resize(){
    if(!running)return;
    const box=stage.getBoundingClientRect();
    w=box.width;h=box.height;scale=Math.min(devicePixelRatio||1,2);
    if(!w||!h)return;
    top=box.top-pane.getBoundingClientRect().top;
    const width=Math.round(w*scale), height=Math.round(pane.clientHeight*scale);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    const css=getComputedStyle(stage);
    const token=(k:string)=>css.getPropertyValue(k).trim();
    ink=token('--ui-text');accent=token('--orbit-ink');muted=token('--ui-muted');
    anchors();
  }
  function anchors(){
    if(!running)return;
    const box=stage.getBoundingClientRect();
    const selector=stage.closest<HTMLElement>('#note-dashboard')?.dataset.searching==='true'?'#dashboard-results':'#connected-strip';
    const row=document.querySelector<HTMLElement>(selector)!;
    const visible=row.getBoundingClientRect();
    pointers=[];
    for(const tile of row.querySelectorAll<HTMLElement>('[data-tile]')){
      if(!buttons.has(tile.dataset.tile!))continue;
      const r=tile.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(r.right<=visible.left||r.left>=visible.right||y<visible.top||y>visible.bottom)continue;
      pointers.push({id:tile.dataset.tile!,x:Math.min(visible.right-4,Math.max(visible.left+4,x))-box.left,y:(selector==='#dashboard-results'?Math.min(visible.bottom,r.bottom):r.top)-box.top});
    }
    paint();
  }
  // Two batched strokes give the front hemisphere more contrast than the
  // rear. Guides use the same camera as the notes, independent of edge count.
  function drawGuides(width:number,height:number) {
    const near=new Path2D(),far=new Path2D();
    for(const path of guides){
      let previous:{x:number;y:number;z:number}|undefined;
      let active:Path2D|undefined;
      for(const p of path){
        const v=projected(p,yaw+spin.angle,pitch);
        const x=w/2+width*v.x,y=h/2+height*v.y;
        if(previous){
          const current=previous.z+v.z>0?near:far;
          if(current!==active)current.moveTo(previous.x,previous.y);
          current.lineTo(x,y);
          active=current;
        }
        previous={x,y,z:v.z};
      }
    }
    const ctx=context;
    ctx.strokeStyle=accent;ctx.lineWidth=1;
    ctx.globalAlpha=.075;ctx.stroke(far);
    ctx.globalAlpha=.20;ctx.stroke(near);
    ctx.globalAlpha=1;
  }
  function paint(){
    if(!running||!w||!h)return;
    const ctx=context;
    ctx.setTransform(scale,0,0,scale,0,top*scale);ctx.clearRect(0,-top,w,canvas.height/scale);
    const width=Math.min(w*.4,h*1.32,450)*zoom,height=Math.min(h*.39,168)*zoom;
    if(positions.size>1)drawGuides(width,height);
    const coords=new Map<string,{x:number;y:number;scale:number}>();
    for(const [id,p] of positions){
      const v=projected(p,yaw+spin.angle,pitch);
      const x=w/2+width*v.x,y=h/2+height*v.y;
      coords.set(id,{x,y,scale:v.scale});
      const b=buttons.get(id)!;
      b.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%)';
      b.style.zIndex=String(id===highlight?50:id===root?40:Math.round(v.scale*10));
      b.style.setProperty('--orbit-scale',String(v.scale));
      if(id===highlight||id===root){
        const margin=Math.min(145,w/8)+5;
        b.classList.toggle('label-above',y>h-50);
        b.style.setProperty('--label-shift',Math.max(margin-x,Math.min(0,w-margin-x))+'px');
      }
      b.style.opacity=String(id===highlight||id===root?1:Math.min(1,v.scale*1.65-.72));
    }
    const focus=highlight||root;
    for(const link of edges){
      const a=coords.get(link.a),b=coords.get(link.b);
      if(!a||!b)continue;
      const lit=focus===link.a||focus===link.b;
      ctx.strokeStyle=lit?accent:muted;
      ctx.setLineDash(link.strength===null?[6,4]:[]);
      ctx.lineWidth=link.strength===null?1.3:.6+link.strength*.4;
      ctx.globalAlpha=highlight&&!lit?.14:Math.min(1,(lit?.73:.53)*Math.min(a.scale,b.scale));
      ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    }
    ctx.setLineDash([]);
    // Dotted leaders identify cards. Only solid segments above represent saved connections.
    for(const pointer of pointers){
      const point=coords.get(pointer.id);
      if(!point)continue;
      const lit=pointer.id===highlight;
      ctx.globalAlpha=lit?.88:highlight?.09:.31;ctx.strokeStyle=lit?accent:ink;ctx.lineWidth=lit?1.65:1;
      ctx.setLineDash([2,4]);ctx.beginPath();ctx.moveTo(point.x,point.y);
      ctx.bezierCurveTo(point.x,point.y+(pointer.y-point.y)*.45,pointer.x,(point.y+pointer.y)/2,pointer.x,pointer.y);
      ctx.stroke();
    }
    ctx.setLineDash([]);ctx.globalAlpha=1;
    if(highlight&&coords.has(highlight)){
      const p=coords.get(highlight)!;
      ctx.beginPath();ctx.arc(p.x,p.y,14,0,2*Math.PI);ctx.strokeStyle=accent;ctx.stroke();
    }
  }
  const resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);resizeObserver.observe(pane);
  const themeObserver=new MutationObserver(resize);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','style']});
  function setHighlight(id?:string) {
    if(highlight===id)return;
    buttons.get(highlight??'')?.classList.remove('is-lit');
    highlight=id;
    buttons.get(id??'')?.classList.add('is-lit');
    for(const card of stage.closest('#note-dashboard')!.querySelectorAll<HTMLElement>('[data-tile]'))card.classList.toggle('is-lit',card.dataset.tile===id);
    paint();
  }
  function update(items:NoteSummary[],pairs:DashboardEdge[],center?:string) {
    const ids=items.map(n=>n.id);
    running=true;nodes=items;root=center;edges=visibleEdges(ids,pairs);
    positions=spatialLayout(ids,edges,center);
    const saved=edges.filter(e=>e.strength!==null).length;
    stage.dataset.edges=String(saved);
    stage.dataset.references=String(edges.length-saved);
    stage.dataset.nodes=String(items.length);
    const next=new Map<string,HTMLButtonElement>();
    for(const note of nodes){
      const id=note.id, b=buttons.get(id)??document.createElement('button');
      b.type='button';b.className='orbit-point';b.dataset.noteTarget=id;b.dataset.orbit=id;
      b.classList.toggle('is-root',id===root);b.classList.toggle('is-lit',id===highlight);
      b.setAttribute('aria-label','Open '+(note.title||'Untitled'));
      const label=document.createElement('span');label.textContent=note.title||'Untitled';b.replaceChildren(label);
      b.onpointerenter=()=>setHighlight(id);b.onpointerleave=()=>setHighlight();
      b.onfocus=()=>setHighlight(id);b.onblur=()=>setHighlight();
      b.onpointerdown=e=>{if(e.button===0)b.setPointerCapture(e.pointerId);};
      b.onclick=()=>open(id);
      if(!b.parentElement)layer.append(b);
      next.set(id,b);
    }
    for(const [id,b] of buttons)if(!next.has(id))b.remove();
    buttons=next;
    resize();
    if(nodes.length>1&&!paused)spin.start();else spin.stop();
  }
  stage.onpointerdown=e=>{
    if(e.button!==0||(e.target as Element).closest('button'))return;
    stage.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY};
  };
  stage.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    yaw+=(e.clientX-drag.x)*.009;pitch=Math.max(-1.5,Math.min(1.5,pitch+(e.clientY-drag.y)*.009));
    drag.x=e.clientX;drag.y=e.clientY;paint();
  };
  stage.onlostpointercapture=()=>{drag=undefined;};
  stage.addEventListener('wheel',e=>{
    if(!nodes.length)return;
    e.preventDefault();zoom=Math.max(.5,Math.min(1.5,zoom*Math.exp(-e.deltaY*.001)));paint();
  },{passive:false});
  return {update,anchors,setHighlight,
    pause(value:boolean){paused=value;if(paused)spin.stop();else if(running&&nodes.length>1)spin.start();},
    reset(){yaw=0;pitch=-.23;zoom=1;paint();},
    clear(){running=false;spin.stop();drag=undefined;highlight=undefined;buttons.clear();layer.replaceChildren();positions.clear();nodes=[];edges=[];pointers=[];context.clearRect(0,-top,w,canvas.height/scale);}
  };
}
