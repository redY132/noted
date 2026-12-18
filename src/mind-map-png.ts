import { rasterMime, MAX_IMAGE_BYTES } from './image-assets.ts';
import { validateMap, parseMap, maxSceneBytes, type MapScene } from './mind-map-model.ts';

// Private ancillary PNG data. Uppercase fourth letter prevents unrelated raster editors
// from copying a stale scene when they change the image. Ordinary viewers ignore it.
const chunkName='noTD';
const encoder=new TextEncoder();
function crc32(bytes:Uint8Array){
  let n=0xffffffff;
  for(const b of bytes){
    n^=b;
    for(let bit=0;bit<8;bit++)n=(n>>>1)^((n&1)?0xedb88320:0);
  }
  return (n^0xffffffff)>>>0;
}
function inspect(bytes:Uint8Array){
  if(rasterMime(bytes)!=='image/png')throw Error('Choose a Noted mind map PNG.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  let scene:MapScene|null=null;
  for(let offset=8;offset+12<=bytes.length;){
    const size=view.getUint32(offset);
    const kind=String.fromCharCode(...bytes.subarray(offset+4,offset+8));
    const end=offset+8+size;
    if(end+4>bytes.length)break;
    if(kind===chunkName){
      if(scene||size>maxSceneBytes||view.getUint32(end)!==crc32(bytes.subarray(offset+4,end)))throw Error('Mind map data is damaged.');
      scene=parseMap(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset+8,end)));
    }
    if(kind==='IEND'&&!size&&end+4===bytes.length)return {scene,offset};
    offset=end+4;
  }
  throw Error('The PNG is damaged.');
}
export function readScene(bytes:Uint8Array){return inspect(bytes).scene;}
export function embedScene(png:Uint8Array,scene:MapScene){
  validateMap(scene);
  const {offset,scene:previous}=inspect(png);
  if(previous)throw Error('This image already has a mind map.');
  const data=encoder.encode(JSON.stringify(scene));
  if(data.length>maxSceneBytes||png.length+data.length+12>MAX_IMAGE_BYTES)throw Error('This map is too large to store. Remove some strokes or shapes and retry.');
  const bytes=new Uint8Array(png.length+data.length+12);
  const view=new DataView(bytes.buffer);
  bytes.set(png.subarray(0,offset));
  view.setUint32(offset,data.length);
  bytes.set(encoder.encode(chunkName),offset+4);
  bytes.set(data,offset+8);
  const end=offset+8+data.length;
  view.setUint32(end,crc32(bytes.subarray(offset+4,end)));
  bytes.set(png.subarray(offset),end+4);
  return bytes;
}
