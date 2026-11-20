async page=>{
 const native=await page.evaluate(()=>Boolean(window.__TAURI_INTERNALS__)),expected=await page.evaluate(()=>window.notedCachedFixture),phase=await page.evaluate(()=>window.notedLabelPhase||'after');
 if(native){const ok=await page.evaluate(async expected=>{if(!expected?.workspace||!/noted-simple-ai-[A-Za-z0-9]+[\\/]workspace$/i.test(expected.workspace))return false;const norm=s=>String(s).replaceAll('\\','/').replace(/^\/\/\?\//,'').toLowerCase();const[s,r,p]=await Promise.all(['workspace_status','subscription_status','agent_access'].map(c=>window.__TAURI_INTERNALS__.invoke(c)));return norm(s.path)===norm(expected.workspace)&&r.authentication==='disabled'&&!r.available&&!p.enabled&&!p.allowHosted&&!p.folderIds.length;},expected);if(!ok)throw Error('Exact disabled generated native workspace required');}
 else if(new URL(page.url()).origin!=='http://127.0.0.1:1436')throw Error('Owned generated preview required');
 const seed=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-sidebar-fixture')||'null'));if(!seed?.notes||seed.notes.length<105)throw Error('Generated seed required');
 let fixture=await page.evaluate(()=>JSON.parse(localStorage.getItem('noted-graph-label-fixture')||'null'));
 if(!fixture){if(await page.locator('#connections-panel').isVisible())await page.locator('#connections-close').click();const browse=page.locator('[data-panel-toggle=navigation]');if(await browse.getAttribute('aria-expanded')==='true')await browse.click();await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill('Synthetic trail map');await page.locator(`[data-quick-note="${seed.notes[0]}"]`).click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,seed.notes[0]);}
 if(!fixture){fixture=await page.evaluate(async()=>{
  const invoke=window.__TAURI_INTERNALS__?.invoke,api=invoke?null:(await import('/src/api.ts')).api;
  const original={id:document.querySelector('#header-connection-handle button').dataset.connectSource,title:document.querySelector('#note-title').value};const seed=JSON.parse(localStorage.getItem('noted-sidebar-fixture'));if(!seed.notes.includes(original.id))throw Error('Original generated note required');
  const create=async title=>{const n=invoke?await invoke('create_note',{title,folderId:null}):await api.createNote(title,null);n.content={type:'doc',content:Array.from({length:20},(_,i)=>({type:'paragraph',attrs:{id:'label-'+i},content:[{type:'text',text:'Generated label trial paragraph '+i+'. No personal notes or assets are used.'}]}))};if(invoke)await invoke('save_note',{note:n,expectedRevision:n.revision});else await api.save(n,n.revision);return n.id;};
  const root=await create('Generated current note with a deliberately long shared prefix and a distinct current ending'),notes=[];
  for(let i=0;i<45;i++){const title=i%4===0?'Repeated synthetic name':i%4===1?'Generated repeated prefix for a deliberately long graph title with a distinct ending: section '+i:i%4===2?'Shared synthetic name '+(i%6):'Caf\u00e9 e\u0301 \u5b9f\u9a13 \ud83c\udf3f generated graph note '+i;const id=await create(title);notes.push(id);if(invoke)await invoke('set_relation',{a:root,b:id,connected:true,dismissed:null,expectedRevision:null,strength:null});else await api.setRelation(root,id,true);}
  const f={root,notes,original,syntheticOnly:true};localStorage.setItem('noted-graph-label-fixture',JSON.stringify(f));return f;
 });}
 if(!fixture.syntheticOnly||fixture.notes.length!==45)throw Error('Owned repeated-title fixture required');
 const checks=[],profiles=[],errors=[],record=(name,ok)=>{if(!ok)throw Error(name);checks.push(name);},onError=e=>errors.push(e.message);page.on('pageerror',onError);
 const graph=page.locator('#connection-graph'),panel=page.locator('#connections-panel'),settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const screenshotRoot=native?expected.workspace.replace(/[\\/]workspace$/,'/ui-evidence'):'output/playwright';
 const camera=()=>graph.evaluate(s=>s.querySelector('#connection-viewport').getAttribute('transform'));
 const model=()=>graph.evaluate(s=>[...s.querySelectorAll('[data-graph-node]')].map(n=>[n.dataset.graphNode,n.getAttribute('transform')]));
 const projection=()=>page.locator('#editor .tiptap').evaluate(el=>JSON.stringify(el.editor.getJSON()));
 const metric=()=>graph.evaluate(svg=>{
  const visible=[...svg.parentElement.querySelectorAll('.connection-node-title')].filter(t=>getComputedStyle(t).visibility!=='hidden'&&getComputedStyle(t).display!=='none').map(t=>{const r=t.getBoundingClientRect(),owner=t.closest('[data-graph-label],[data-graph-node]');return{id:owner.dataset.graphLabel??owner.dataset.graphNode,priority:t.closest('[data-graph-label]')?.dataset.labelPriority==='true',x:r.left,y:r.top,w:r.width,h:r.height};}).filter(r=>r.x+r.w>0&&r.x<innerWidth&&r.y+r.h>36&&r.y<innerHeight);
  let pairs=0,incidentalPairs=0,area=0;for(let i=0;i<visible.length;i++)for(let j=i+1;j<visible.length;j++){const a=visible[i],b=visible[j],over=Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));if(over>1){pairs++;area+=over;if(!a.priority||!b.priority)incidentalPairs++;}}
  return{nodes:svg.querySelectorAll('[data-graph-node]').length,visibleLabels:visible.length,overlapPairs:pairs,incidentalOverlapPairs:incidentalPairs,overlapArea:area,maximumLabelHeight:Math.max(0,...visible.map(r=>r.h)),minimumLabelHeight:Math.min(...visible.map(r=>r.h)),nodeIds:[...svg.querySelectorAll('[data-graph-node]')].map(n=>n.dataset.graphNode).sort()};
 });
 const label=id=>page.locator(`[data-graph-label="${id}"]`);
 const anchors=ids=>page.evaluate(ids=>ids.map(id=>document.querySelector(`[data-graph-label="${id}"]`)?.getAttribute('transform')),ids);
 const state=async()=>({camera:await camera(),nodes:await model(),content:await projection(),scroll:await page.locator('.document-scroll').evaluate(el=>[el.scrollLeft,el.scrollTop])});
 const hits=()=>graph.evaluate(svg=>[...svg.querySelectorAll('[data-graph-node]')].map((node,index)=>{const r=node.querySelector('circle').getBoundingClientRect();return{id:node.dataset.graphNode,index,x:r.left+r.width/2,y:r.top+r.height/2};}).filter(p=>p.x>0&&p.x<innerWidth&&p.y>36&&p.y<innerHeight&&document.elementFromPoint(p.x,p.y)?.closest('[data-graph-node]')?.dataset.graphNode===p.id));
 const priorityTrial=async tag=>{
  const available=await hits(),count=await page.locator('[data-graph-node]').count();
  const choice=available.find(p=>p.id!==fixture.root&&p.index<count-1)??available.find(p=>p.id!==fixture.root);
  if(!choice)throw Error('Visible keyboard target required');
  const before=await state(),rootAnchor=await anchors([fixture.root]);
  await page.locator(`[data-graph-node="${choice.id}"]`).focus();await settle();
  record('focusing a note exposes its label '+tag,await label(choice.id).evaluate(el=>getComputedStyle(el).visibility==='visible'));
  record('focus cannot move the open label '+tag,JSON.stringify(await anchors([fixture.root]))===JSON.stringify(rootAnchor));
  await page.keyboard.press('Tab');await settle();
  const focused=await page.evaluate(()=>document.activeElement.dataset.graphNode);
  record('native Tab retains a named graph target and visible label '+tag,Boolean(focused)&&await label(focused).evaluate(el=>getComputedStyle(el).visibility==='visible'));
  const fixed=await anchors([fixture.root,focused]),targets=(await hits()).filter(p=>p.id!==fixture.root&&p.id!==focused).slice(0,2);
  if(!targets.length)throw Error('Visible pointer target required');
  for(let i=0;i<4;i++){
   const target=targets[i%targets.length];await page.mouse.move(target.x,target.y);await settle();
   record('hover preserves open focused and hovered labels '+tag+' '+i,await label(fixture.root).evaluate(el=>getComputedStyle(el).visibility==='visible')&&await label(focused).evaluate(el=>getComputedStyle(el).visibility==='visible')&&await label(target.id).evaluate(el=>getComputedStyle(el).visibility==='visible'));
  }
  record('rapid hover cannot move open or focused label anchors '+tag,JSON.stringify(await anchors([fixture.root,focused]))===JSON.stringify(fixed));
  record('labels cannot move the camera nodes or editor '+tag,JSON.stringify(await state())===JSON.stringify(before));
  record('priority updates retain zero incidental title overlaps '+tag,(await metric()).incidentalOverlapPairs===0);
  record('open focused and hovered labels remain separate in the generated view '+tag,(await metric()).overlapPairs===0);
 };
 try{
  if(await panel.isVisible())await page.locator('#connections-close').click();const browse=page.locator('[data-panel-toggle=navigation]');if(await browse.getAttribute('aria-expanded')==='true')await browse.click();
  await page.emulateMedia({reducedMotion:'reduce'});await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill('Generated current note with a deliberately long shared prefix');await page.locator(`[data-quick-note="${fixture.root}"]`).click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,fixture.root);
  const original=await projection();
  for(const theme of ['light','dark']){
   if(await panel.isVisible())await page.locator('#connections-close').click();await page.locator('#appearance-toggle').click();await page.locator('#appearance-mode').selectOption(theme);await page.keyboard.press('Escape');await page.locator('#header-connection-handle button').click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
   await page.locator('[data-graph-action=list]').click();while(await page.locator('[data-connected-more]').count()){await page.locator('[data-connected-more]').click();await page.waitForFunction(()=>!document.querySelector('[data-connected-more]')||!document.querySelector('[data-connected-more]').disabled);}await page.locator('[data-graph-action=list]').click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
   record('busy repeated-title graph contains every saved node '+theme,await page.locator('[data-graph-node]').count()>=46);
   for(const[width,height]of[[1280,900],[390,640]])for(const zoom of ['fit','high']){
    await page.setViewportSize({width,height});await settle();await page.locator('[data-graph-action=reset]').click();if(zoom==='high'){await graph.dispatchEvent('wheel',{deltaY:-1000,clientX:width/2,clientY:height/2});await page.locator('[data-graph-action=reveal]').click();}await graph.locator('.root').focus();await page.locator('[data-graph-action=reset]').focus();await page.mouse.move(width-2,2);await settle();
    const data=await metric();profiles.push({theme,width,height,zoom,...data});await page.screenshot({path:screenshotRoot+'/graph-label-'+phase+'-'+theme+'-'+width+'-'+zoom+'.png'});
    record('label review preserves the editor '+theme+' '+width+' '+zoom,await projection()===original);
    record('all note targets remain named and keyboard accessible '+theme+' '+width+' '+zoom,await graph.evaluate(svg=>[...svg.querySelectorAll('[data-graph-node]')].every(n=>n.getAttribute('tabindex')==='0'&&n.getAttribute('role')==='button'&&n.getAttribute('aria-label')&&getComputedStyle(n.querySelector('circle')).visibility==='visible')));
    if(phase==='after'){
     record('every node has a bounded screen-space label '+theme+' '+width+' '+zoom,await page.locator('[data-graph-label]').count()===data.nodes&&data.minimumLabelHeight>=10&&data.maximumLabelHeight<=40);
     record('incidental visible labels do not overlap '+theme+' '+width+' '+zoom,data.incidentalOverlapPairs===0);
     record('the open note label and full accessible name are preserved '+theme+' '+width+' '+zoom,await label(fixture.root).evaluate(el=>getComputedStyle(el).visibility==='visible')&&(await graph.locator('.root').getAttribute('aria-label')).includes('distinct current ending'));
     const before=fixture.baseline?.find(p=>p.theme===theme&&p.width===width&&p.zoom===zoom);
     if(before)record('native before-after overlap is reduced by at least half '+theme+' '+width+' '+zoom,JSON.stringify(data.nodeIds)===JSON.stringify(before.nodeIds)&&data.overlapArea<=before.overlapArea*.5);
     await priorityTrial(theme+' '+width+' '+zoom);await page.screenshot({path:screenshotRoot+'/graph-label-priority-'+theme+'-'+width+'-'+zoom+'.png'});
    }
   }
  }
  if(phase==='before')await page.evaluate(profiles=>{const f=JSON.parse(localStorage.getItem('noted-graph-label-fixture'));f.baseline=profiles;localStorage.setItem('noted-graph-label-fixture',JSON.stringify(f));},profiles);
  if(phase==='after'){
   record('clear space still shows incidental titles',profiles.some(p=>p.visibleLabels>1));
   await page.locator('#connections-close').click();await page.setViewportSize({width:1280,height:900});await page.emulateMedia({reducedMotion:'no-preference'});await settle();await page.locator('#header-connection-handle button').click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');
   await page.locator('[data-graph-action=list]').click();while(await page.locator('[data-connected-more]').count()){await page.locator('[data-connected-more]').click();await page.waitForFunction(()=>!document.querySelector('[data-connected-more]')||!document.querySelector('[data-connected-more]').disabled);}await page.locator('[data-graph-action=list]').click();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');await page.locator('[data-graph-action=reset]').click();await settle();
   record('normal motion retains the complete busy graph',await page.locator('[data-graph-node]').count()>=46);await priorityTrial('normal motion');
   await page.emulateMedia({reducedMotion:'reduce'});await settle();await page.waitForFunction(()=>document.querySelector('#connection-graph').dataset.layoutState==='settled');const originalCamera=await camera();await page.locator('[data-graph-action=list]').click();await page.setViewportSize({width:390,height:640});await page.locator('[data-graph-action=reveal]').click();await settle();
   const coordinates=value=>value.match(/[-+]?\d*\.?\d+(?:e[-+]?\d+)?/gi).map(Number),before=coordinates(originalCamera),after=coordinates(await camera());
   record('List resize and Reveal keep labels readable without resetting zoom',await page.locator('#connection-graph-list').isHidden()&&(await metric()).maximumLabelHeight<=40&&await label(fixture.root).evaluate(el=>getComputedStyle(el).visibility==='visible')&&before.length===3&&after.length===3&&after.every((v,i)=>Number.isFinite(v)&&Math.abs(v-before[i])<1e-9));
  }
  if(await panel.isVisible())await page.locator('#connections-close').click();await page.keyboard.press('Control+p');await page.locator('#quick-open-search').fill(fixture.original.title);await page.locator(`[data-quick-note="${fixture.original.id}"]`).click();await page.waitForFunction(id=>document.querySelector('#header-connection-handle button')?.dataset.connectSource===id,fixture.original.id);
  record('the original generated note is restored',true);
  record('no runtime errors',errors.length===0);
  return{passed:true,native,syntheticOnly:true,noGenerationRequested:true,phase,checks,profiles,fixtureRoot:fixture.root};
 }catch(error){return{passed:false,native,syntheticOnly:true,phase,error:String(error),checks,profiles,errors};}finally{page.off('pageerror',onError);}
}
