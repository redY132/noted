import type { Editor } from '@tiptap/core';
import { createVimPlugin, getVimStateFromEditorState, vimPluginKey } from 'vim-prosemirror';
import 'vim-prosemirror/style.css';

export function initializeVimControls(container:HTMLElement,getEditor:()=>Editor|null){
  const label=document.createElement('label'),toggle=document.createElement('input');toggle.type='checkbox';
  label.append(toggle,' Vim keybindings');container.append(label);
  const indicator=document.createElement('span');indicator.id='vim-status';indicator.hidden=true;
  document.querySelector('#note-footer')?.prepend(indicator);
  try{toggle.checked=localStorage.getItem('noted-vim-mode')==='on';}catch{}
  function attach(editor:Editor){
    if(toggle.checked && !getVimStateFromEditorState(editor.state)){
      const plugin=createVimPlugin({undo:()=>editor.commands.undo(),redo:()=>editor.commands.redo(),
        indent:()=>editor.commands.indent(),outdent:()=>editor.commands.outdent()});
      const handle=plugin.props.handleKeyDown!;
      plugin.props.handleKeyDown=function(view,event){
        if(!view.editable||event.isComposing||event.key==='Process'||((event.ctrlKey||event.metaKey)&&event.shiftKey))return false;
        return handle.call(plugin,view,event);
      };
      editor.registerPlugin(plugin,(newPlugin,existing)=>[newPlugin,...existing]);
    }else if(!toggle.checked && getVimStateFromEditorState(editor.state))editor.unregisterPlugin(vimPluginKey);
    refresh(editor);
  }
  function refresh(editor:Editor){
    const state=getVimStateFromEditorState(editor.state);indicator.hidden=!state;
    indicator.textContent=state?'Vim · '+state.mode+(state.statusMessage?' · '+state.statusMessage:''):'';
    indicator.title='i inserts text · Esc returns to normal · v selects · / searches · u undoes';
  }
  toggle.onchange=()=>{try{localStorage.setItem('noted-vim-mode',toggle.checked?'on':'off');}catch{}const editor=getEditor();if(editor)attach(editor);};
  return {attach,refresh};
}
