// Keep the original nodes and form state when a reference sheet changes size.
const readingLayouts=new WeakMap();
export function readingPages(host,limit){
  if(!host)return;
  const old=readingLayouts.get(host);
  const index=Number(old?.controls.dataset.page)||0;
  if(old){
    for(const [node,children] of old.groups.reverse())node.replaceChildren(...children);
    host.replaceChildren(...old.contents);
    readingLayouts.delete(host);
  }
  if(host.getBoundingClientRect().height<=limit+1)return;
  const contents=[...host.childNodes],groups=[];
  const controls=document.createElement('nav');
  controls.className='pageControls';
  controls.setAttribute('aria-label','Reading pages');
  controls.innerHTML='<button type="button" class="small quiet">Previous</button><span aria-live="polite"></span><button type="button" class="small quiet">Next</button>';
  host.replaceChildren(controls);
  readingLayouts.set(host,{contents,groups,controls});
  const pages=[];
  function newPage(){
    const page=document.createElement('div');
    page.className='readingPage';controls.before(page);pages.push(page);return page;
  }
  let page=newPage();
  const style=getComputedStyle(host);
  const available=Math.max(48,limit-controls.offsetHeight-16-parseFloat(style.paddingBlockStart)-parseFloat(style.paddingBlockEnd));
  function placeParagraph(node){
    let part=node.cloneNode(false);
    page.append(part);
    for(const word of node.textContent.trim().split(/\s+/)){
      const before=part.textContent;
      part.textContent=before?before+' '+word:word;
      if(page.offsetHeight<=available||!before)continue;
      part.textContent=before;
      page=newPage();part=node.cloneNode(false);part.textContent=word;page.append(part);
    }
  }
  function place(node){
    page.append(node);
    if(page.offsetHeight<=available+1)return;
    if(page.children.length>1){page=newPage();page.append(node);}
    if(page.offsetHeight<=available+1)return;
    if(node.matches('p')){
      node.remove();placeParagraph(node);return;
    }
    if(node.matches('details[open]')){
      const children=[...node.childNodes],body=[...node.children].filter(el=>el.tagName!=='SUMMARY');
      groups.push([node,children]);
      body.forEach(el=>el.remove());body.forEach(place);return;
    }
    if(node.matches('table')&&node.tBodies[0]?.rows.length>1){
      node.remove();
      for(const row of node.tBodies[0].rows){
        const table=node.cloneNode(false);
        if(node.tHead)table.append(node.tHead.cloneNode(true));
        table.createTBody().append(row.cloneNode(true));place(table);
      }
      return;
    }
    if(node.matches('.stack,.keyList,.deckRows,.reader,.offer,.panel,.orderForecast,.actions,ol,ul,.buttons2,.choiceGrid')&&node.children.length>1){
      const children=[...node.childNodes],pieces=[...node.children];
      groups.push([node,children]);node.remove();pieces.forEach(place);
    }
  }
  contents.filter(node=>node.nodeType===1).forEach(place);
  function select(i){
    controls.dataset.page=i;
    pages.forEach((p,n)=>{p.hidden=n!==i;});
    controls.children[0].disabled=i===0;controls.children[2].disabled=i===pages.length-1;
    controls.children[1].textContent=(i+1)+' / '+pages.length;
  }
  controls.children[0].onclick=()=>select(Math.max(0,Number(controls.dataset.page)-1));
  controls.children[2].onclick=()=>select(Math.min(pages.length-1,Number(controls.dataset.page)+1));
  select(Math.min(index,pages.length-1));
}
