/** Static, bounded import views. Source strings are inserted only as text. */
export async function showStructure(host: HTMLElement, kind: 'linked-base'|'linked-canvas', source: string) {
  const doc = host.ownerDocument;
  const details=doc.createElement('details'), summary=doc.createElement('summary'), raw=doc.createElement('pre');
  summary.textContent='Original definition'; raw.textContent=source; details.append(summary,raw);
  host.replaceChildren(details);
  const appendText=(tag:string,text:string)=>{const el=doc.createElement(tag);el.textContent=text;host.insertBefore(el,details);return el;};
  try {
    if(kind==='linked-base') {
      const {parseDocument,isAlias,isMap,isSeq,visit}=await import('yaml');
      const parsed=parseDocument(source,{schema:'failsafe',strict:true});
      if(parsed.errors.length || parsed.warnings.length || !isMap(parsed.contents))throw Error('Unsupported YAML definition');
      let nodes=0;
      visit(parsed,{Node(_key,node,path){if(++nodes>10000 || path.length>40 || isAlias(node))throw Error('Definition exceeds static view limits');}});
      const views=parsed.get('views',true);
      if(!isSeq(views) || views.items.length>200)throw Error('Unsupported view list');
      const table=doc.createElement('table'),header=table.createTHead().insertRow();
      for(const label of ['View','Type','Column order']){const th=doc.createElement('th');th.textContent=label;header.append(th);}
      const body=table.createTBody();
      for(const view of views.items) {
        if(!isMap(view) || typeof view.get('type')!=='string')throw Error('Unsupported view');
        const row=body.insertRow(),order=view.get('order',true);
        const columns=isSeq(order)?order.items.filter(value=>value && typeof value==='object' && 'value' in value && typeof value.value==='string').map(value=>String((value as {value:string}).value)):[];
        for(const value of [view.get('name'),view.get('type'),columns.join(', ')])row.insertCell().textContent=typeof value==='string'?value:'';
      }
      appendText('p','Static view definitions. Filters, formulas and plugin views remain in the original definition.');
      host.insertBefore(table,details);return;
    }
    const canvas=JSON.parse(source);
    if(!canvas || typeof canvas!=='object' || Array.isArray(canvas))throw Error('Invalid Canvas');
    const nodes=canvas.nodes??[],edges=canvas.edges??[];
    if(!Array.isArray(nodes)||!Array.isArray(edges)||nodes.length>500||edges.length>2000)throw Error('Canvas exceeds preview limits');
    const labels=new Map<string,string>();
    for(const n of nodes) {
      if(!n || typeof n.id!=='string' || labels.has(n.id) || !['text','file','link','group'].includes(n.type)
          || ![n.x,n.y,n.width,n.height].every(v=>Number.isSafeInteger(v)&&Math.abs(v)<=1000000) || n.width<=0 || n.height<=0)throw Error('Unsupported Canvas node');
      const label={text:n.text,file:n.file,link:n.url,group:n.label??'Group'}[n.type as string];
      if(typeof label!=='string')throw Error('Unsupported Canvas label');
      labels.set(n.id,label);
    }
    const board=doc.createElement('div');board.className='import-canvas';
    const x=Math.min(...nodes.map(n=>n.x),0),y=Math.min(...nodes.map(n=>n.y),0);
    const width=Math.max(...nodes.map(n=>n.x+n.width),1)-x, height=Math.max(...nodes.map(n=>n.y+n.height),1)-y;
    const scale=Math.min(1,900/width,650/height);
    board.style.width=width*scale+'px';board.style.height=height*scale+'px';
    for(const n of nodes){
      const card=doc.createElement('div');card.className='import-canvas-card';card.textContent=labels.get(n.id)!;
      Object.assign(card.style,{left:(n.x-x)*scale+'px',top:(n.y-y)*scale+'px',width:n.width*scale+'px',height:n.height*scale+'px'});
      board.append(card);
    }
    const list=doc.createElement('ul');
    for(const e of edges){
      if(!e || !labels.has(e.fromNode) || !labels.has(e.toNode))throw Error('Unresolved Canvas edge');
      const li=doc.createElement('li');li.textContent=String(labels.get(e.fromNode)).slice(0,160)+' → '+String(labels.get(e.toNode)).slice(0,160)+(typeof e.label==='string'?' · '+e.label:'');list.append(li);
    }
    appendText('p','Static board with labelled connections. Cards display text, paths and URLs. Original styling and media remain in the definition.');
    host.insertBefore(board,details);host.insertBefore(list,details);
  } catch {
    appendText('p','This definition could not be previewed within the supported format and size limits.');
    details.open=true;
  }
}
