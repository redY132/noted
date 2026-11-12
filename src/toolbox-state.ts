export const toolboxKey='noted-toolbox-v1';
export const defaultPins=['bold','italic','highlight','paragraph-appearance','custom-color','url','new-panel','ai-formatting'];
export interface ToolboxState {version:1;pins:string[];visible:boolean;uses:Record<string,number>}
export function readToolbox(storage:Pick<Storage,'getItem'>|undefined,ids:readonly string[]):ToolboxState {
 const fallback=():ToolboxState=>({version:1,pins:defaultPins.filter(id=>ids.includes(id)),visible:true,uses:{}});
 try{
  const value=JSON.parse(storage?.getItem(toolboxKey)??'null');if(value?.version!==1)return fallback();
  const pins:string[]=Array.isArray(value.pins)?[...new Set<string>((value.pins as unknown[]).filter((id:unknown):id is string=>typeof id==='string'&&ids.includes(id)))].slice(0,24):fallback().pins;
  const uses:Record<string,number>={};for(const id of ids){const n=value.uses?.[id];if(Number.isInteger(n)&&n>0)uses[id]=Math.min(n,1000000);}
  return{version:1,pins,visible:typeof value.visible==='boolean'?value.visible:true,uses};
 }catch{return fallback();}
}
export function matchingTools<T extends {id:string;label:string;detail:string;category:string;keywords?:string}>(tools:T[],query:string,category:string,uses:Record<string,number>):T[]{
 const words=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
 return tools.filter(t=>(category==='Recommended'||category==='All'||category===t.category)&&words.every(w=>`${t.id} ${t.label} ${t.detail} ${t.category} ${t.keywords??''}`.toLocaleLowerCase().includes(w)))
 .sort((a,b)=>category==='Recommended'?(uses[b.id]??0)-(uses[a.id]??0):0);
}
