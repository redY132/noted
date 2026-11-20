type RecoveryEditor={isDestroyed:boolean;view:{dom:HTMLElement;focus():void}};
/** Let native dialog focus restoration finish before returning to the recovered draft. */
export function restoreRecoveredEditorFocus(editor:RecoveryEditor|null,current:()=>RecoveryEditor|null){
 if(!editor||editor.isDestroyed)return;const doc=editor.view.dom.ownerDocument,win=doc.defaultView!;
 win.requestAnimationFrame(()=>{
  if(editor.isDestroyed||current()!==editor||doc.querySelector('dialog[open]'))return;
  const active=doc.activeElement;
  if(active===doc.body||active instanceof win.HTMLElement&&active.closest('[hidden],[inert],dialog:not([open])'))editor.view.focus();
 });
}
