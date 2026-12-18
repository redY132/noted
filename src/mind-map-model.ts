export type Point={x:number;y:number};
export type Box=Point & {w:number;h:number};
export type Shape='rect'|'ellipse'|'diamond'|'text'|'sticky';
export type Anchor=Point|{node:string};
export type Style={stroke:string;weight:number;dashed:boolean;rough:boolean};
export type MapNode=Box & Style & {id:string;kind:Shape;fill:string;text:string;size:number};
export type MapLine=Style & {id:string;kind:'arrow'|'line'|'branch';from:Anchor;to:Anchor};
export type MapInk=Style & {id:string;kind:'pen';points:Point[]};
export type MapItem=MapNode|MapLine|MapInk;
export type MapScene={version:1;items:MapItem[]};
export const maxSceneBytes=2*1024*1024;
export const isNode=(i:MapItem):i is MapNode=>'w' in i;
export const isLine=(i:MapItem):i is MapLine=>'from' in i;
export const isPoint=(a:Anchor):a is Point=>!('node' in a);
export function mapNode(scene:MapScene,id:string) {
  const item=scene.items.find(n=>n.id===id);
  return item&&isNode(item)?item:undefined;
}
export const mapId=()=>crypto.randomUUID();
export const defaultInk:Style={stroke:'#344358',weight:2,dashed:false,rough:false};
export function makeNode(kind:Shape,x:number,y:number):MapNode {
  return {id:mapId(),kind,x,y,w:kind==='sticky'?150:180,h:kind==='sticky'?140:kind==='diamond'?108:kind==='text'?42:70,
    ...defaultInk,fill:kind==='text'?'none':kind==='sticky'?'#fff1ae':'#f3f8fd',text:'',size:17};
}
export function createMap(text='Central idea'):MapScene {
  return {version:1,items:[{...makeNode('rect',-106,-40),w:212,h:80,text:text.slice(0,160),size:20,fill:'#cdece6',stroke:'#18645d'}]};
}

function checked(ok:unknown):asserts ok {if(!ok)throw Error('Unsupported or damaged mind map. The saved image is unchanged.');}
const finite=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const hex=(v:unknown)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
const named=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(v);
const isRecord=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const atPoint=(p:unknown)=>isRecord(p)&&finite(p.x,-100000,100000)&&finite(p.y,-100000,100000);
const styleKeys=['kind','id','stroke','weight','rough','dashed'];
const nodeKeys=new Set([...styleKeys,'x','y','w','h','fill','text','size']);
const lineKeys=new Set([...styleKeys,'from','to']);
const inkKeys=new Set([...styleKeys,'points']);
export function validateMap(value:unknown):asserts value is MapScene {
  checked(isRecord(value)&&value.version===1&&Array.isArray(value.items)&&value.items.length<=800&&Object.keys(value).length===2);
  const ids=new Set<string>(),nodes=new Set<string>(),bindings:string[]=[];
  let points=0;
  for(const item of value.items){
    checked(isRecord(item)&&named(item.id)&&!ids.has(item.id as string));
    ids.add(item.id as string);
    checked(hex(item.stroke)&&finite(item.weight,1,12)&&typeof item.dashed==='boolean'&&typeof item.rough==='boolean');
    if(item.kind==='pen'){
      checked(Array.isArray(item.points)&&item.points.length>0&&(points+=item.points.length)<=48000);
      checked(item.points.every(p=>atPoint(p)&&Object.keys(p).length===2));
      checked(Object.keys(item).every(k=>inkKeys.has(k)));
    }else if(item.kind==='arrow'||item.kind==='line'||item.kind==='branch'){
      checked(Object.keys(item).every(k=>lineKeys.has(k)));
      for(const a of [item.from,item.to]){
        checked(isRecord(a));
        if('node' in a){checked(named(a.node)&&Object.keys(a).length===1);bindings.push(a.node as string);}
        else checked(atPoint(a)&&Object.keys(a).length===2&&item.kind!=='branch');
      }
      checked(!('node' in (item.from as Anchor))||(item.from as {node:string}).node!==(item.to as {node?:string}).node);
    }else{
      checked(['rect','ellipse','diamond','sticky','text'].includes(item.kind as string));
      checked(Object.keys(item).every(k=>nodeKeys.has(k)));
      checked(atPoint(item)&&finite(item.w,16,12000)&&finite(item.h,16,12000)&&finite(item.size,10,80));
      checked((hex(item.fill)||item.fill==='none')&&typeof item.text==='string'&&item.text.length<=2000);
      nodes.add(item.id as string);
    }
  }
  checked(bindings.every(id=>nodes.has(id)));
}
export function parseMap(source:string):MapScene {
  checked(source.length<=maxSceneBytes);
  const scene:unknown=JSON.parse(source);
  validateMap(scene);
  return scene;
}

