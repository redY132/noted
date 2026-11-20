export interface LabelRect {x:number;y:number;width:number;height:number}
export interface LabelCandidate {id:string;x:number;y:number;radius:number;width:number;height:number;priority:boolean;rank?:number}
export interface GraphLabel extends LabelRect {id:string;visible:boolean;priority:boolean}
const segmenter=new Intl.Segmenter(undefined,{granularity:'grapheme'});
const graphemes=(text:string)=>Array.from(segmenter.segment(text),part=>part.segment);

export function graphLabelLines(title:string,measure:(text:string)=>number,width=180):string[]{
  const text=title.trim().replace(/\s+/g,' ')||'Untitled';
  let chars=graphemes(text);
  if(chars.length>256)chars=[...chars.slice(0,128),'…',...chars.slice(-127)];
  const value=chars.join('');if(measure(value)<=width)return[value];
  const prefixLength=(parts:string[])=>{let low=0,high=parts.length;while(low<high){const mid=Math.ceil((low+high)/2);if(measure(parts.slice(0,mid).join(''))<=width)low=mid;else high=mid-1;}return low;};
  const length=prefixLength(chars),space=chars.lastIndexOf(' ',length),cut=space>length/2?space:Math.max(1,length);
  const first=chars.slice(0,cut).join('').trimEnd(),rest=graphemes(chars.slice(cut).join('').trimStart());
  if(measure(rest.join(''))<=width)return[first,rest.join('')];
  const middle=(count:number)=>rest.slice(0,Math.ceil(count/2)).join('')+'…'+(Math.floor(count/2)?rest.slice(-Math.floor(count/2)).join(''):'');
  let low=0,high=rest.length;while(low<high){const mid=Math.ceil((low+high)/2);if(measure(middle(mid))<=width)low=mid;else high=mid-1;}
  return[first,middle(low)];
}

export function labelOverlap(a:LabelRect,b:LabelRect){return Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y));}
const padded=(r:LabelRect):LabelRect=>({x:r.x-3,y:r.y-3,width:r.width+6,height:r.height+6});

export function arrangeGraphLabels(candidates:LabelCandidate[],viewport:LabelRect,obstacles:LabelRect[]=[]):GraphLabel[]{
  const nodes=candidates.map(n=>({id:n.id,x:n.x-n.radius,y:n.y-n.radius,width:n.radius*2,height:n.radius*2}));
  const anchors=(n:LabelCandidate)=>{
    const inside=n.x>=viewport.x&&n.x<=viewport.x+viewport.width&&n.y>=viewport.y&&n.y<=viewport.y+viewport.height;
    const rect=(x:number,y:number):LabelRect=>({x:inside?Math.max(viewport.x+6,Math.min(viewport.x+viewport.width-n.width-6,x)):x,y:inside?Math.max(viewport.y+6,Math.min(viewport.y+viewport.height-n.height-6,y)):y,width:n.width,height:n.height});
    return{inside,choices:[rect(n.x-n.width/2,n.y+n.radius+6),rect(n.x-n.width/2,n.y-n.radius-6-n.height),rect(n.x+n.radius+6,n.y-n.height/2),rect(n.x-n.radius-6-n.width,n.y-n.height/2),rect(n.x-n.width/2,n.y+n.radius+14+n.height),rect(n.x-n.width/2,n.y-n.radius-14-n.height*2)]};
  };
  const accepted:LabelRect[]=[],results=new Map<string,GraphLabel>();
  for(const n of [...candidates.filter(p=>p.priority).sort((a,b)=>(a.rank??0)-(b.rank??0)),...candidates.filter(p=>!p.priority)]){
    const {inside,choices}=anchors(n);
    const otherNodes=nodes.filter(node=>node.id!==n.id);
    const cost=(r:LabelRect)=>({ui:obstacles.reduce((s,b)=>s+labelOverlap(padded(r),b),0),nodes:otherNodes.reduce((s,b)=>s+labelOverlap(padded(r),b),0),labels:accepted.reduce((s,b)=>s+labelOverlap(padded(r),padded(b)),0)});
    const scored=choices.map((r,index)=>({r,index,...cost(r)}));
    const order=(a:typeof scored[number],b:typeof scored[number])=>(n.priority?a.labels-b.labels:0)||a.ui-b.ui||a.nodes-b.nodes||a.index-b.index;
    let best=[...scored].sort(order)[0];
    if(n.priority&&inside&&best.labels>0){
      const fallback:LabelRect[]=[];
      for(let y=viewport.y+6;y+n.height<=viewport.y+viewport.height-6;y+=n.height+8){
        for(const x of [viewport.x+6,Math.max(viewport.x+6,Math.min(viewport.x+viewport.width-n.width-6,n.x-n.width/2)),viewport.x+viewport.width-n.width-6])fallback.push({x,y,width:n.width,height:n.height});
      }
      fallback.sort((a,b)=>Math.hypot(a.x+n.width/2-n.x,a.y+n.height/2-n.y)-Math.hypot(b.x+n.width/2-n.x,b.y+n.height/2-n.y));
      best=[...scored,...fallback.map((r,index)=>({r,index:index+choices.length,...cost(r)}))].sort(order)[0];
    }
    const visible=n.priority||inside&&best.ui===0&&best.nodes===0&&best.labels===0;
    if(visible)accepted.push(best.r);
    results.set(n.id,{...best.r,id:n.id,priority:n.priority,visible});
  }
  return candidates.map(c=>results.get(c.id)!);
}
