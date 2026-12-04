// Production UI + fixture-only native process. No HTTP server or source application.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL('../',import.meta.url));
const require=createRequire(process.env.NOTED_BROWSER_TOOLS || import.meta.url);
const {chromium}=require('playwright');
const browser=await chromium.launch({executablePath:process.env.NOTED_TEST_CHROMIUM || undefined});
const origin='http://127.0.0.1:1420';
const dist=path.join(root,'dist');
const binary=path.join(root,'src-tauri/target/debug/examples/migration_ui_fixture'+(process.platform==='win32'?'.exe':''));
async function exercise(profile) {
  const child=spawn(binary,[profile],{stdio:['pipe','pipe','inherit']});
  const lines=createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const {source,target,recovered}=JSON.parse((await lines.next()).value);
  let chain=Promise.resolve();
  const calls=[],outside=[];
  function command(name,args) {
    calls.push(name);
    const pending=chain.then(async()=>{
      child.stdin.write(JSON.stringify({command:name,args})+'\n');
      const {ok,error}=JSON.parse((await lines.next()).value);
      if(error)throw Error(error);
      return ok;
    });
    chain=pending.catch(()=>{});
    return pending;
  }
  const ctx=await browser.newContext({serviceWorkers:'block'});
  try {
    await ctx.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin){outside.push(url.origin);return route.abort();}
      const file=path.resolve(dist,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
      if(!file.startsWith(dist+path.sep))return route.abort();
      const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm'};
      try{await route.fulfill({body:await readFile(file),contentType:types[path.extname(file)]||'application/octet-stream'});}
      catch{await route.fulfill({status:404,body:''});}
    });
    await ctx.exposeBinding('fixtureCommand',(_source,name,args)=>command(name,args));
    await ctx.addInitScript(()=>{
      window.isTauri=true;
      window.__TAURI_INTERNALS__={
        metadata:{currentWindow:{label:'main'}},transformCallback:()=>1,
        async invoke(name,args={}) {
          // Desktop shell bookkeeping outside the import. Import, recovery, note and PDF data always use the real store.
          if(['list_document_definitions','formatting_requests','connection_edges','list_trash'].includes(name))return [];
          if(['save_document_definition','plugin:event|listen'].includes(name))return null;
          if(name==='backup_defaults')return {backupPath:'',restorePath:''};
          if(name==='semantic_status')return {available:false,enabled:false};
          if(name==='note_ai_allowed')return false;
          if(['list_connections','related_notes'].includes(name))return {items:[],total:0,nextCursor:null};
          const result=await window.fixtureCommand(name,args);
          return name==='migration_preview_bytes'?Uint8Array.from(result).buffer:result;
        }
      };
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    await page.goto(origin);
    const workspace=async()=>{
      await page.locator('#view-toggle').click();
      await page.locator('#shell-workspace').click();
    };
    await workspace();
    await page.locator('.migration-tools').first().locator('summary').first().click();
    await page.locator('[data-migration-profile]').selectOption(profile);
    await page.locator('[data-migration-source]').fill(source);
    await page.locator('[data-migration-target]').fill(target);
    await page.locator('[data-migration-preview]').click();
    await page.getByText(/0 blocked items/).waitFor();
    const pdfHint=page.getByText(/Optional local PDF preview/);
    assert.equal(await pdfHint.count(),profile==='obsidian'?1:0);
    assert.equal(await page.locator('[data-migration-publish]').isDisabled(),true);
    await page.locator('[data-migration-accept]').check();
    await page.locator('[data-migration-publish]').click();
    await page.locator('[data-migration-open]').click();
    await page.getByText(/Opened the imported workspace separately/).waitFor();
    await page.reload();
    if(profile==='obsidian'){
      // Use quick open so the test is independent of file modification times.
      await page.keyboard.press('Control+p');
      const picker=page.locator('#quick-open-host dialog[open]');
      await picker.locator('input').fill('Migration lab');
      await picker.getByText('Migration lab',{exact:true}).first().click();
      const pdf=page.locator('#editor a[href^="noted://attachment/"][href$="#page=2"]');
      await pdf.click();
      const dialog=page.getByRole('dialog',{name:'Imported attachment'});
      await dialog.getByRole('button',{name:'Later'}).click();
      assert.equal(calls.filter(c=>c==='migration_preview_bytes').length,0);
      await pdf.click();
      await dialog.getByRole('button',{name:'Enable local PDF preview'}).click();
      await dialog.getByText('Page 2 of 2',{exact:true}).waitFor();
      await dialog.getByText('Second fixture page',{exact:true}).first().waitFor();
      await dialog.getByRole('button',{name:'Previous page'}).click();
      await dialog.getByText('Page 1 of 2',{exact:true}).waitFor();
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await pdf.click();
      await dialog.getByText('Page 2 of 2',{exact:true}).waitFor();
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      await page.locator('#editor a').filter({hasText:'Table data'}).click();
      await dialog.getByText('assets/table.csv',{exact:true}).waitFor();
      assert.equal(await dialog.getByRole('button',{name:'Enable local PDF preview'}).count(),0);
      await dialog.getByRole('button',{name:'Close',exact:true}).click();
      assert.equal(calls.filter(c=>c==='migration_preview_bytes').length,2);
      const initial=await command('list_notes_page',{});
      for(const [label,feature,expected] of [['Project board','Canvas preview','Cold room'],['Reading definition','Base definition view','Lab inventory']]){
        const link=page.locator('#editor a').filter({hasText:label});
        await link.click();
        const before=calls.filter(c=>c==='migration_preview_bytes').length;
        assert.equal(await dialog.getByRole('button',{name:/^Enable/}).count(),1);
        await dialog.getByRole('button',{name:'Later'}).click();
        assert.equal(calls.filter(c=>c==='migration_preview_bytes').length,before);
        await link.click();await dialog.getByRole('button',{name:'Enable '+feature,exact:true}).click();
        await dialog.getByText(expected,{exact:true}).first().waitFor();
        await dialog.getByRole('button',{name:'Close',exact:true}).click();
      }
      assert.deepEqual(await command('list_notes_page',{}),initial);
    }
    await workspace();
    await page.getByText('Recover original imported files',{exact:true}).click();
    await page.locator('[data-migration-refresh]').click();
    await page.locator('[data-migration-export-target]').fill(recovered);
    await page.locator('[data-migration-export]').click();
    await page.getByText(/Recovered \d+ original files/).waitFor();
    const [report]=await command('migration_reports',{});
    for(const f of report.files)assert.deepEqual(await readFile(path.join(recovered,f.path)),await readFile(path.join(source,f.path)));
    assert.deepEqual(outside,[]);
    console.log(profile,report.notes.length,'notes;',report.files.length,'byte-identical files recovered; external requests:',outside.length);
  } catch(error) {
    const page=ctx.pages()[0];
    console.error('Fixture status:',await page?.locator('[data-migration-status]').textContent().catch(()=>''),await page?.locator('#error-banner').textContent().catch(()=>''),await page?.locator('dialog[open]').allTextContents(),calls.slice(-14));
    throw error;
  } finally {child.stdin.end();await ctx.close();}
}
try {await exercise('obsidian');await exercise('logseq');}finally{await browser.close();}
