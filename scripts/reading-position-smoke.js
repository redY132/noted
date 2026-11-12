async page=>{
 const native=await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__));
 const expected=native?await page.evaluate(()=>window.notedCachedFixture):null;
 if(native){
  const ok=await page.evaluate(async expected=>{
   if(!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;
   const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();
   const [s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>window.__TAURI_INTERNALS__.invoke(c)));
   return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length;
  },expected);if(!ok)throw Error('Disabled exact generated native fixture required');
 }else if(new URL(page.url()).origin!=='http://127.0.0.1:1436')throw Error('Synthetic preview required');
 const fixture=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null'));
 const current=await page.locator('#header-connection-handle button').getAttribute('data-connect-source');
 if(!fixture?.notes?.includes(current))throw Error('Generated explorer note required');
 const notes=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const create=title=>invoke?invoke('create_note',{title,folderId:null}):api.createNote(title,null);
  const save=note=>invoke?invoke('save_note',{note,expectedRevision:note.revision}):api.save(note,note.revision);
  const long=await create('Synthetic reading-position long note');
  long.content={type:'doc',content:Array.from({length:140},(_,i)=>({type:'paragraph',attrs:{id:'reading-position-'+i},content:[{type:'text',text:'Generated reading paragraph '+i+'. '+('These synthetic words wrap in the writing column. ').repeat(7)}]}))};await save(long);
  const short=await create('Synthetic reading-position short note');await save(short);
  const fixture=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));fixture.notes=[...fixture.notes.slice(0,105),long.id,short.id];localStorage.setItem('noted-sidebar-fixture',JSON.stringify(fixture));return{long:long.id,short:short.id};
 });
 await page.reload();if(native)await page.evaluate(expected=>window.notedCachedFixture=expected,expected);
 await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,notes.short);
 const checks=[],profiles=[],errors=[],record=(label,ok)=>{if(!ok)throw Error(label);checks.push(label);};let lastMeasurement=null;page.on('pageerror',e=>errors.push(e.message));
 const load=id=>page.evaluate(async id=>window.__TAURI_INTERNALS__?window.__TAURI_INTERNALS__.invoke('load_note',{id}):(await import('/src/api.ts')).api.load(id),id);
 const scroll=page.locator('.document-scroll'),editor=page.locator('#editor .tiptap');
 const width=async value=>{await page.locator('#appearance-toggle').click();await page.locator('#writing-width').selectOption(value);await page.keyboard.press('Escape');await page.waitForTimeout(180);};
 const open=async id=>{
  await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill(id===notes.long?'Synthetic reading-position long note':'Synthetic reading-position short note');
  await page.locator('[data-quick-note="'+id+'"]').click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);await page.waitForTimeout(100);
 };
 const place=()=>scroll.evaluate(el=>{const block=document.querySelector('#editor [data-id="reading-position-80"]');el.scrollTop+=block.getBoundingClientRect().top-el.getBoundingClientRect().top+12;});
 const measure=()=>scroll.evaluate(el=>document.querySelector('#editor [data-id="reading-position-80"]').getBoundingClientRect().top-el.getBoundingClientRect().top);
 await page.evaluate(()=>{window.notedReadingViewportCount=0;window.notedReadingViewportListener=()=>window.notedReadingViewportCount++;window.addEventListener('resize',window.notedReadingViewportListener);});
 const resizeViewport=async size=>{
  const prior=await page.evaluate(()=>({width:innerWidth,height:innerHeight,count:window.notedReadingViewportCount}));await page.setViewportSize(size);
  if(prior.width!==size.width||prior.height!==size.height)await page.waitForFunction(({size,count})=>innerWidth===size.width&&innerHeight===size.height&&window.notedReadingViewportCount>count,{size,count:prior.count});
  await page.evaluate(()=>new Promise((resolve,reject)=>{
   const start=performance.now();let previous='',stable=0;
   const tick=()=>{const scroll=document.querySelector('.document-scroll'),root=document.querySelector('#editor .tiptap'),view=scroll.getBoundingClientRect(),content=root.getBoundingClientRect(),key=[view.top,view.width,view.height,content.width,content.height,scroll.scrollTop,scroll.scrollLeft].join(':');stable=key===previous?stable+1:0;previous=key;if(stable>=3)resolve();else if(performance.now()-start>1500)reject(Error('Reading viewport did not settle'));else requestAnimationFrame(tick);};requestAnimationFrame(tick);
  }));
 };
 try{
  await resizeViewport({width:1280,height:900});await open(notes.long);await editor.focus();await page.keyboard.press('Control+Home');
  const initial=await editor.innerHTML(),revision=(await load(notes.long)).revision;
  // Establish the normal editor's saved V2 projection before comparing raw JSON.
  await page.keyboard.type('Synthetic canonicalization ');await page.keyboard.press('Control+z');record('fixture normalization preserves every generated paragraph',await editor.innerHTML()===initial);
  await page.keyboard.press('Control+s');await page.waitForFunction(async({id,revision})=>{const note=window.__TAURI_INTERNALS__?await window.__TAURI_INTERNALS__.invoke('load_note',{id}):await(await import('/src/api.ts')).api.load(id);return note.revision>revision&&document.querySelector('#save-state').textContent.includes('Saved on this device');},{id:notes.long,revision});
  const saved=JSON.stringify((await load(notes.long)).content);
  for(const [mode,motion,w,h]of [['light','no-preference',1280,900],['dark','no-preference',800,600],['light','reduce',390,840],['dark','reduce',800,360]]){
   await resizeViewport({width:w,height:h});await page.emulateMedia({reducedMotion:motion});
   if(await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='true')await page.locator('[data-panel-toggle=navigation]').click();
   await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(mode);await page.keyboard.press('Escape');
   await open(notes.long);await width('comfortable');await place();const before=await measure();
   await editor.evaluate(el=>{const text=el.querySelector('[data-id="reading-position-80"]').firstChild,range=document.createRange();range.setStart(text,4);range.setEnd(text,12);const selection=getSelection();selection.removeAllRanges();selection.addRange(range);document.dispatchEvent(new Event('selectionchange'));});
   await page.waitForTimeout(70);const selection=await page.evaluate(()=>getSelection().toString());
   await width('narrow');const after=await measure();record(mode+' '+w+' writing width retains the reading passage',Math.abs(after-before)<2);
   record(mode+' '+w+' width leaves text selection intact',selection.length>0&&await page.evaluate(()=>getSelection().toString())===selection);
   await width('full');await place();await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));const viewportBefore=await measure();
   await resizeViewport(w>=1000?{width:800,height:600}:w<500?{width:800,height:600}:{width:1280,height:900});const viewportAfter=await measure();
   record(mode+' '+w+' resizing the active note retains the reading passage',Math.abs(viewportAfter-viewportBefore)<3);
   record(mode+' '+w+' viewport reflow leaves text selection intact',await page.evaluate(()=>getSelection().toString())===selection);
   await resizeViewport({width:w,height:h});const viewportReturn=await measure();lastMeasurement={mode,width:w,height:h,viewportBefore,viewportAfter,viewportReturn};record(mode+' '+w+' resizing back retains the same passage',Math.abs(viewportReturn-viewportBefore)<3);
   for(let repeat=1;repeat<=2;repeat++){
    await resizeViewport(w>=1000?{width:800,height:600}:w<500?{width:800,height:600}:{width:1280,height:900});const out=await measure();lastMeasurement={mode,width:w,height:h,repeat,viewportBefore,out};record(mode+' '+w+' repeated outward resize '+repeat+' retains the passage',Math.abs(out-viewportBefore)<3);
    await resizeViewport({width:w,height:h});const back=await measure();lastMeasurement={...lastMeasurement,back};record(mode+' '+w+' repeated return resize '+repeat+' retains the passage',Math.abs(back-viewportBefore)<3);
   }
   await width('comfortable');await place();const historyBefore=await measure();
   await open(notes.short);await width('narrow');
   if(w>=800){await page.locator('[data-panel-toggle=navigation]').click();await page.waitForTimeout(250);}
   await page.keyboard.press('Alt+ArrowLeft');await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,notes.long);await page.waitForTimeout(700);
   const historyAfter=await measure();record(mode+' '+w+' Back restores the same passage after column reflow',Math.abs(historyAfter-historyBefore)<3);
   record(mode+' '+w+' history closes the explorer for writing',await page.locator('[data-panel-toggle=navigation]').getAttribute('aria-expanded')==='false');
   await page.keyboard.press('Alt+ArrowRight');await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,notes.short);
   record(mode+' '+w+' Forward restores the short note at its title',await scroll.evaluate(el=>el.scrollTop===0));
   await page.keyboard.press('Alt+ArrowLeft');await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,notes.long);await page.waitForTimeout(180);
   record(mode+' '+w+' repeated history retains the passage',Math.abs(await measure()-historyAfter)<3);
   await width('comfortable');await place();const rapidBefore=await measure();
   await page.locator('#appearance-toggle').click();await page.locator('#writing-width').evaluate(el=>{for(const value of ['full','wide','narrow']){el.value=value;el.dispatchEvent(new Event('change'));}});await page.keyboard.press('Escape');await page.waitForTimeout(180);
   record(mode+' '+w+' rapid width changes use the original reading point',Math.abs(await measure()-rapidBefore)<3);
   await scroll.evaluate(el=>{const width=document.querySelector('#writing-width');width.value='comfortable';width.dispatchEvent(new Event('change'));el.dispatchEvent(new Event('wheel'));el.scrollTop=0;});await page.waitForTimeout(180);
   record(mode+' '+w+' scroll-input interruption wins over pending restoration',await scroll.evaluate(el=>el.scrollTop===0));
   await width('narrow');record(mode+' '+w+' top-of-note changes keep the title reachable',await scroll.evaluate(el=>el.scrollTop===0));
   record(mode+' '+w+' reading preferences do not change saved content',JSON.stringify((await load(notes.long)).content)===saved);
   profiles.push({mode,motion,width:w,height:h,widthDrift:after-before,viewportDrift:viewportAfter-viewportBefore,viewportReturnDrift:viewportReturn-viewportBefore,historyDrift:historyAfter-historyBefore});
  }
  await resizeViewport({width:1280,height:900});await editor.focus();await page.keyboard.press('Control+Home');const original=await editor.innerHTML();
  await page.keyboard.type('Synthetic reading undo ');const typed=await editor.innerHTML();record('reading Undo probe inserts generated text',typed!==original&&(await editor.textContent()).includes('Synthetic reading undo '));
  await width('comfortable');await page.keyboard.press('Escape');await editor.focus();await page.keyboard.press('Control+z');
  record('width changes do not add a document Undo step',await editor.innerHTML()===original);
  await page.keyboard.press('Control+Shift+z');record('document Redo survives width changes',await editor.innerHTML()===typed);
  await page.keyboard.press('Control+z');await page.keyboard.press('Control+s');
  await page.waitForFunction(async({id,saved})=>{const note=window.__TAURI_INTERNALS__?await window.__TAURI_INTERNALS__.invoke('load_note',{id}):await(await import('/src/api.ts')).api.load(id);return JSON.stringify(note.content)===saved&&document.querySelector('#save-state').textContent.includes('Saved on this device');},{id:notes.long,saved});
  record('all reading tests restore the exact saved generated content',JSON.stringify((await load(notes.long)).content)===saved);
  record('no application errors during reading transitions',errors.length===0);
  return{passed:true,native,syntheticOnly:true,noModelCalls:true,checks,profiles};
 }catch(error){return{passed:false,native,syntheticOnly:true,checks,profiles,lastMeasurement,errors,error:String(error)};}
 finally{await page.evaluate(()=>{window.removeEventListener('resize',window.notedReadingViewportListener);delete window.notedReadingViewportListener;delete window.notedReadingViewportCount;}).catch(()=>{});}
}
