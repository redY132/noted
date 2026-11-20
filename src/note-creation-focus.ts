/** Select a new title only after creation succeeds; failed saves keep the writer's place. */
export async function createNoteWithFocus(create:()=>Promise<boolean>,title:HTMLTextAreaElement,focusEditor:()=>void){
 const doc=title.ownerDocument,win=doc.defaultView!,origin=doc.activeElement;
 const opened=await create();
 if(opened){if(title.isConnected&&!title.closest('[hidden],[inert]')&&!doc.querySelector('dialog[open]')){title.focus();title.select();}return true;}
 if(origin instanceof win.HTMLElement&&origin.isConnected&&!origin.closest('[hidden],[inert]')&&!doc.querySelector('dialog[open]')&&(doc.activeElement===doc.body||doc.activeElement===origin)){
  if(origin===doc.querySelector('#editor .tiptap'))focusEditor();else origin.focus({preventScroll:true});
 }
 return false;
}
