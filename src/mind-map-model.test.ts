import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMap, addTopic, arrangeTopics, makeNode, moveItems, copySelection, duplicateItems, removeItems, resolveLine, bounds, mapHistory, parseMap, validateMap, type MapScene, type MapLine } from './mind-map-model.ts';
import { embedScene, readScene } from './mind-map-png.ts';
import { isMapImage, markMapImage, forgetMapImage } from './mind-map-image.ts';
import { rasterDimensions, rasterMime } from './image-assets.ts';

const png=new Uint8Array(readFileSync(new URL('../src-tauri/icons/icon.png',import.meta.url)));
test('a map remains a normal PNG with a round-trippable versioned scene',()=>{
  const scene=createMap('Ideas — 山');
  const first=addTopic(scene,scene.items[0].id,false);first.text='Paint & paper';
  const bytes=embedScene(png,scene);
  assert.equal(rasterMime(bytes),'image/png');
  assert.deepEqual(rasterDimensions(bytes),rasterDimensions(png));
  assert.deepEqual(readScene(bytes),scene);
  assert.equal(readScene(png),null);
  markMapImage('blob:normal',png);markMapImage('blob:map',bytes);
  assert.equal(isMapImage('blob:normal'),false);assert.ok(isMapImage('blob:map'));
  forgetMapImage('blob:map');assert.equal(isMapImage('blob:map'),false);
  const bad=bytes.slice();bad[bad.length-20]^=1;
  assert.throws(()=>readScene(bad),/damaged/);
  assert.throws(()=>readScene(bytes.subarray(0,bytes.length-8)));
  assert.throws(()=>embedScene(bytes,scene));
});
test('scene validation rejects dangling links, oversized or unsafe values and unknown versions',()=>{
  const scene=createMap('Plan');
  addTopic(scene,scene.items[0].id,false);
  const invalid=(patch:unknown)=>assert.throws(()=>parseMap(JSON.stringify(patch)));
  const node=scene.items[0];
  invalid({...scene,version:2});invalid({...scene,items:[...scene.items,node]});
  invalid({...scene,items:scene.items.slice(1)});
  for(const patch of [{x:1e16},{fill:'url(http://example.invalid)'},{kind:'script'},{size:-4},{text:'a'.repeat(3000)},{stroke:'red'},{w:0}]){
    invalid({...scene,items:[{...node,...patch}]});
  }
  assert.throws(()=>validateMap({...scene,items:[{...node,x:NaN}]}));
  assert.throws(()=>parseMap('{'));
});
test('Tab and Enter create connected children and siblings, layout separates branches',()=>{
  const scene=createMap('Plan'),root=scene.items[0];
  const a=addTopic(scene,root.id,false),b=addTopic(scene,a.id,true),c=addTopic(scene,a.id,false);
  assert.notEqual(a.y,b.y);assert.ok(c.x>a.x);
  const links=scene.items.filter(i=>i.kind==='branch') as MapLine[];
  assert.deepEqual(links.map(l=>'node' in l.from&&l.from.node),[root.id,root.id,a.id]);
  a.x=b.x=c.x=0;a.y=b.y=c.y=0;
  arrangeTopics(scene);
  assert.equal(a.x,b.x);assert.ok(c.x>a.x);assert.ok(Math.abs(a.y-b.y)>=a.h);
  assert.ok(bounds(scene).w>400);
  const line=links[2],before=resolveLine(scene,line);
  moveItems(scene,[c.id],100,0);
  assert.ok(resolveLine(scene,line).end.x>before.end.x);
  assert.doesNotThrow(()=>validateMap(scene));
});
test('copying selected topics preserves only their internal links and deleting removes incident lines',()=>{
  const scene=createMap('Ideas'),root=scene.items[0].id;
  const a=addTopic(scene,root,false),b=addTopic(scene,a.id,false);
  const copy=duplicateItems(scene,[a.id,b.id]);
  assert.equal(scene.items.filter(i=>i.kind==='branch').length,3);
  assert.ok(copy.length>=2&&!copy.includes(a.id));
  removeItems(scene,[a.id]);
  assert.equal(scene.items.filter(i=>i.kind==='branch').length,1);
  assert.doesNotThrow(()=>validateMap(scene));
});
test('copying a connector alone keeps its endpoints after the original shapes disappear',()=>{
  const scene=createMap('Drawing');
  const root=scene.items[0],child=addTopic(scene,root.id,false);
  const branch=scene.items.find(i=>i.kind==='branch') as MapLine;
  const {start,end}=resolveLine(scene,branch);
  const copy=copySelection(scene,[branch.id]);
  removeItems(scene,[child.id,root.id]);
  validateMap(copy);
  assert.deepEqual(copy.items,[{...branch,kind:'line',from:start,to:end}]);
  assert.deepEqual(scene.items,[]);
});
test('copy includes internal edges and detaches only the unselected endpoints',()=>{
  const scene=createMap('Study'),root=scene.items[0];
  const child=addTopic(scene,root.id,false),leaf=addTopic(scene,child.id,false);
  const edge=scene.items.find(i=>i.kind==='branch') as MapLine;
  const copy=copySelection(scene,[edge.id,child.id,leaf.id]);
  validateMap(copy);
  assert.equal(copy.items.length,4);
  assert.equal(copy.items.filter(i=>i.kind==='branch').length,1);
  const detached=copy.items.find(i=>i.id===edge.id) as MapLine;
  assert.ok('x' in detached.from);
  assert.deepEqual(detached.to,{node:child.id});
  moveItems(copy,[child.id],50,0);
  assert.notEqual(copy.items.find(i=>i.id===child.id),child);
});
test('history groups edits, can redo and drops obsolete redo on a new edit',()=>{
  const start=createMap('Main'),history=mapHistory(start);
  const next=structuredClone(start);next.items.push(makeNode('ellipse',90,90));
  history.commit(next);
  assert.equal(history.undo()?.items.length,1);assert.equal(history.redo()?.items.length,2);
  history.undo();
  const more=structuredClone(start);more.items.push(makeNode('text',33,54));history.commit(more);
  assert.equal(history.redo(),null);
  assert.equal(history.undo()?.items.length,1);
  assert.equal(history.undo(),null);
});
