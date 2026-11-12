async page=>{
 const expected=await page.evaluate(()=>window.notedCachedFixture);
 const guard=async()=>{
  const ok=await page.evaluate(async expected=>{
   if(!window.__TAURI_INTERNALS__||!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;
   const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase(),invoke=window.__TAURI_INTERNALS__.invoke;
   const [s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>invoke(c)));
   return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length;
  },expected);if(!ok)throw Error('Exact generated native workspace with disabled model runner and sharing required');
 };
 await guard();const current=await page.locator('#header-connection-handle button').getAttribute('data-connect-source');
 if(!await page.evaluate(id=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null')?.notes?.includes(id),current))throw Error('Generated explorer note required');
 const checks=[],profiles=[],errors=[],record=(label,ok)=>{if(!ok)throw Error(label);checks.push(label);};page.on('pageerror',e=>errors.push(e.message));
 const now=()=>page.evaluate(()=>performance.timeOrigin+performance.now()),paint=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))),round=n=>Math.round(n*100)/100;
 const editor=page.locator('#editor .tiptap');
 const styled=count=>page.waitForFunction(count=>{const p=[...document.querySelectorAll('#editor [data-schema-style]')];return p.length===count&&p.every(el=>JSON.parse(el.dataset.schemaStyle).fontSize===18);},count,{timeout:30000});
 try{
  await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'reduce'});
  if(await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='true')await page.locator('[data-panel-toggle=navigation]').click();
  await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption('light');await page.locator('#writing-width').selectOption('comfortable');await page.keyboard.press('Escape');
  for(const count of [300,1500]){
   await guard();const id=await page.evaluate(async count=>{
    const invoke=window.__TAURI_INTERNALS__.invoke,note=await invoke('create_note',{title:'Synthetic large writing '+count,folderId:null});
    note.content={type:'doc',content:Array.from({length:count},(_,i)=>({type:'paragraph',attrs:{id:'large-writing-'+count+'-'+i},content:[{type:'text',text:'Generated writing paragraph '+i+'. '+('Only synthetic words are used for this long-document check. ').repeat(2)}]}))};
    await invoke('save_note',{note,expectedRevision:note.revision});const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,105),note.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return note.id;
   },count);
   const load=()=>page.evaluate(id=>window.__TAURI_INTERNALS__.invoke('load_note',{id}),id);
   const initialOpen=await now();await page.reload();await page.evaluate(expected=>window.notedCachedFixture=expected,expected);await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id,{timeout:30000});await paint();const initialOpenMs=round(await now()-initialOpen);await guard();
   await page.locator('#view-toggle').click();await page.locator('[data-panel-choice=formatting]').check();await page.keyboard.press('Escape');
   const words=Array.from({length:count},(_,i)=>'Generated writing paragraph '+i+'. '+('Only synthetic words are used for this long-document check. ').repeat(2)).join('');
   const original=await editor.innerHTML(),baselineRevision=(await load()).revision;record(count+' generated paragraphs open in exact order',await editor.textContent()===words&&await editor.locator('p').count()===count);
   await editor.focus();await page.keyboard.press('Control+a');await page.locator('#paragraph-typography-open').click();await page.locator('[data-typography=fontSize]').fill('18');await page.locator('[data-typography=lineHeight]').fill('1.7');await page.locator('[data-typography=spacing]').fill('14');await page.locator('[data-typography=spacing]').dispatchEvent('input');
   record(count+' paragraph preview does not mutate the document',await editor.innerHTML()===original);
   const applyStart=await now();await page.locator('[data-typography-apply]').click();await styled(count);await paint();const applyMs=round(await now()-applyStart),appearance=await editor.innerHTML();
   record(count+' paragraph appearance preserves every word and stable ID',await editor.textContent()===words&&await editor.locator('p').evaluateAll((els,count)=>els.every((el,i)=>el.dataset.id==='large-writing-'+count+'-'+i),count));
   const undoStart=await now();await editor.focus();await page.keyboard.press('Control+z');await paint();const undoMs=round(await now()-undoStart);record(count+' paragraph appearance has one exact Undo step',await editor.innerHTML()===original);
   const redoStart=await now();await page.keyboard.press('Control+Shift+z');await styled(count);await paint();const redoMs=round(await now()-redoStart);record(count+' paragraph appearance has one exact Redo step',await editor.innerHTML()===appearance);
   const saveStart=await now();await page.keyboard.press('Control+s');await page.waitForFunction(async({id,revision})=>{const note=await window.__TAURI_INTERNALS__.invoke('load_note',{id});return note.revision>revision&&document.querySelector('#save-state').textContent.includes('Saved on this device');},{id,revision:baselineRevision},{timeout:30000});const saveMs=round(await now()-saveStart),saved=JSON.stringify((await load()).content);
   const reopenStart=await now();await page.reload();await page.evaluate(expected=>window.notedCachedFixture=expected,expected);await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id,{timeout:30000});await styled(count);await paint();const reopenMs=round(await now()-reopenStart);await guard();
   record(count+' paragraph appearance persists through native save and reload',JSON.stringify((await load()).content)===saved&&await editor.textContent()===words);
   const middle='large-writing-'+count+'-'+Math.floor(count/2);await editor.locator('[data-id="'+middle+'"]').click();await paint();const beforeTyping=await editor.innerHTML();
   const caret=await editor.evaluate(el=>{const editor=el.editor;return{offset:editor.state.doc.textBetween(0,editor.state.selection.from,'','').length,empty:editor.state.selection.empty,parentId:editor.state.selection.$from.parent.attrs.id,scrollTop:document.querySelector('.document-scroll').scrollTop};});
   record(count+' paragraph typing starts in the visible middle passage',caret.empty&&caret.parentId===middle&&caret.scrollTop>0);
   await editor.evaluate(el=>{
    const samples=[],onKey=event=>{if(event.key.length!==1||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;const start=performance.now();requestAnimationFrame(()=>requestAnimationFrame(()=>samples.push(performance.now()-start)));};
    el.addEventListener('keydown',onKey);window.notedLargeKeyTiming={samples,stop:()=>el.removeEventListener('keydown',onKey)};
   });
   const text='abcdefghijklmnopqrstuvwx',typingStart=await now();await page.keyboard.type(text,{delay:10});await page.waitForFunction(()=>window.notedLargeKeyTiming?.samples.length===24,null,{timeout:30000});const typingWallMs=round(await now()-typingStart);
   const samples=await page.evaluate(()=>{const probe=window.notedLargeKeyTiming;probe.stop();delete window.notedLargeKeyTiming;return probe.samples;});
   record(count+' paragraph key burst retains every inserted and original character',await editor.textContent()===words.slice(0,caret.offset)+text+words.slice(caret.offset)&&samples.length===24);
   let typingUndoSteps=0;while(await editor.innerHTML()!==beforeTyping&&typingUndoSteps<24){await page.keyboard.press('Control+z');typingUndoSteps++;await paint();}
   record(count+' paragraph typing Undo restores the exact full projection',await editor.innerHTML()===beforeTyping);
   await page.keyboard.press('Control+s');await page.waitForFunction(async({id,saved})=>{const note=await window.__TAURI_INTERNALS__.invoke('load_note',{id});return JSON.stringify(note.content)===saved&&document.querySelector('#save-state').textContent.includes('Saved on this device');},{id,saved},{timeout:30000});
   record(count+' paragraph trial restores the exact saved document',JSON.stringify((await load()).content)===saved);
   samples.sort((a,b)=>a-b);profiles.push({paragraphs:count,characters:words.length,initialProfileReloadMs:initialOpenMs,applyToTwoFramesMs:applyMs,undoToTwoFramesMs:undoMs,redoToTwoFramesMs:redoMs,saveCompletionMs:saveMs,savedProfileReloadMs:reopenMs,typingBurstCompletionMs:typingWallMs,typingUndoSteps,keyToTwoFramesMs:{count:samples.length,median:round(samples[Math.floor(samples.length/2)]),p95:round(samples[Math.ceil(samples.length*.95)-1]),max:round(samples.at(-1))}});
  }
  record('large native writing has no application errors',errors.length===0);
  return{passed:true,native:true,syntheticOnly:true,noModelCalls:true,hardwareCertified:false,method:'One run per size on this desktop; same-process profile reload; mid-document keydown to two animation-frame callbacks for 24 generated ASCII keys injected 10ms apart. Includes harness/rendering overhead, not physical input latency or whole-app resource acceptance.',checks,profiles};
 }catch(error){return{passed:false,native:true,syntheticOnly:true,checks,profiles,errors,error:String(error)};}
 finally{await page.evaluate(()=>{window.notedLargeKeyTiming?.stop();delete window.notedLargeKeyTiming;}).catch(()=>{});}
}
