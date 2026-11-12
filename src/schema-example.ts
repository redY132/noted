import {Editor,type JSONContent} from '@tiptap/core';
import {createEditorExtensions} from './editor-extensions.ts';
import {schemaProjection,type DocumentSchema} from './document-schema.ts';

/** Generated content only. A saved guide is never rendered by this example. */
export function renderSchemaExample(host:HTMLElement,schema:DocumentSchema):()=>void {
 const paragraph=(text:string):JSONContent=>({type:'paragraph',content:[{type:'text',text}]});
 const surface=document.createElement('article');surface.className='document schema-example-document';surface.dataset.schema='default';host.replaceChildren(surface);
 const editor=new Editor({element:surface,editable:false,extensions:createEditorExtensions(()=> 'default'),content:{type:'doc',content:[{type:'heading',attrs:{level:1},content:[{type:'text',text:'A place for your ideas'}]},paragraph('Sample body text shows the selected typeface, size and spacing.'),{type:'heading',attrs:{level:2},content:[{type:'text',text:'A smaller heading'}]},paragraph('Keep a thought, connect it to another, and return when you are ready.')]}});
 try{editor.commands.setContent(schemaProjection(editor,schema,{mode:'suggest',enabledRules:[]}),{emitUpdate:false});}
 catch(error){editor.destroy();surface.remove();throw error;}
 return()=>{editor.destroy();surface.remove();};
}