export const center=(r:Box):Point=>({x:r.x+r.w/2,y:r.y+r.h/2});
function intersection(n:MapNode,destination:Point){
  const p=center(n), dx=destination.x-p.x,dy=destination.y-p.y;
  const u=2*Math.abs(dx)/n.w,v=2*Math.abs(dy)/n.h;
  const ratio=n.kind==='ellipse'?Math.hypot(u,v):n.kind==='diamond'?u+v:Math.max(u,v);
  return ratio?{x:p.x+dx/ratio,y:p.y+dy/ratio}:p;
}
export function resolveLine(scene:MapScene,line:MapLine){
  const first=isPoint(line.from)?line.from:mapNode(scene,line.from.node)!;
  const second=isPoint(line.to)?line.to:mapNode(scene,line.to.node)!;
  const a='w' in first?center(first as MapNode):first,b='w' in second?center(second as MapNode):second;
  const start='w' in first?intersection(first as MapNode,b):first;
  const end='w' in second?intersection(second as MapNode,a):second;
  return {start,end};
}
export function pointBounds(points:Point[]):Box{
  let x=Infinity,y=Infinity,endX=-Infinity,endY=-Infinity;
  for(const point of points){
    x=Math.min(x,point.x);y=Math.min(y,point.y);endX=Math.max(endX,point.x);endY=Math.max(endY,point.y);
  }
  return points.length?{x,y,w:endX-x,h:endY-y}:{x:-120,y:-60,w:240,h:120};
}
export function itemBounds(scene:MapScene,item:MapItem):Box {
  if(isNode(item))return {x:item.x,y:item.y,w:item.w,h:item.h};
  if(isLine(item)){const {start,end}=resolveLine(scene,item);return pointBounds([start,end]);}
  return pointBounds(item.points);
}
export function bounds(scene:MapScene,ids?:string[]):Box {
  return pointBounds(scene.items.filter(i=>!ids||ids.includes(i.id)).flatMap(item=>{
    const {x,y,w,h}=itemBounds(scene,item);
    return [{x,y},{x:x+w,y:y+h}];
  }));
}
export function topicParent(scene:MapScene,id:string):MapNode|undefined {
  for(const i of scene.items)if(i.kind==='branch'&&!isPoint(i.to)&&i.to.node===id&&!isPoint(i.from))return mapNode(scene,i.from.node);
}
export function addTopic(scene:MapScene,selected:string,sibling:boolean){
  const original=mapNode(scene,selected);
  if(!original)throw Error('Select a topic first.');
  const parent=sibling?topicParent(scene,selected)??original:original;
  const children=scene.items.filter(i=>i.kind==='branch'&&!isPoint(i.from)&&i.from.node===parent.id);
  const palette=[['#dce7fe','#405a97'],['#ffe7cc','#925726'],['#e8e1f8','#664f98'],['#d5eee4','#2d695d'],['#fce1e7','#8e4355']];
  const branch=makeNode('rect',parent.x+parent.w+90, parent.y+parent.h/2-35);
  const inheritance=topicParent(scene,parent.id);
  const [fill,stroke]=inheritance?[parent.fill,parent.stroke]:palette[children.length%palette.length];
  Object.assign(branch,{fill,stroke});
  // Only place the new topic. Existing manual positioning is preserved until Arrange.
  const nodes=scene.items.filter(isNode);
  for(const n of nodes.filter(n=>n.x<branch.x+branch.w+20&&n.x+n.w>branch.x-20).sort((a,b)=>a.y-b.y)){
    if(n.y<branch.y+branch.h+20&&n.y+n.h+20>branch.y)branch.y=n.y+n.h+28;
  }
  scene.items.push({...defaultInk,kind:'branch',id:mapId(),from:{node:parent.id},to:{node:branch.id},stroke},branch);
  return branch;
}
export function arrangeTopics(scene:MapScene){
  const children=new Map<string,MapNode[]>(),nodes=scene.items.filter(isNode);
  for(const line of scene.items){
    if(line.kind!=='branch'||isPoint(line.from)||isPoint(line.to))continue;
    const list=children.get(line.from.node)??[];
    const child=mapNode(scene,line.to.node);
    if(child)list.push(child);
    children.set(line.from.node,list);
  }
  const seen=new Set<string>(),heights=new Map<string,number>();
  function measure(n:MapNode):number{
    seen.add(n.id);const next:MapNode[]=[];let height=0;
    for(const child of children.get(n.id)??[]){
      if(seen.has(child.id))continue;
      next.push(child);height+=measure(child)+30;
    }
    children.set(n.id,next);height=Math.max(n.h,height-30);heights.set(n.id,height);return height;
  }
  function place(n:MapNode,x:number,y:number){
    n.x=x;n.y=y+(heights.get(n.id)!-n.h)/2;
    for(const child of children.get(n.id)??[]){place(child,x+n.w+88,y);y+=heights.get(child.id)!+30;}
  }
  // A visited set also bounds layout for a malformed cycle in an imported file.
  const ordered=nodes.filter(n=>children.has(n.id));
  const roots=ordered.filter(n=>!topicParent(scene,n.id));
  let bottom=-Infinity;
  for(const root of [...roots,...ordered]){
    if(seen.has(root.id))continue;
    const height=measure(root),top=Math.max(bottom,root.y+(root.h-height)/2);
    place(root,root.x,top);bottom=top+height+60;
  }
}
export function moveItems(scene:MapScene,ids:string[],dx:number,dy:number) {
  const shift=(p:Point)=>{p.x+=dx;p.y+=dy;};
  for(const item of scene.items)if(ids.includes(item.id)){
    if(isNode(item))shift(item);
    else if(isLine(item)){if(isPoint(item.from))shift(item.from);if(isPoint(item.to))shift(item.to);}
    else item.points.forEach(shift);
  }
}
export function removeItems(scene:MapScene,ids:string[]){
  const removed=(a:Anchor)=>!isPoint(a)&&ids.includes(a.node);
  scene.items=scene.items.filter(i=>!ids.includes(i.id)&&!(isLine(i)&&(removed(i.from)||removed(i.to))));
}
// Clipboard data must remain valid when the source is cut or an unselected
// anchor is subsequently deleted. Keep bindings only within the copied group.
export function copySelection(scene:MapScene,ids:string[]):MapScene {
  const keep=new Set(ids),items:MapItem[]=[];
  for(const item of scene.items){
    if(!isLine(item)){
      if(keep.has(item.id))items.push(structuredClone(item));
      continue;
    }
    const bind=(a:Anchor)=>!isPoint(a)&&keep.has(a.node);
    if(!keep.has(item.id)&&!(bind(item.from)&&bind(item.to)))continue;
    const {start,end}=resolveLine(scene,item);
    const from=bind(item.from)?structuredClone(item.from):{...start};
    const to=bind(item.to)?structuredClone(item.to):{...end};
    const kind=item.kind==='branch'&&(isPoint(from)||isPoint(to))?'line':item.kind;
    items.push({...item,kind,from,to});
  }
  return {version:1,items};
}
export function duplicateItems(scene:MapScene,ids:string[]){
  const copies=new Map<string,string>();
  for(const id of ids)copies.set(id,mapId());
  const added:MapItem[]=[];
  for(const item of scene.items){
    if(isLine(item)){
      const ends=[item.from,item.to];
      if(!ids.includes(item.id)&&!ends.every(a=>!isPoint(a)&&copies.has(a.node)))continue;
      const clone=structuredClone(item);clone.id=mapId();
      for(const a of [clone.from,clone.to])if(!isPoint(a))a.node=copies.get(a.node)??a.node;
      added.push(clone);
    }else if(copies.has(item.id))added.push({...structuredClone(item),id:copies.get(item.id)!});
  }
  scene.items.push(...added);
  const fresh=added.map(i=>i.id);moveItems(scene,fresh,24,24);return fresh;
}

// History holds only completed gestures. The working scene stays mutable while dragging.
export function mapHistory(initial:MapScene){
  const history=[JSON.stringify(initial)];
  let at=0,bytes=history[0].length;
  function step(delta:number){
    if(!history[at+delta])return null;
    at+=delta;
    return JSON.parse(history[at]) as MapScene;
  }
  return {
    commit(next:MapScene){
      validateMap(next);
      const source=JSON.stringify(next);
      checked(new TextEncoder().encode(source).length<=maxSceneBytes);
      if(history[at]===source)return false;
      history.splice(at+1);
      history.push(source);++at;
      bytes=history.reduce((sum,s)=>sum+s.length,0);
      while(history.length>80||bytes>8*1024*1024){bytes-=history.shift()!.length;--at;}
      return true;
    },
    current:()=>JSON.parse(history[at]) as MapScene,
    undo:()=>step(-1),redo:()=>step(1),
    canUndo:()=>at>0,canRedo:()=>at<history.length-1,
  };
}
