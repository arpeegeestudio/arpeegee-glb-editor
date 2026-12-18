const workspace=document.getElementById('workspace')
let popup
export function closeMenu(focus=false){
 if(!popup)return
 popup.remove()
 popup=null
 if(focus)workspace.focus({preventScroll:true})
}
window.addEventListener('pointerdown',e=>{if(popup&&!popup.contains(e.target))closeMenu()},true)
window.addEventListener('blur',()=>closeMenu())
window.addEventListener('resize',()=>closeMenu())
workspace.closest('details').addEventListener('toggle',()=>closeMenu())

export function openMenu(mouse,zoom,add,choices){
 closeMenu()
 const rect=document.getElementById('graph').getBoundingClientRect()
 const point={x:(mouse.x-rect.left)/zoom,y:(mouse.y-rect.top)/zoom}
 const menu=popup=document.createElement('div')
 menu.id='nodeMenu'
 menu.innerHTML='<input type="search" aria-label="Search nodes" placeholder="Search nodes…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="nodeChoices"><div id="nodeChoices" role="listbox"></div>'
 document.body.append(menu)
 const field=menu.firstChild,list=menu.lastChild
 const aliases={range:'map range remap clamp',math:'add subtract multiply divide power minimum maximum clamp',combine:'combine channels merge rgb',separate:'separate channels split rgb',image:'image bitmap',colour:'color rgb',noise:'perlin ridged voronoi',uv:'coordinates triplanar',transform:'mapping scale rotate offset',ramp:'color ramp gradient',mix:'blend',blend:'preset'}
 const entries=choices||Array.from(document.querySelectorAll('#nodeBar [data-add]'),btn=>({
  type:btn.dataset.add,label:btn.textContent.replace('＋','').trim()
 }))
 let index=0,items=[]
 function highlight(i){
  if(!items.length)return
  index=(i+items.length)%items.length
  items.forEach((b,j)=>b.setAttribute('aria-selected',j===index))
  field.setAttribute('aria-activedescendant',items[index].id)
  items[index].scrollIntoView({block:'nearest'})
 }
 function filter(){
  const words=field.value.trim().toLowerCase().split(/\s+/)
  list.replaceChildren()
  field.removeAttribute('aria-activedescendant')
  items=[]
  for(const {type,label,socket} of entries){
   if(!words.every(w=>(label+' '+aliases[type]).toLowerCase().includes(w)))continue
   const b=document.createElement('button')
   b.id='choice-'+type+(socket?'-'+socket:'')
   b.role='option'
   b.tabIndex=-1
   b.textContent=label+(type==='blend'?'  ·  Preset':'')
   b.onpointermove=()=>highlight(items.indexOf(b))
   b.onmousedown=e=>e.preventDefault()
   b.onclick=()=>{closeMenu(true);add(type,point,socket)}
   items.push(b)
   list.append(b)
  }
  if(!items.length)list.textContent='No matching nodes'
  highlight(0)
 }
 field.oninput=filter
 field.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Escape'||e.key==='Tab')closeMenu(true)
  else if(e.key==='ArrowDown'||e.key==='ArrowUp')highlight(index+(e.key==='ArrowDown'?1:-1))
  else if(e.key==='Enter')items[index]?.click()
  else return
  e.preventDefault()
 }
 filter()
 menu.style.left=Math.max(6,Math.min(mouse.x-10,innerWidth-menu.offsetWidth-6))+'px'
 menu.style.top=Math.max(6,Math.min(mouse.y-15,innerHeight-menu.offsetHeight-6))+'px'
 field.focus({preventScroll:true})
}
