import test from 'node:test';
import assert from 'node:assert/strict';
import {createNoteLocator,type NoteLocation} from './note-location.ts';
const deferred=()=>{let resolve!:()=>void;const promise=new Promise<void>(r=>{resolve=r;});return{promise,resolve};};
function setup(){
 let note:NoteLocation|null={id:'generated-note',folderId:'generated-child'},version=0,blocked=false;
 let saves=0,save=async()=>{};const revealed:NoteLocation[]=[],errors:unknown[]=[],states:boolean[]=[];
 const locator=createNoteLocator({current:()=>note,blocked:()=>blocked,version:()=>version,save:()=>{saves++;return save();},reveal:async n=>{revealed.push(n);},changed:()=>states.push(locator.pending),error:e=>{errors.push(e);}});
 return{locator,revealed,errors,states,setNote:(n:NoteLocation|null)=>{note=n;},mutateFolder:(folder:string)=>{note!.folderId=folder;},cancel:()=>{version++;},block:()=>{blocked=true;},setSave:(fn:()=>Promise<void>)=>{save=fn;},get saves(){return saves;}};
}
test('locate saves once before revealing and ignores duplicate requests',async()=>{
 const h=setup(),gate=deferred();h.setSave(()=>gate.promise);const run=h.locator.run();assert.equal(h.locator.pending,true);await h.locator.run();assert.equal(h.saves,1);assert.deepEqual(h.revealed,[]);gate.resolve();await run;assert.deepEqual(h.revealed,[{id:'generated-note',folderId:'generated-child'}]);assert.deepEqual(h.states,[true,false]);assert.equal(h.locator.pending,false);
});
test('failed save refuses reveal, reports the original reason and permits retry',async()=>{
 const h=setup(),error=new Error('generated revision conflict');h.setSave(async()=>{throw error;});await h.locator.run();assert.deepEqual(h.revealed,[]);assert.deepEqual(h.errors,[error]);assert.equal(h.locator.pending,false);h.setSave(async()=>{});await h.locator.run();assert.equal(h.revealed.length,1);
});
test('switching notes during save cancels the old location request',async()=>{
 const h=setup(),gate=deferred();h.setSave(()=>gate.promise);const run=h.locator.run();h.setNote({id:'generated-other',folderId:'generated-child'});gate.resolve();await run;assert.deepEqual(h.revealed,[]);assert.deepEqual(h.errors,[]);
});
test('changing the folder on a mutable note cannot redirect a pending reveal',async()=>{
 const h=setup(),gate=deferred();h.setSave(()=>gate.promise);const run=h.locator.run();h.mutateFolder('generated-destination');gate.resolve();await run;assert.deepEqual(h.revealed,[]);
});
test('later folder, search, close and writing intentions cancel pending saves',async()=>{
 for(const intent of ['folder','search','close','edit']){const h=setup(),gate=deferred();h.setSave(()=>gate.promise);const run=h.locator.run();h.cancel();gate.resolve();await run;assert.deepEqual(h.revealed,[],intent);assert.equal(h.locator.pending,false,intent);}
});
test('an in-progress note navigation prevents late reveal',async()=>{
 const h=setup(),gate=deferred();h.setSave(()=>gate.promise);const run=h.locator.run();h.block();gate.resolve();await run;assert.deepEqual(h.revealed,[]);
});
test('a delayed collection read can check ownership before moving keyboard focus',async()=>{
 const gate=deferred();let version=0,focus=0,entered=false;
 const locator=createNoteLocator({current:()=>({id:'generated-note',folderId:null}),blocked:()=>false,version:()=>version,save:async()=>{},reveal:async(_note,owns)=>{entered=true;assert.equal(owns(),true);await gate.promise;if(owns())focus++;},changed:()=>{},error:e=>{throw e;}});
 const run=locator.run();await Promise.resolve();assert.equal(entered,true);version++;gate.resolve();await run;assert.equal(focus,0);assert.equal(locator.pending,false);
});
test('empty and blocked editors do not start a save or location change',async()=>{
 for(const mode of ['empty','blocked']){const h=setup();if(mode==='empty')h.setNote(null);else h.block();await h.locator.run();assert.equal(h.saves,0);assert.deepEqual(h.states,[]);assert.deepEqual(h.revealed,[]);}
});
