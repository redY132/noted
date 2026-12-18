import { bounds, isLine, isNode, resolveLine, validateMap, type MapItem, type MapNode, type MapScene, type Point, type Style } from './mind-map-model.ts';
import { embedScene } from './mind-map-png.ts';

export const svgNS='http://www.w3.org/2000/svg';
export function el<T extends keyof SVGElementTagNameMap>(tag:T,attrs:Record<string,string|number>={}){
  const node=document.createElementNS(svgNS,tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  return node;
}
const coords=({x,y}:Point)=>x+' '+y;
const strokes=(style:Style)=>({
  stroke:style.stroke,'stroke-width':style.weight,'stroke-linecap':'round','stroke-linejoin':'round',
  'stroke-dasharray':style.dashed?'7 6':'none',fill:'none',
});

function shape(item:MapNode){
  const {x,y,w,h}=item;
  if(item.kind==='diamond')return el('path',{d:'M'+(x+w/2)+' '+y+'L'+(x+w)+' '+(y+h/2)+'L'+(x+w/2)+' '+(y+h)+'L'+x+' '+(y+h/2)+'Z'});
  if(item.kind==='ellipse')return el('ellipse',{cx:x+w/2,cy:y+h/2,rx:w/2,ry:h/2});
  return el('rect',{x,y,width:w,height:h,rx:item.kind==='rect'?Math.min(12,h/4):2});
}

let measure:CanvasRenderingContext2D|null;
function lines(text:string,size:number,width:number){
  measure??=document.createElement('canvas').getContext('2d');
  if(!measure)return text.split('\n');
  measure.font='500 '+size+'px "Segoe UI", sans-serif';
  const rows:string[]=[];
  for(const line of text.split('\n')){
    let current='';
    for(const word of line.split(/(\s+)/)){
      if(measure.measureText(current+word).width<=width){current+=word;continue;}
      if(current.trim())rows.push(current.trimEnd());
      current='';
      for(const letter of word.trimStart()){
        if(current&&measure.measureText(current+letter).width>width){rows.push(current);current='';}
        current+=letter;
      }
    }
    rows.push(current);
  }
  return rows;
}
export function fitLabel(item:MapNode){
  const ratio=item.kind==='diamond'?.62:item.kind==='ellipse'?.78:1;
  const width=Math.max(14,item.w*ratio-20);
  const rows=lines(item.text,item.size,width);
  const height=Math.max(16,Math.ceil((rows.length*item.size*1.28+14)/ratio));
  if(height>12000)throw Error('Widen the topic or shorten its label.');
  item.h=Math.max(item.h,height);
}
function inkOn(fill:string) {
  if(fill==='none')return '#243045';
  const n=parseInt(fill.slice(1),16);
  return ((n>>16)*.299+(n>>8&255)*.587+(n&255)*.114)<140?'#ffffff':'#222d3d';
}
function drawNode(group:SVGGElement,item:MapNode){
  const {x,y,w,h}=item;
  const border=shape(item);
  const style={...strokes(item),fill:item.fill,stroke:item.kind==='text'?'none':item.stroke};
  for(const [key,value] of Object.entries(style))border.setAttribute(key,String(value));
  border.setAttribute('pointer-events','all');
  group.append(border);
  if(item.rough&&item.kind!=='text'){
    // A second, slightly offset outline remains stable as the camera moves.
    const pass=border.cloneNode(false) as SVGElement;
    pass.setAttribute('transform','rotate(-1.25 '+(x+w/2)+' '+(y+h/2)+') translate(1 1)');
    pass.setAttribute('stroke-width',String(Math.max(.85,item.weight*.65)));
    pass.setAttribute('fill','none');pass.setAttribute('opacity','.68');group.append(pass);
  }
  if(item.kind==='sticky'){
    const size=Math.min(14,w/3,h/3);
    group.append(el('path',{d:'M'+(x+w-size)+' '+(y+h)+'v-'+size+'h'+size+'z',fill:item.stroke,opacity:.2}));
  }
  if(!item.text)return;
  const ratio=item.kind==='diamond'?.62:item.kind==='ellipse'?.78:1;
  const rows=lines(item.text,item.size,Math.max(14,w*ratio-20));
  const font=Math.min(item.size,(h*ratio-4)/(rows.length*1.28));
  const label=el('text',{
    fill:item.kind==='text'||item.fill==='none'?item.stroke:inkOn(item.fill),
    'font-family':'Segoe UI, sans-serif','font-weight':500,'font-size':font,'text-anchor':'middle',
    'pointer-events':'none','style':'white-space:pre',
  });
  for(let i=0;i<rows.length;i++){
    const t=el('tspan',{x:x+w/2,y:y+h/2+(i-(rows.length-1)/2)*font*1.28+font*.34});
    t.textContent=rows[i];label.append(t);
  }
  group.append(label);
}
function strokePath(points:Point[]){
  const first=points[0];
  if(points.length===1)return 'M'+coords(first)+'l.02 .02';
  let d='M'+coords(first);
  for(let i=1;i<points.length-1;i++){
    const a=points[i],b=points[i+1];
    d+='Q'+coords(a)+' '+(a.x+b.x)/2+' '+(a.y+b.y)/2;
  }
  return d+'L'+coords(points.at(-1)!);
}
export function drawItem(scene:MapScene,item:MapItem,interactive=true){
  const g=el('g');
  if(interactive){
    g.dataset.item=item.id;
    g.setAttribute('role','img');
    g.setAttribute('aria-label',isNode(item)?item.text||item.kind:item.kind);
  }
  if(isNode(item))drawNode(g,item);
  else{
    let d:string;
    if(isLine(item)){
      const {start,end}=resolveLine(scene,item);
      const bend=(start.x+end.x)/2;
      d='M'+coords(start)+(item.kind==='branch'?'C'+bend+' '+start.y+' '+bend+' '+end.y+' ':'L')+coords(end);
      if(item.kind==='arrow'){
        const theta=Math.atan2(end.y-start.y,end.x-start.x);
        const size=11+item.weight;
        const tip=(dir:number)=>coords({x:end.x-size*Math.cos(theta+dir*.48),y:end.y-size*Math.sin(theta+dir*.48)});
        g.append(el('path',{...strokes(item),d:'M'+tip(-1)+'L'+coords(end)+'L'+tip(1),'stroke-dasharray':'none'}));
      }
    }else d=strokePath(item.points);
    if(interactive)g.append(el('path',{d,fill:'none',stroke:'transparent','stroke-width':15,'vector-effect':'non-scaling-stroke'}));
    g.append(el('path',{d,...strokes(item)}));
    if(item.rough)g.append(el('path',{d,...strokes(item),'stroke-width':1,transform:'translate(-1 1.4)',opacity:.72}));
  }
  return g;
}
export function drawScene(group:SVGElement,scene:MapScene,interactive=true){
  const fragment=document.createDocumentFragment();
  for(const item of scene.items)if(isLine(item))fragment.append(drawItem(scene,item,interactive));
  for(const item of scene.items)if(!isLine(item))fragment.append(drawItem(scene,item,interactive));
  group.replaceChildren(fragment);
}

export function mapSVG(scene:MapScene){
  validateMap(scene);
  const r=bounds(scene),w=r.w+72,h=r.h+72;
  const ratio=Math.min(3,3200/Math.max(w,h),Math.sqrt(6000000/(w*h)));
  const width=Math.max(1,Math.ceil(w*ratio)),height=Math.max(1,Math.ceil(h*ratio));
  const svg=el('svg',{width,height,viewBox:[r.x-36,r.y-36,w,h].join(' ')});
  svg.append(el('rect',{x:r.x-36,y:r.y-36,width:w,height:h,fill:'#ffffff'}));
  const group=el('g');drawScene(group,scene,false);svg.append(group);
  return {source:new XMLSerializer().serializeToString(svg),width,height};
}
export async function mapPNG(scene:MapScene,editable=true) {
  const {source,width,height}=mapSVG(scene);
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}));
  try{
    const img=new Image();img.src=url;await img.decode();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image rendering is unavailable.');
    ctx.drawImage(img,0,0,width,height);
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Could not render map.')),'image/png'));
    if(!editable)return blob;
    return new Blob([embedScene(new Uint8Array(await blob.arrayBuffer()),scene)],{type:'image/png'});
  } finally {URL.revokeObjectURL(url);}
}
