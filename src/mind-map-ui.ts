import {icon} from './dashboard-model.ts';
export const tools=[
  ['select','Select','V','m5 3 14 9-7 1-3 7zM12 14l4 6'],
  ['hand','Pan','H','M5 13V8a1.5 1.5 0 0 1 3 0v4-7a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7l1-2a1.6 1.6 0 0 1 3 1l-2 5q-2 5-6 5h-2q-3 0-5-3l-3-4q-2-4 2-1Z'],
  ['rect','Rectangle','R','M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2Z'],
  ['diamond','Diamond','D','m12 2 10 10-10 10L2 12Z'],
  ['ellipse','Ellipse','O','M21 12a9 8 0 1 1-18 0 9 8 0 0 1 18 0Z'],
  ['sticky','Sticky note','S','M4 4h16v11l-5 5H4zM15 20v-5h5'],
  ['arrow','Arrow','A','M4 19 19 4M10 4h9v9'],
  ['line','Line','L','M4 19 19 4'],
  ['pen','Pen','P','m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM13 7l4 4M4 16l4 4'],
  ['text','Text','T','M5 7V4h14v3M12 4v16M8 20h8'],
  ['eraser','Eraser','E','m3 14 11-11 7 7-10 10H8zM9 8l7 7M10 20h11'],
] as const;
export type Tool=typeof tools[number][0];
const commands:Record<string,string>={
  undo:'M9 4 3 10l6 6M3 10h10a7 7 0 0 1 7 7v2',
  redo:'m15 4 6 6-6 6m6-6H11a7 7 0 0 0-7 7v2',
  minus:'M5 12h14',fit:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M8 8h8v8H8z',
  grid:'M8 3v18m8-18v18M3 8h18M3 16h18',
  snap:'M4 4h5v10a3 3 0 0 0 6 0V4h5v10a8 8 0 0 1-16 0zM5 9h3m8 0h3',
  copy:'M9 9h12v12H9zM4 15H3V3h12v2',
  delete:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  front:'M4 4h11v11H4zM9 18v2h11V9h-2',
  backLayer:'M9 9h11v11H9zM15 6V4H4v11h2',
  left:'M4 3v18m4-15h12v4H8zm0 9h7v4H8z',
  middle:'M12 2v3m0 6v3m0 5v3M4 5h16v5H4zm4 9h8v5H8z',
  level:'M3 12h3m5 0h3m5 0h3M6 4h5v16H6zm8 4h5v8h-5z',
  edit:'M4 16 16 4l4 4L8 20H4zM13 7l4 4',
  download:'M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5',
  clear:'M6 5h12v15H6zM9 10l6 6m0-6-6 6',
  help:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 1 1 4 2.8q-1 .2-1 2m0 3h.01',
  branch:'M6 4v11a4 4 0 0 0 4 4h8M6 9h12m-3-3 3 3-3 3',
};
export function glyph(path:string){
  return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>';
}
const btn=(action:string,title:string,label='')=>'<button type="button" data-map-action="'+action+'" title="'+title+'" aria-label="'+title+'">'+
  (commands[action]?glyph(commands[action]):icon(action==='closeStyle'?'close':action))+label+'</button>';
const palette=['#344358','#176962','#415d9c','#7e4c93','#a54159','#b36324'];
const fills=['none','#ffffff','#d5eee4','#dce7fe','#e8e1f8','#fce1e7','#ffe7cc','#fff1ae'];
const row=(name:string,choices:string[])=>'<div class="mm-palette" data-field="'+name+'">'+choices.map(color=>
  '<button data-paint="'+color+'" title="'+(color==='none'?'Transparent':color)+'" aria-label="'+name+' '+color+'" style="--mm-paint:'+color+'"></button>').join('')+
  '<input type="color" aria-label="Custom '+name+'" data-map-input="'+name+'"></div>';
