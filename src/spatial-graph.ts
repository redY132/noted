import type { DashboardEdge } from './model.ts';

export interface Vector { x:number; y:number; z:number }
export function visibleEdges(ids:string[], edges:DashboardEdge[]) {
  const visible=new Set(ids);
  return edges.filter(e=>(e.strength!==null||e.forward>0||e.reverse>0) && e.a!==e.b && visible.has(e.a) && visible.has(e.b));
}

// The wireframe has its own vertices. It carries no note IDs or relationships.
export function orbitGuides(){
  const paths:Vector[][]=[];
  const steps=48;
  for(let i=0;i<4;i++){
    const longitude=i*Math.PI/4;
    paths.push(Array.from({length:steps+1},(_,j)=>{
      const a=j*Math.PI*2/steps;
      return {x:Math.cos(longitude)*Math.cos(a),y:Math.sin(a),z:Math.sin(longitude)*Math.cos(a)};
    }));
  }
  for(const y of [-.62,0,.62]){
    const r=Math.sqrt(1-y*y);
    paths.push(Array.from({length:steps+1},(_,j)=>{
      const a=j*Math.PI*2/steps;
      return {x:Math.cos(a)*r,y,z:Math.sin(a)*r};
    }));
  }
  return paths;
}

export function projected(p:Vector, yaw:number, pitch=-.23) {
  const c=Math.cos(yaw), s=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
  const x=p.x*c+p.z*s, z=p.z*c-p.x*s;
  const depth=z*cp+p.y*sp, scale=3.7/(3.7-depth);
  return {x:x*scale, y:(p.y*cp-z*sp)*scale, z:depth, scale};
}

// Spread notes across a sphere before relaxing the positions of connected groups.
// The layout is fixed in 3D until membership changes. Only the camera rotates.
export function spatialLayout(ids:string[], edges:DashboardEdge[], root?:string) {
  const points=new Map<string,Vector>();
  const n=ids.length-Number(!!root&&ids.includes(root));
  let i=0;
  for(const id of ids){
    if(id===root||(!root&&n===1)){points.set(id,{x:0,y:0,z:0});continue;}
    const y=1-2*(i+.5)/Math.max(1,n), r=Math.sqrt(1-y*y), theta=i++*2.39996323+.37;
    points.set(id,{x:r*Math.cos(theta),y,z:r*Math.sin(theta)});
  }
  const links=visibleEdges(ids,edges).filter(e=>e.a!==root&&e.b!==root);
  for(let step=0;step<12&&links.length;step++){
    for(const e of links){
      const a=points.get(e.a)!, b=points.get(e.b)!;
      const amount=e.strength===null?.006:.008*e.strength;
      for(const axis of ['x','y','z'] as const){
        const diff=(b[axis]-a[axis])*amount;
        a[axis]+=diff;b[axis]-=diff;
      }
    }
    for(const [id,p] of points){
      if(id===root)continue;
      const radius=Math.max(.001,Math.hypot(p.x,p.y,p.z));
      p.x/=radius;p.y/=radius;p.z/=radius;
    }
  }
  return points;
}

export function depthFor(id:string){
  let h=2166136261;
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);
  return ((h>>>0)/4294967295-.5)*1.45;
}

// The force worker owns x/y. Compensate perspective at the initial angle
// so enabling motion never shifts a point abruptly.
export function projectPlane(p:{id:string;x:number;y:number},w:number,h:number,yaw:number,center=false){
  if(!yaw)return {...p,scale:1};
  const depth=center?0:depthFor(p.id);
  const x=(p.x/w-.5)*2, y=(p.y/h-.5)*2;
  const z=depth*Math.min(1,Math.max(0,1.5-Math.abs(x)));
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const viewZ=z*c-x*s;
  const scale=Math.min(1.35,Math.max(.68,(5-z)/(5-Math.min(2.5,viewZ))));
  return {id:p.id,x:w*(.5+(x*c+z*s)*scale*.5),y:h*(.5+y*scale*.5),scale};
}

export function rotation(draw:(angle:number)=>void, paused:()=>boolean=()=>false){
  const media=typeof window!=='undefined'?window.matchMedia?.('(prefers-reduced-motion: reduce)'):undefined;
  let frame=0, previous=0, active=false, angle=0;
  function tick(now:number){
    frame=0;
    if(!active||document.hidden||media?.matches||document.documentElement.dataset.rotation==='off')return;
    const elapsed=now-previous;
    if(elapsed>=1000/32){
      if(!paused()){
        angle=(angle+Math.min(60,elapsed)*.00016)%(Math.PI*2);
        draw(angle);
      }
      previous=now;
    }
    frame=requestAnimationFrame(tick);
  }
  function refresh(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(media?.matches){angle=0;draw(0);}
    if(active&&!media?.matches&&!document.hidden&&document.documentElement.dataset.rotation!=='off'){previous=performance.now();frame=requestAnimationFrame(tick);}
  }
  return {
    start(){
      if(active)return;
      active=true;
      document.addEventListener('visibilitychange',refresh);
      document.addEventListener('noted-rotation',refresh);
      media?.addEventListener('change',refresh);
      refresh();
    },
    stop(){
      if(frame)cancelAnimationFrame(frame);
      frame=0;active=false;
      document.removeEventListener('visibilitychange',refresh);
      document.removeEventListener('noted-rotation',refresh);
      media?.removeEventListener('change',refresh);
    },
    get angle(){return angle;}
  };
}
