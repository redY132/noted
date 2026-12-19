import type { NoteSummary, DashboardEdge } from './model.ts';
import { projectPlane, rotation, visibleEdges } from './spatial-graph.ts';
import { browseScene, graphNodes, boundNodes, browseForces, type GraphNode } from './browse-graph.ts';

export function initializeDashboardGraph(stage:HTMLElement, open:(id:string)=>void) {
  const pane=stage.closest<HTMLElement>('#note-dashboard')!;
  const leaders=pane.querySelector<SVGSVGElement>('.orbit-leaders')!;
  const scene=browseScene(stage.querySelector<SVGSVGElement>('.orbit-scene')!,'dashboard');
  const layer=stage.querySelector<HTMLElement>('.orbit-points')!;
  let nodes:GraphNode[]=[], buttons=new Map<string,HTMLButtonElement>();
  let pointers:{id:string;x:number;y:number;path:SVGPathElement}[]=[], highlight:string|undefined,root:string|undefined;
  let yaw=0, pitch=0, zoom=1, paused=false, running=false;
  let drag:{id:number;x:number;y:number}|undefined, w=0,h=0,top=0;
  let layoutWidth=0,layoutHeight=0;
  let solve:ReturnType<typeof browseForces>|undefined;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const spin=rotation(()=>{
    if(solve)advance();
    paint();
  },()=>!!drag||paused||!!document.querySelector('dialog[open]'));
  function advance(){
    if(!solve)return;
    solve.tick();
    boundNodes(nodes,layoutWidth,layoutHeight);
    if(solve.alpha()<=solve.alphaMin())solve=undefined;
  }
  function settle(){
    while(solve)advance();
  }
  motion.addEventListener('change',()=>{
    if(motion.matches&&running){settle();paint();}
  });
  function anchors(){
    if(!running)return;
    const box=stage.getBoundingClientRect();
    w=box.width;h=box.height;
    top=box.top-leaders.getBoundingClientRect().top;
    const selector=pane.dataset.searching==='true'?'#dashboard-results':'#connected-strip';
    const row=document.querySelector<HTMLElement>(selector)!;
    const visible=row.getBoundingClientRect();
    const existing=new Map(pointers.map(p=>[p.id,p.path]));
    pointers=[];
    for(const tile of row.querySelectorAll<HTMLElement>('[data-tile]')){
      if(!buttons.has(tile.dataset.tile!))continue;
      const r=tile.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;
      if(r.right<=visible.left||r.left>=visible.right||y<visible.top||y>visible.bottom)continue;
      const id=tile.dataset.tile!;
      const path=existing.get(id)??document.createElementNS('http://www.w3.org/2000/svg','path');
      if(!path.parentNode)leaders.append(path);
      existing.delete(id);
      path.classList.toggle('is-lit',id===highlight);
      pointers.push({id,path,x:Math.min(visible.right-4,Math.max(visible.left+4,x))-box.left,y:(selector==='#dashboard-results'?Math.min(visible.bottom,r.bottom):r.top)-box.top});
    }
    for(const path of existing.values())path.remove();
    paint();
  }
  function paint(){
    if(!running||document.hidden||!w||!h)return;
    const width=Math.min(w*.8,h*2.64,930)*zoom,height=Math.min(h*.78,355)*zoom;
    for(const n of nodes){
      const id=n.id;
      const p=projectPlane(n,layoutWidth,layoutHeight,yaw+spin.angle,id===root||nodes.length===1,pitch);
      p.x=w/2+(p.x/layoutWidth-.5)*width;
      p.y=h/2+(p.y/layoutHeight-.5)*height;
      const {x,y}=p;
      scene.point(p,id===root?9.5:6.5);
      const b=buttons.get(id)!;
      // Avoid allocating a separate 3D compositor layer for each transparent hit target.
      b.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';
      b.style.zIndex=String(id===highlight?50:id===root?40:Math.round(p.scale*10));
      if(id===highlight||id===root){
        const margin=Math.min(145,w/8)+5;
        b.classList.toggle('label-above',y>h-50);
        b.style.setProperty('--label-shift',Math.max(margin-x,Math.min(0,w-margin-x))+'px');
      }
    }
    scene.lines();
    for(const pointer of pointers){
      const p=scene.points.get(pointer.id);
      if(!p)continue;
      const y1=p.y+top, y2=pointer.y+top;
      pointer.path.setAttribute('d','M'+p.x+' '+y1+' C'+p.x+' '+(y1+(y2-y1)*.45)+' '+pointer.x+' '+((y1+y2)/2)+' '+pointer.x+' '+y2);
    }
  }
  const resizeObserver=new ResizeObserver(anchors);resizeObserver.observe(stage);resizeObserver.observe(pane);
  function setHighlight(id?:string) {
    if(highlight===id)return;
    buttons.get(highlight??'')?.classList.remove('is-lit');
    highlight=id;
    scene.highlight(highlight??root,root);
    for(const p of pointers)p.path.classList.toggle('is-lit',p.id===highlight);
    buttons.get(id??'')?.classList.add('is-lit');
    for(const card of stage.closest('#note-dashboard')!.querySelectorAll<HTMLElement>('[data-tile]'))card.classList.toggle('is-lit',card.dataset.tile===id);
    paint();
  }
  function update(items:NoteSummary[],pairs:DashboardEdge[],center?:string) {
    const ids=items.map(n=>n.id);
    running=true;root=center;
    if(highlight&&!ids.includes(highlight))highlight=undefined;
    const edges=visibleEdges(ids,pairs);
    scene.update(ids,edges);scene.highlight(highlight??root,root);
    // Solve in a stable space so opening search or resizing doesn't reheat the graph.
    const oldWidth=layoutWidth,oldHeight=layoutHeight;
    layoutWidth=Math.max(220,Math.sqrt(ids.length)*88);
    layoutHeight=Math.max(145,Math.sqrt(ids.length)*57);
    if(oldWidth&&(oldWidth!==layoutWidth||oldHeight!==layoutHeight)){
      for(const n of nodes){n.x*=layoutWidth/oldWidth;n.y*=layoutHeight/oldHeight;}
    }
    nodes=graphNodes(ids,layoutWidth,layoutHeight,nodes);
    const source=nodes.find(n=>n.id===root);
    if(source){source.x=source.fx=layoutWidth/2;source.y=source.fy=layoutHeight/2;}
    solve=nodes.length>1?browseForces(nodes,edges,layoutWidth,layoutHeight):undefined;
    if(nodes.length===1){nodes[0].x=layoutWidth/2;nodes[0].y=layoutHeight/2;}
    boundNodes(nodes,layoutWidth,layoutHeight);
    const saved=edges.filter(e=>e.strength!==null).length;
    stage.dataset.edges=String(saved);
    stage.dataset.references=String(edges.length-saved);
    stage.dataset.nodes=String(items.length);
    const next=new Map<string,HTMLButtonElement>();
    for(const note of items){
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
    if(paused||motion.matches||document.documentElement.dataset.rotation==='off')settle();
    anchors();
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
    reset(){yaw=0;pitch=0;zoom=1;paint();},
    clear(){
      running=false;spin.stop();drag=undefined;highlight=undefined;solve=undefined;
      buttons.clear();layer.replaceChildren();scene.update([],[]);nodes=[];pointers=[];leaders.replaceChildren();
    }
  };
}
