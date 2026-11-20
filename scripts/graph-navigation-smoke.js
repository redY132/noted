async page=>{
 const native=await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__)),expected=native?await page.evaluate(()=>window.notedCachedFixture):null;
 if(native){const allowed=await page.evaluate(async expected=>{
  if(!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;
  const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();
  const [s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>window.__TAURI_INTERNALS__.invoke(c)));
  return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length;
 },expected);if(!allowed)throw Error('Exact disabled generated native workspace required');}
 else if(new URL(page.url()).origin!=='http://127.0.0.1:1436')throw Error('Owned synthetic preview required');
 const fixture=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null'));
 if(!fixture?.notes||fixture.notes.length<105)throw Error('Generated linked-note fixture required');
 const original=await page.evaluate(()=>({id:document.querySelector('#header-connection-handle button')?.dataset.connectSource,title:document.querySelector('#note-title').value,probe:JSON.parse(localStorage.getItem('noted-reveal-fixture')||'null')}));
 if(!fixture.notes.includes(original.id)&&!(original.probe?.syntheticOnly&&original.id===original.probe.id))throw Error('Original note must belong to the generated fixture');
 const id=await page.evaluate(async ids=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const note=invoke?await invoke('create_note',{title:'Generated camera navigation reference',folderId:null}):await api.createNote('Generated camera navigation reference',null);
  note.content={type:'doc',content:Array.from({length:100},(_,i)=>({type:'paragraph',attrs:{id:'camera-line-'+i},content:[{type:'text',text:'Generated camera navigation paragraph '+i+'. Preserve the reading position and every word while exploring connected notes.'}]}))};
  if(invoke)await invoke('save_note',{note,expectedRevision:note.revision});else await api.save(note,note.revision);
  for(const target of ids.slice(0,45)){if(invoke)await invoke('set_relation',{a:note.id,b:target,connected:true,dismissed:null,expectedRevision:null,strength:null});else await api.setRelation(note.id,target,true);}
  return note.id;
 },fixture.notes);
 const checks=[],profiles=[],errors=[],record=(label,ok)=>{if(!ok)throw Error(label);checks.push(label);},onError=e=>errors.push(e.message);page.on('pageerror',onError);
 const screenshotRoot=native?expected.workspace.replace(/[\\/]workspace$/,'/ui-evidence'):'output/playwright';
 const graph=page.locator('#connection-graph'),panel=page.locator('#connections-panel'),button=page.getByRole('button',{name:'Reveal open note',exact:true});
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const camera=()=>graph.evaluate(svg=>{const v=svg.querySelector('#connection-viewport').transform.baseVal.consolidate().matrix;return{x:v.e,y:v.f,k:v.a};});
 const point=note=>graph.evaluate((svg,note)=>{const v=svg.querySelector('#connection-viewport').transform.baseVal.consolidate().matrix,n=svg.querySelector(`[data-graph-node="${note}"]`),m=n?.transform.baseVal.consolidate().matrix;if(!m)return null;return{x:m.e*v.a+v.e,y:m.f*v.d+v.f};},note);
 const visible=p=>p&&p.x>=94.99&&p.x<=625.01&&p.y>=41.99&&p.y<=285.01;
 const documentState=()=>page.evaluate(()=>({title:document.querySelector('#note-title').value,content:JSON.stringify(document.querySelector('#editor .tiptap').editor.getJSON()),scroll:document.querySelector('.document-scroll').scrollTop}));
 const loadAll=async()=>{
  await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
  await page.locator('[data-graph-action=list]').click();
  while(await page.locator('[data-connected-more]').count()){await page.locator('[data-connected-more]').click();await page.waitForFunction(()=>!document.querySelector('[data-connected-more]')||!document.querySelector('[data-connected-more]').disabled);}
  await page.locator('[data-graph-action=list]').click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
 };
 try{
  await page.reload();if(native)await page.evaluate(e=>window.notedCachedFixture=e,expected);
  await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);
  const browse=page.locator('[data-panel-toggle=navigation]');if(await browse.getAttribute('aria-expanded')==='true')await browse.click();
  for(const theme of ['light','dark']){
   if(await panel.isVisible())await page.locator('#connections-close').click();
   await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(theme);await page.keyboard.press('Escape');
   await page.locator('#header-connection-handle button').click();await loadAll();
   record('busy saved graph loads at least 46 notes '+theme,await page.locator('[data-graph-node]').count()>=46);
   for(const [width,height,motion]of [[1280,900,'no-preference'],[1280,900,'reduce'],[640,600,'reduce'],[390,640,'reduce'],[390,640,'no-preference']]){
    await page.setViewportSize({width,height});await page.emulateMedia({reducedMotion:motion});await settle();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
    await page.locator('[data-graph-action=reset]').click();await page.locator('.document-scroll').evaluate(el=>el.scrollTop=600);await settle();
    const before=await documentState(),hoverCamera=await camera();
    const hit=await graph.evaluate(svg=>[...svg.querySelectorAll('[data-graph-node] circle')].map(el=>{const r=el.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,id:el.parentElement.dataset.graphNode};}).find(p=>p.x>0&&p.x<innerWidth&&p.y>0&&p.y<innerHeight&&document.elementFromPoint(p.x,p.y)?.closest('[data-graph-node]')?.dataset.graphNode===p.id));
    if(!hit)throw Error('No visible graph target for real hover');await page.mouse.move(hit.x,hit.y);await settle();
    record('hover leaves graph camera and editor alone '+theme+' '+width+' '+motion,JSON.stringify(await camera())===JSON.stringify(hoverCamera)&&JSON.stringify(await documentState())===JSON.stringify(before));
    await graph.dispatchEvent('wheel',{deltaY:-800,clientX:350,clientY:210});
    const r=await graph.boundingBox();await page.mouse.move(r.x+8,r.y+r.height/2);await page.mouse.down();await page.mouse.move(r.x+r.width-8,r.y+r.height/2,{steps:8});await page.mouse.up();
    const panned=await camera();record('busy graph can pan the open note outside its useful view '+theme+' '+width+' '+motion,!visible(await point(id)));
    await button.click();await settle();const revealed=await camera();
    record('Reveal preserves zoom and exposes the open note '+theme+' '+width+' '+motion,Math.abs(revealed.k-panned.k)<1e-6&&visible(await point(id)));
    record('Reveal leaves document and reading position intact '+theme+' '+width+' '+motion,before.scroll>0&&JSON.stringify(await documentState())===JSON.stringify(before));
    await button.focus();await page.keyboard.press('Tab');record('Reveal has coherent keyboard traversal '+theme+' '+width+' '+motion,await page.locator('[data-graph-action=reset]').evaluate(el=>el===document.activeElement));await page.keyboard.press('Shift+Tab');await page.keyboard.press('Enter');await settle();
    record('keyboard reveal is stable when the note is already visible '+theme+' '+width+' '+motion,JSON.stringify(await camera())===JSON.stringify(revealed)&&await button.evaluate(el=>el===document.activeElement));
    const controls=await panel.evaluate(panel=>{
     const rgb=s=>{const v=s.match(/[\d.]+/g).map(Number);if(s.startsWith('color(srgb '))for(let i=0;i<3;i++)v[i]*=255;return v;},lum=c=>c.slice(0,3).map(n=>(n/=255)<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[.2126,.7152,.0722][i],0),bg=e=>{for(let p=e;p;p=p.parentElement){const c=rgb(getComputedStyle(p).backgroundColor);if(c.length<4||c[3]===1)return c;}return[255,255,255];};
     const toolbar=panel.querySelector('.connection-toolbar').getBoundingClientRect(),hint=panel.querySelector('#connection-graph-hint').getBoundingClientRect(),buttons=[...panel.querySelectorAll('.connection-view-actions button')],iconContrast=Math.min(...buttons.map(e=>{const a=lum(rgb(getComputedStyle(e).color)),b=lum(bg(e));return(Math.max(a,b)+.05)/(Math.min(a,b)+.05);}));
     return{inside:toolbar.left>=0&&toolbar.right<=innerWidth&&toolbar.top>=0&&toolbar.bottom<=innerHeight,targets:buttons.every(e=>{const r=e.getBoundingClientRect();return r.width>=44&&r.height>=44;}),iconContrast,hintClear:hint.bottom<=toolbar.top+1,overflow:document.documentElement.scrollWidth>innerWidth};
    });
    record('graph view controls fit and remain reachable '+theme+' '+width+' '+motion,controls.inside&&controls.targets&&controls.iconContrast>=3&&controls.hintClear&&!controls.overflow);
    profiles.push({theme,width,height,motion,zoom:revealed.k,scrollPreserved:true,...controls});
    if(motion==='reduce')await page.screenshot({path:screenshotRoot+'/graph-reveal-'+theme+'-'+width+'.png'});
   }
  }
  const zoom=await camera();await page.locator('[data-graph-action=list]').click();await button.click();await settle();
  record('Reveal returns from List view to the graph without changing zoom',await page.locator('#connection-graph-list').isHidden()&&Math.abs((await camera()).k-zoom.k)<1e-6&&await page.locator('[data-graph-action=list]').getAttribute('aria-pressed')==='false');
  await page.locator('[data-graph-action=reset]').click();const fitted=await camera();
  record('Reset remains a separate fit-all action',Math.abs(fitted.k-zoom.k)>1e-4&&await graph.evaluate(svg=>{const v=svg.querySelector('#connection-viewport').transform.baseVal.consolidate().matrix;return[...svg.querySelectorAll('[data-graph-node]')].every(n=>{const p=n.transform.baseVal.consolidate().matrix,x=p.e*v.a+v.e,y=p.f*v.d+v.f;return x>=0&&x<=720&&y>=0&&y<=370;});}));
  const history=await documentState(),target=page.locator('.connection-node:not(.root):not(.suggested)').first(),targetId=await target.getAttribute('data-graph-node');
  await target.focus();await page.keyboard.press('Enter');await page.locator('#connection-node-popup').waitFor();record('finding connected-note actions preserves the editor',JSON.stringify(await documentState())===JSON.stringify(history));
  await page.locator('[data-node-action=open]').click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,targetId);
  await page.locator('#connections-close').click();await page.keyboard.press('Alt+ArrowLeft');await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,id);await settle();
  record('returning from a connected note restores writing content and reading position',await page.locator('#editor').evaluate(el=>el.contains(document.activeElement))&&Math.abs((await documentState()).scroll-history.scroll)<2&&(await documentState()).content===history.content);
  await page.setViewportSize({width:1280,height:900});await browse.click();await page.locator('#all-notes').click();await page.locator(`[data-connect-source="${fixture.notes[90]}"]`).click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
  const foreign=fixture.notes[90],foreignZoom=await camera();record('another note graph can omit the open note',await page.locator(`[data-graph-node="${id}"]`).count()===0);
  const relations=()=>page.evaluate(async ids=>window.__TAURI_INTERNALS__?await window.__TAURI_INTERNALS__.invoke('connection_edges',{noteIds:ids}):await(await import('/src/api.ts')).api.edges(ids),[id,foreign]);
  const savedRelations=JSON.stringify(await relations());await button.click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
  record('Reveal adds the open note to the ephemeral graph without changing source or zoom',visible(await point(id))&&await page.locator(`.connection-node.root[data-graph-node="${foreign}"]`).count()===1&&Math.abs((await camera()).k-foreignZoom.k)<1e-6&&await page.locator('#note-title').inputValue()==='Generated camera navigation reference');
  record('Reveal creates no saved relation',JSON.stringify(await relations())===savedRelations);
  await page.locator('#connections-close').click();if(await browse.getAttribute('aria-expanded')==='true')await browse.click();await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill(original.title);await page.locator(`[data-quick-note="${original.id}"]`).click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,original.id);
  record('the original generated note is restored at the end',await page.locator('#note-title').inputValue()===original.title);record('no browser runtime errors',errors.length===0);
  return{passed:true,native,syntheticOnly:true,noGenerationRequested:true,checks,profiles};
 }catch(error){return{passed:false,native,syntheticOnly:true,error:String(error),checks,profiles,errors};}finally{page.off('pageerror',onError);}
}
