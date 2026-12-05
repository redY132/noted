import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { parseTool, templateContent } from './tool-packages.ts';
import { readTheme, applyTheme } from './workspace-theme.ts';

test('all indexed marketplace packages pass the same validation as imported tools',()=>{
  const base=new URL('../noted-tools/',import.meta.url);
  const index=JSON.parse(readFileSync(new URL('index.json',base),'utf8'));
  const ids=new Set<string>();
  for(const path of index.tools){
    const tool=parseTool(JSON.parse(readFileSync(new URL(path,base),'utf8')));
    assert.equal(path,'tools/'+tool.id+'/tool.json');assert.ok(!ids.has(tool.id));ids.add(tool.id);
    if(tool.action.type==='template')assert.ok(templateContent(tool.action).length>0);
  }
  assert.ok(ids.has('sketch') && ids.has('progress-tracker'));
  assert.throws(()=>parseTool({formatVersion:1,id:'local',version:1,name:'X',description:'',action:{type:'javascript'}}));
});
test('themes round trip, reject external banner URLs and restore inherited colors',()=>{
  const doc=new JSDOM('<html></html>').window.document;
  const theme=readTheme({paper:'#fedcba',graphLabels:false,toolbar:'right',interfaceFont:'Georgia'});
  applyTheme(theme,doc.documentElement);
  assert.equal(doc.documentElement.style.getPropertyValue('--ui-surface'),'#fedcba');
  assert.equal(doc.documentElement.dataset.studioLabels,'false');
  assert.deepEqual(readTheme(JSON.parse(JSON.stringify(theme))),theme);
  assert.throws(()=>readTheme({bannerImage:'https://example.test/banner.png'}));
  applyTheme(readTheme({}),doc.documentElement);
  assert.equal(doc.documentElement.style.getPropertyValue('--ui-surface'),'');
  assert.equal(doc.documentElement.hasAttribute('data-custom-interfacefont'),false);
});
