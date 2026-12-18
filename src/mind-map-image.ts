// The editor is lazy-loaded. A small signature check on the final private PNG
// chunk identifies maps without deserializing a scene or trusting a mutable label.
const maps=new Set<string>();
export function markMapImage(url:string,bytes:Uint8Array){
  if(bytes[0]!==137||bytes[1]!==80)return;
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let at=8;at+12<=bytes.length;){
    const end=at+12+view.getUint32(at);
    if(end>bytes.length)return;
    if(end+12===bytes.length&&view.getUint32(at+4)===0x6e6f5444){maps.add(url);return;}
    at=end;
  }
}
export const isMapImage=(url:string)=>maps.has(url);
export const forgetMapImage=(url:string)=>maps.delete(url);
