// playwright-cli run-code --filename scripts/mind-map-smoke.js
// Runs against an isolated preview or the named disposable desktop workspace only.
async page=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const local=await page.evaluate(async()=>{
    if(window.__TAURI_INTERNALS__){
      const status=await window.__TAURI_INTERNALS__.invoke('workspace_status');
      if(!/noted-dash-[a-f0-9]{32}[\\/]workspace$/i.test(status.path))throw Error('Use a disposable dashboard workspace');
      return 'native';
    }
    if(location.origin!=='http://127.0.0.1:1430')throw Error('Use the local preview on port 1430');
    return 'preview';
  });
  const q=s=>page.locator(s),action=name=>q('[data-map-action="'+name+'"]').first();
  const check=(ok,name)=>{if(!ok)throw Error(name);};
  const label=q('.mm-label'), body=q('#editor .tiptap');
  const waitForLabel=async text=>{await label.waitFor();await label.fill(text);};
  const press=k=>page.keyboard.press(k);
  page.setDefaultTimeout(5500);
  if(local==='preview')await page.setViewportSize({width:1200,height:800});
  const name='Sketch '+Date.now();
  await press('Control+n');
  await page.waitForFunction(()=>document.activeElement===document.querySelector('#note-title'));
  await q('#note-title').fill(name);await press('Enter');await page.keyboard.type('A study of color.');
  check(await q('#note-title').inputValue()===name,'Title and body separation');
  await press('Enter');
  await q('#writing-hotbar #insert-mind-map').click();
  await waitForLabel('Materials');
  await press('Tab');await waitForLabel('Ink');await press('Enter');
  await press('Enter');await waitForLabel('Paper');await press('Tab');await waitForLabel('Grain');await press('Enter');
  await action('map').click();
  check(await q('.mm-objects [data-item]').count()===7,'four topics and three branches');
  const topic=s=>q('.mm-objects [aria-label="'+s+'"]');
  await topic('Ink').dblclick();await waitForLabel('Paint');await press('Enter');
  await press('Control+z');check(await topic('Ink').isVisible(),'map undo');
  await press('Control+y');check(await topic('Paint').isVisible(),'map redo');
  if(local==='preview'){
    await page.setViewportSize({width:800,height:620});
    await page.waitForFunction(()=>document.querySelector('.mm-objects').getBoundingClientRect().right<window.innerWidth);
    await action('sliders').click();
    await q('[data-paint="#fce1e7"]').click();await action('sliders').click();
    await page.setViewportSize({width:1200,height:800});
  }
  const d=await page.evaluate(()=>[innerWidth,innerHeight]);
  await q('[data-map-tool=pen]').click();
  await page.mouse.move(d[0]*.3,d[1]*.75);await page.mouse.down();
  for(let i=1;i<=16;i++)await page.mouse.move(d[0]*.3+i*4,d[1]*.75+Math.sin(i*.42)*19);
  await page.mouse.up();
  await action('save').click();
  await q('#mind-map-editor').waitFor({state:'detached'});
  await q('.local-image .map-edit').waitFor();
  await page.waitForFunction(()=>/Saved/.test(document.querySelector('#save-state').textContent));
  check((await body.textContent()).includes('A study of color.'),'authored words kept');
  await press('Control+k');
  await q('#dashboard-query').fill(name);
  await q('#dashboard-results [data-tile]').first().waitFor();
  await press('Escape');
  await page.reload();
  await q('.map-edit').first().click();
  await topic('Paint').waitFor();
  check(await q('.mm-objects [data-item]').count()===8,'scene survives reload');
  await topic('Paint').dblclick();await waitForLabel('Indigo');await press('Enter');
  await action('save').click();await q('#mind-map-editor').waitFor({state:'detached'});
  const img=q('.local-image img').first();
  await q('.map-edit').first().waitFor();
  const after=await img.getAttribute('src');
  await q('[data-edit=undo]').click();await q('.map-edit').first().waitFor();
  check(await img.getAttribute('src')!==after,'editor undo restores previous map');
  await q('[data-edit=redo]').click();await q('.map-edit').first().waitFor();
  check(await img.getAttribute('src')===after,'editor redo restores changed map');
  await q('.map-edit').first().click();await topic('Indigo').waitFor();
  await topic('Indigo').dblclick();await waitForLabel('Discard me');await press('Enter');
  await action('close').click();await action('keep').click();
  check(await topic('Discard me').isVisible(),'Keep editing');
  await action('close').click();await action('discard').click();
  await q('.map-edit').first().click();await topic('Indigo').waitFor();
  await action('close').click();
  check(errors.length===0,errors.join('\n'));
  return local+' map save, reload, edit, discard and undo checks passed';
}
