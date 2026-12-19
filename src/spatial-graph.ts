import type { DashboardEdge } from './model.ts';

export function visibleEdges(ids:string[], edges:DashboardEdge[]) {
  const visible=new Set(ids);
  return edges.filter(e=>(e.strength!==null||e.forward>0||e.reverse>0) && e.a!==e.b && visible.has(e.a) && visible.has(e.b));
}

export function depthFor(id:string){
  let h=2166136261;
  for(let i=0;i<id.length;i++)h=Math.imul(h^id.charCodeAt(i),16777619);
  return ((h>>>0)/4294967295-.5)*1.45;
}

// Project force coordinates into the viewport. Compensate perspective at the initial angle
// so enabling motion never shifts a point abruptly.
export function projectPlane(p:{id:string;x:number;y:number},w:number,h:number,yaw:number,center=false,pitch=0){
  const x=(p.x/w-.5)*2, y=(p.y/h-.5)*2;
  const z=center?0:depthFor(p.id)*Math.min(1,Math.max(0,1.5-Math.abs(x)));
  const c=Math.cos(yaw),s=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  const side=x*c+z*s, forward=z*c-x*s;
  const vertical=y*cp-forward*sp, depth=forward*cp+y*sp;
  const scale=Math.min(1.35,Math.max(.68,(5-z)/(5-Math.min(2.5,depth))));
  // The light stays above the viewer's left shoulder as the scene turns.
  const light=Math.max(0,Math.min(1,.5+.5*(.88*depth-.26*side-.39*vertical)));
  return {id:p.id,x:w*(.5+side*scale*.5),y:h*(.5+vertical*scale*.5),scale,light};
}

export function rotation(draw:(angle:number)=>void, paused:()=>boolean=()=>false){
  const media=typeof window!=='undefined'?window.matchMedia?.('(prefers-reduced-motion: reduce)'):undefined;
  let frame=0, previous=0, active=false, angle=0;
  function tick(now:number){
    frame=0;
    if(!active||document.hidden||media?.matches||document.documentElement.dataset.rotation==='off')return;
    // Use every display frame. Limit the distance after a stall, never the refresh rate.
    const elapsed=Math.min(60,Math.max(0,now-previous));
    previous=now;
    if(!paused()){
      angle=(angle+elapsed*.00016)%(Math.PI*2);
      draw(angle);
    }
    if(active&&!frame)frame=requestAnimationFrame(tick);
  }
  function refresh(){
    if(frame)cancelAnimationFrame(frame);
    frame=0;
    if(media?.matches){angle=0;if(active&&!document.hidden&&!paused())draw(0);}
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
