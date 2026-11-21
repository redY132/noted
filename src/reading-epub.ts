import {unzipSync,strFromU8} from 'fflate';
import {MAX_READING_BYTES,validateReadingBytes,type ReadingPage} from './reading-model.ts';
function path(value:string){if(value.length>400||value.startsWith('/')||value.includes('\\')||value.includes('%')||value.split('/').some(p=>!p||['.','..','__proto__','prototype','constructor'].includes(p)||/[:\x00-\x1f]/.test(p)))throw Error('Unsafe EPUB archive path.');return value;}
function xml(text:string){if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('EPUB declarations are not supported.');const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw Error('Invalid EPUB XML.');return doc;}
export function readEpub(bytes:Uint8Array):ReadingPage[]{
 validateReadingBytes(bytes,'epub');let total=0,compressed=0,count=0;const names=new Set<string>();
 const files=unzipSync(bytes,{filter:entry=>{if(++count>512)throw Error('EPUB has too many archive entries.');const name=entry.name.endsWith('/')?entry.name.slice(0,-1):entry.name;path(name);if(names.has(name))throw Error('Duplicate EPUB archive path.');names.add(name);if(entry.name.endsWith('/'))return false;if(/\.(js|mjs)$/i.test(name))throw Error('Scripted EPUB archives are not supported.');total+=entry.originalSize;compressed+=entry.size;if(entry.size>2*1024*1024||entry.originalSize>2*1024*1024||total>MAX_READING_BYTES||compressed>MAX_READING_BYTES||entry.compression===0&&entry.size!==entry.originalSize)throw Error('EPUB expands beyond the supported limit.');return true;}});
 if(Object.values(files).reduce((sum,file)=>sum+file.length,0)>MAX_READING_BYTES)throw Error('EPUB expands beyond the supported limit.');
 if(strFromU8(files.mimetype??new Uint8Array())!=='application/epub+zip')throw Error('EPUB mimetype is missing.');
 if(files['META-INF/encryption.xml'])throw Error('Encrypted or DRM EPUB is not supported.');
 const get=(name:string)=>{const value=files[path(name)];if(!value||value.length>2*1024*1024)throw Error('EPUB resource is missing or too large.');return strFromU8(value);};
 const container=xml(get('META-INF/container.xml')),root=container.querySelector('rootfile')?.getAttribute('full-path');if(!root)throw Error('EPUB package is missing.');path(root);
 const pkg=xml(get(root)),base=root.includes('/')?root.slice(0,root.lastIndexOf('/')+1):'',items=new Map([...pkg.querySelectorAll('manifest > item')].map(el=>[el.getAttribute('id'),el]));
 const pages:ReadingPage[]=[];for(const ref of pkg.querySelectorAll('spine > itemref')){
  const item=items.get(ref.getAttribute('idref'));if(!item||item.getAttribute('media-type')!=='application/xhtml+xml')throw Error('Only EPUB XHTML chapters are supported.');
  const href=item.getAttribute('href')??'';path(href);const chapter=xml(get(base+href));
  if([...chapter.querySelectorAll('*')].some(el=>['script','iframe','object','embed'].includes(el.localName.toLowerCase())||[...el.attributes].some(a=>/^on/i.test(a.localName))))throw Error('Scripted EPUB chapters are not supported.');
  // Only text enters the app DOM. No imported markup, CSS, URLs, fonts or images.
  for(const el of chapter.querySelectorAll('*'))if(['style','link','svg','img','audio','video','form','nav'].includes(el.localName.toLowerCase()))el.remove();
  const blockNames=new Set(['p','div','section','article','h1','h2','h3','h4','h5','h6','li','blockquote','pre','table','tr','td','th','figcaption']);
  const read=(node:Node):string=>{if(node.nodeType===3||node.nodeType===4)return node.textContent??'';if(node.nodeType!==1)return '';const name=(node as Element).localName.toLowerCase();if(name==='br')return '\n';const content=[...node.childNodes].map(read).join('');return blockNames.has(name)?`\n\n${content}\n\n`:content;};
  const body=chapter.querySelector('body');if(!body)throw Error('EPUB chapter body is missing.');
  const text=read(body).split('\n').map(line=>line.replace(/[^\S\n]+/g,' ').trim()).join('\n').replace(/\n{3,}/g,'\n\n').trim();
  if(text.length>2000000||pages.length>=1000)throw Error('EPUB text exceeds the supported limit.');pages.push({label:chapter.querySelector('title')?.textContent?.slice(0,200)||`Chapter ${pages.length+1}`,text});
 }
 if(!pages.length)throw Error('EPUB has no supported reading chapters.');return pages;
}