export function mapMarkup(editing:boolean){
  return `
  <div class="mm-view" tabindex="0" role="group" aria-label="Drawing area">
    <svg class="mm-canvas" xmlns="http://www.w3.org/2000/svg" aria-label="Mind map">
      <g class="mm-camera"><g class="mm-objects"></g><g class="mm-overlay"></g></g>
    </svg>
    <textarea class="mm-label" hidden maxlength="2000" aria-label="Topic text" spellcheck="true"></textarea>
  </div>
  <header class="mm-header">
    <div class="mm-group mm-identity">${btn('close','Close mind map')}<strong>Mind map</strong></div>
    <div class="mm-group mm-tools" role="toolbar" aria-label="Drawing tools">
    ${tools.map(([name,label,key,path])=>'<button data-map-tool="'+name+'" title="'+label+' ('+key+')" aria-label="'+label+'" aria-keyshortcuts="'+key+'">'+glyph(path)+'</button>').join('')}
    </div>
    <div class="mm-group mm-actions">
      ${btn('download','Export map')}${btn('sliders','Style and layers')}
      <button type="button" class="mm-primary" data-map-action="save">${editing?'Save changes':'Insert map'}</button>
    </div>
  </header>
  <aside class="mm-inspector mm-float" hidden aria-label="Style and layers">
    <header><strong>Style</strong>${btn('closeStyle','Close styles')}</header>
    <label>Stroke</label>${row('stroke',palette)}
    <label>Fill</label>${row('fill',fills)}
    <div class="mm-options">
      <label>Weight<input data-map-input="weight" type="range" min="1" max="10" value="2"></label>
      <label>Text<select data-map-input="size">${[12,14,16,17,18,20,24,28,32,40,48,64].map(n=>'<option>'+n+'</option>').join('')}</select></label>
    </div>
    <div class="mm-options">
      <label><input type="checkbox" data-map-input="dashed"> Dashed</label>
      <label><input type="checkbox" data-map-input="rough"> Sketch</label>
    </div>
    <label>Position and size</label>
    <div class="mm-dimensions">${['x','y','w','h'].map(d=>'<label>'+d.toUpperCase()+'<input aria-label="Object '+d+'" data-map-input="'+d+'" type="number" step="1"></label>').join('')}</div>
    <div class="mm-buttons">
      ${btn('backLayer','Send to back')}${btn('front','Bring to front')}
      ${btn('left','Align left')}${btn('middle','Align horizontal centers')}${btn('level','Align vertical centers')}
      ${btn('copy','Duplicate selection (Ctrl+D)')}${btn('delete','Delete selection')}
    </div>
  </aside>
  <section class="mm-export mm-float" hidden>
    <button data-map-action="png">PNG image</button>
    <button data-map-action="svg">SVG drawing</button>
    <button data-map-action="data">Editable map file</button>
    <label>Import editable map<input type="file" accept=".json,.png" hidden data-import-map></label>
  </section>
  <section class="mm-help mm-float" hidden>
    <header><strong>Mind map shortcuts</strong>${btn('help','Hide help')}</header>
    <dl>${[['Child topic','Tab'],['Sibling topic','Enter'],['Edit text','Double-click / F2'],['Select several','Shift + click or drag'],['Move the canvas','Space + drag'],['Zoom','Wheel'],['Straight line / square','Shift + drag'],['Duplicate','Ctrl + D'],['Copy / paste in map','Ctrl + C / Ctrl + V'],['Select all','Ctrl + A'],['Delete','Delete'],['Undo / redo','Ctrl + Z / Ctrl + Y'],['Save to note','Ctrl + S']].map(([label,key])=>'<dt>'+label+'</dt><dd>'+key+'</dd>').join('')}</dl>
    <p>Draw a line or arrow from one shape to another to keep the ends attached. Use the + on a topic to grow a branch.</p>
  </section>
  <div class="mm-bottom">
    <div class="mm-group mm-float">${btn('undo','Undo (Ctrl+Z)')}${btn('redo','Redo (Ctrl+Y)')}${btn('grid','Show grid')}${btn('snap','Snap to grid')}</div>
    <div class="mm-group mm-float mm-organize">
      ${btn('branch','Add child (Tab)','<span>Child</span>')}${btn('map','Arrange branches','<span>Arrange</span>')}
      ${btn('edit','Edit text (F2)')}${btn('delete','Delete selection')}
    </div>
    <div class="mm-group mm-float">${btn('minus','Zoom out')}<button data-map-action="zoom" title="Actual size">100%</button>${btn('plus','Zoom in')}${btn('fit','Fit drawing to view')}${btn('help','Shortcuts and help')}</div>
  </div>
  <div class="mm-message" role="status" hidden></div>
  <div class="mm-confirm" hidden role="alertdialog" aria-label="Discard changes">
    <section class="mm-float"><strong>Discard changes to this map?</strong><p>Your changes since opening the map will be lost.</p>
    <div><button data-map-action="keep">Keep editing</button><button data-map-action="discard">Discard</button></div></section>
  </div>`;
}
