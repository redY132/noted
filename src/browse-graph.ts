import { forceSimulation, forceCollide, forceManyBody, forceX, forceY, forceLink } from 'd3-force';
import type { DashboardEdge } from './model.ts';
import type { projectPlane } from './spatial-graph.ts';

export interface GraphNode {
  id:string; x:number; y:number; fx?:number|null; fy?:number|null;
}

export function graphNodes(ids:string[], width:number, height:number, previous:GraphNode[]=[]):GraphNode[] {
  const old=new Map(previous.map(n=>[n.id,n]));
  return ids.map((id,i)=>({
    id, x:old.get(id)?.x??width/2+Math.cos(i*2.39996)*Math.sqrt(i)*24,
    y:old.get(id)?.y??height/2+Math.sin(i*2.39996)*Math.sqrt(i)*24,
  }));
}

export function boundNodes(nodes:GraphNode[],width:number,height:number) {
  for(const node of nodes){
    node.x=Math.max(24,Math.min(Math.max(24,width-24),node.x));
    node.y=Math.max(24,Math.min(Math.max(24,height-24),node.y));
  }
}

export function browseForces(nodes:GraphNode[], edges:DashboardEdge[], width:number, height:number) {
  return forceSimulation(nodes).stop().alphaDecay(.07)
    .force('collision',forceCollide(25).iterations(3)).force('charge',forceManyBody().strength(-35))
    .force('x',forceX(width/2).strength(.025)).force('y',forceY(height/2).strength(.025))
    .force('links',forceLink(edges.map(e=>({source:e.a,target:e.b}))).id(n=>(n as GraphNode).id).distance(62).strength(.12));
}

// Both panels use CSS pixel coordinates throughout. SVG rasterizes at the
// current display scale, including fractional zoom and changes of monitor.
const svgNS='http://www.w3.org/2000/svg';
function element<K extends keyof SVGElementTagNameMap>(tag:K, parent:SVGElement) {
  const el=document.createElementNS(svgNS,tag);
  parent.append(el);
  return el;
}

export function browseScene(svg:SVGSVGElement, name:'folder'|'dashboard') {
  svg.classList.add('browse-scene');
  svg.setAttribute('aria-hidden','true');
  const defs=element('defs',svg);
  const gradients=new Map<string,string>();
  for(const tone of ['ink','quiet','current']){
    const gradient=element('radialGradient',defs);
    gradient.id=name+'-light-'+tone;
    gradient.setAttribute('cx','32%');gradient.setAttribute('cy','26%');gradient.setAttribute('r','80%');
    gradient.classList.add(tone);
    for(const offset of ['0%','43%','100%']){
      const stop=element('stop',gradient);stop.setAttribute('offset',offset);
    }
    gradients.set(tone,'url(#'+gradient.id+')');
  }
  const links=element('g',svg);
  const dots=element('g',svg);
  const points=new Map<string,ReturnType<typeof projectPlane>>();
  const mark=new Map<string,SVGCircleElement>();
  // Keep the active note in front when a projected neighbor crosses it.
  let foreground:SVGCircleElement|undefined;
  let paths:{edge:DashboardEdge;path:SVGPathElement}[]=[];
  function update(ids:string[],edges:DashboardEdge[]){
    points.clear();mark.clear();foreground=undefined;links.replaceChildren();dots.replaceChildren();
    paths=edges.map(edge=>{
      const path=element('path',links);
      path.dataset.a=edge.a;path.dataset.b=edge.b;
      if(edge.strength===null)path.setAttribute('stroke-dasharray','5 4');
      path.setAttribute('stroke-width',String(edge.strength===null?1.3:.6+edge.strength*.4));
      return {edge,path};
    });
    for(const id of ids){
      const dot=element('circle',dots);
      dot.dataset.point=id;
      mark.set(id,dot);
    }
  }
  function highlight(id?:string|null,source?:string|null){
    const active=mark.get(id??'')??mark.get(source??'');
    if(active!==foreground){
      foreground=active;
      if(active)dots.append(active);
    }
    const related=new Set<string>();
    for(const {path,edge} of paths){
      const lit=edge.a===id||edge.b===id;
      path.classList.toggle('highlighted',lit);
      if(lit){related.add(edge.a);related.add(edge.b);}
    }
    for(const [key,dot] of mark){
      const tone=key===source?'current':!id||key===id||related.has(key)?'ink':'quiet';
      dot.setAttribute('fill',gradients.get(tone)!);
      dot.classList.toggle('focused',key===id||key===source);
    }
  }
  function point(p:ReturnType<typeof projectPlane>, radius:number){
    points.set(p.id,p);
    const dot=mark.get(p.id)!;
    dot.setAttribute('cx',String(p.x));dot.setAttribute('cy',String(p.y));
    dot.setAttribute('r',String(radius*p.scale));
    dot.setAttribute('opacity',(.47+.53*p.light).toFixed(3));
  }
  function lines(){
    for(const {edge,path} of paths){
      const a=points.get(edge.a),b=points.get(edge.b);
      if(!a||!b)continue;
      path.setAttribute('d','M'+a.x+' '+a.y+' L'+b.x+' '+b.y);
      path.setAttribute('opacity',(.36+.28*(a.light+b.light)).toFixed(3));
    }
  }
  return {update,point,lines,highlight,points};
}
