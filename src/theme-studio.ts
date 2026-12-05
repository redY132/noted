import { applyTheme, defaultTheme, fontChoices, readTheme, type WorkspaceTheme } from './workspace-theme.ts';

const themeKey = 'noted-workspace-theme-v1';
const presets: Record<string,Partial<WorkspaceTheme>> = {
  Default:{}, Parchment:{paper:'#fff6df',canvas:'#eee1c2',ink:'#3b3024',border:'#c8ae85',writingFont:'Georgia',banner:'#a87543',texture:'ruled'},
  Midnight:{paper:'#202839',canvas:'#151b27',ink:'#e6edf7',border:'#586a89',graphBackground:'#192231',graphNode:'#94bdf5',graphEdge:'#7d92ba'},
  Blueprint:{paper:'#f3f7fc',canvas:'#e1eaf7',ink:'#21354d',border:'#7694b4',graphNode:'#376fa4',texture:'dots',cornerRadius:6},
};
export function initializeThemeStudio(popover: HTMLElement) {
  let theme = { ...defaultTheme };
  try { theme = readTheme(JSON.parse(localStorage.getItem(themeKey) ?? '{}')); } catch { /* use defaults */ }
  applyTheme(theme,document.documentElement);
  const button = document.createElement('button'); button.type='button'; button.textContent='Theme studio'; popover.append(button);
  const dialog = document.createElement('dialog'); dialog.className='customization-dialog'; dialog.setAttribute('aria-label','Theme studio');
  dialog.innerHTML='<header><h2>Theme studio</h2><button type="button" data-customization-close>Done</button></header><section class="theme-fields"></section><footer></footer><p role="status"></p>';
  document.body.append(dialog);
  const form = dialog.querySelector('section')!, footer = dialog.querySelector('footer')!, status = dialog.querySelector('[role=status]')!;
  const controls = new Map<string,HTMLInputElement|HTMLSelectElement>();
  function sync() {
    for (const [key,control] of controls) {
      const value = theme[key as keyof WorkspaceTheme];
      if (control instanceof HTMLInputElement && control.type==='checkbox') control.checked=Boolean(value);
      else if (control.type==='color') control.value=String(value || '#888888');
      else control.value=String(value);
    }
  }
  function update(candidate: unknown) {
    try { const next=readTheme(candidate); localStorage.setItem(themeKey,JSON.stringify(next));theme=next;applyTheme(next,document.documentElement);sync();status.textContent='Saved on this device.'; }
    catch(e) {status.textContent=e instanceof Error?e.message:'Theme could not be saved.';sync();}
  }
  function label(name:string, control:HTMLElement) {const el=document.createElement('label');control.setAttribute('aria-label',name);el.append(name,control);form.append(el); }
  function select(values:string[]) {const el=document.createElement('select');for(const value of values)el.add(new Option(value,value));return el;}
  const preset=select(['Choose preset',...Object.keys(presets)]);label('Preset',preset);
  preset.onchange=()=>{if(presets[preset.value])update(presets[preset.value]);preset.selectedIndex=0;};
  const fonts=document.createElement('datalist');fonts.id='workspace-font-list';for(const font of fontChoices.slice(1))fonts.append(new Option(font));dialog.append(fonts);
  const fields: [keyof WorkspaceTheme,string,string|string[]][]=[
    ['interfaceFont','Interface font','font'],['writingFont','Writing font','font'],['fontSize','Writing size (px, 0 for default)','number'],
    ['toolbar','Button alignment',['left','center','right']],['buttons','Button spacing',['comfortable','compact']],
    ['cornerRadius','Button radius (px)','number'],['borderWidth','Border width (px)','number'],['border','Border color','color'],
    ['canvas','Workspace background','color'],['paper','Paper color','color'],['ink','Text color','color'],
    ['texture','Paper texture',['none','dots','ruled']],['banner','Banner color','color'],['bannerHeight','Banner height (px)','number'],
    ['graphBackground','Graph background','color'],['graphNode','Graph nodes','color'],['graphEdge','Graph edges','color'],
    ['graphLineWidth','Graph edge width (px)','number'],['graphLabels','Show graph labels','checkbox'],
  ];
  for (const [key,title,type] of fields) {
    const el=Array.isArray(type)?select(type):document.createElement('input');
    if(el instanceof HTMLInputElement){el.type=type==='font'?'text':String(type);if(type==='font'){el.setAttribute('list',fonts.id);el.placeholder='System default';}if(type==='number')el.min='0';}
    controls.set(key,el);label(title,el);
    el.onchange=()=>update({...theme,[key]:el instanceof HTMLInputElement && el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value});
  }
  const banner=document.createElement('input');banner.type='file';banner.accept='image/png,image/jpeg,image/webp';label('Banner image',banner);
  banner.onchange=()=>{const file=banner.files?.[0];if(!file)return;if(file.size>1000000){status.textContent='Choose an image smaller than 1 MB.';return;}const reader=new FileReader();reader.onload=()=>update({...theme,bannerImage:reader.result});reader.readAsDataURL(file);banner.value='';};
  function action(title:string,fn:()=>void){const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;footer.append(b);}
  action('Clear banner',()=>update({...theme,banner:'',bannerImage:''}));
  action('Export theme',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(theme,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='noted-theme.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
  const file=document.createElement('input');file.type='file';file.accept='.json';file.hidden=true;dialog.append(file);
  file.onchange=async()=>{try{const item=file.files?.[0];if(!item || item.size>1500000)throw Error('Choose a theme under 1.5 MB.');update(JSON.parse(await item.text()));}catch{status.textContent='Could not read this theme.';}file.value='';};
  action('Import theme',()=>file.click());action('Restore defaults',()=>update(defaultTheme));
  button.onclick=()=>{if(!popover.hidden)document.getElementById('appearance-toggle')?.click();sync();dialog.showModal();};dialog.querySelector<HTMLButtonElement>('[data-customization-close]')!.onclick=()=>dialog.close();
}
