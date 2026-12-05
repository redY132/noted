export function openSketch(save:(file:File)=>Promise<void>, report:(reason:unknown)=>void) {
  const dialog=document.createElement('dialog');dialog.className='customization-dialog';dialog.setAttribute('aria-label','Sketch');
  dialog.innerHTML='<header><h2>Sketch</h2><button data-customization-close>Cancel</button></header><canvas class="sketch-pad" width="1000" height="550" aria-label="Drawing surface"></canvas><footer><label>Ink <input type="color" value="#21242b"></label><label>Width <input type="range" min="1" max="32" value="4"></label><button data-undo>Undo stroke</button><button data-save>Insert drawing</button></footer>';
  const canvas=dialog.querySelector('canvas')!, ctx=canvas.getContext('2d')!;
  type Stroke={color:string;width:number;points:{x:number;y:number}[]};
  const strokes:Stroke[]=[];let pointer:number|null=null;
  const undo=dialog.querySelector<HTMLButtonElement>('[data-undo]')!,insert=dialog.querySelector<HTMLButtonElement>('[data-save]')!;
  function render(){
    ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
    for(const stroke of strokes){ctx.strokeStyle=ctx.fillStyle=stroke.color;ctx.lineWidth=stroke.width;ctx.lineCap=ctx.lineJoin='round';
      const first=stroke.points[0];ctx.beginPath();ctx.arc(first.x,first.y,stroke.width/2,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.moveTo(first.x,first.y);
      for(const point of stroke.points.slice(1))ctx.lineTo(point.x,point.y);ctx.stroke();}
    undo.disabled=insert.disabled=strokes.length===0;
  }
  function point(e:PointerEvent){const box=canvas.getBoundingClientRect();return{x:(e.clientX-box.left)*canvas.width/box.width,y:(e.clientY-box.top)*canvas.height/box.height};}
  canvas.onpointerdown=e=>{if(pointer!==null||e.button!==0)return;pointer=e.pointerId;canvas.setPointerCapture(pointer);strokes.push({points:[point(e)],color:dialog.querySelector<HTMLInputElement>('[type=color]')!.value,width:Number(dialog.querySelector<HTMLInputElement>('[type=range]')!.value)});render();};
  canvas.onpointermove=e=>{if(e.pointerId!==pointer)return;strokes.at(-1)!.points.push(point(e));render();};
  canvas.onlostpointercapture=()=>{pointer=null;};
  undo.onclick=()=>{strokes.pop();render();};
  insert.onclick=()=>{insert.disabled=true;canvas.toBlob(async blob=>{try{if(!blob)throw Error('Could not encode drawing.');await save(new File([blob],'Sketch.png',{type:'image/png'}));dialog.close();}catch(e){report(e);insert.disabled=false;}},'image/png');};
  dialog.querySelector<HTMLButtonElement>('[data-customization-close]')!.onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);render();dialog.showModal();
}
