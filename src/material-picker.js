const $=id=>document.getElementById(id)
export function materialPicker(library,title,choose){
 const root=$('shaderPicker'),button=$('pickMaterial'),menu=$('shaderMenu')
 const field=$('shaderSearch'),list=$('shaderOptions')
 let current,items=[],index=-1
 function close(focus=false){
  menu.hidden=true
  button.setAttribute('aria-expanded','false')
  field.setAttribute('aria-expanded','false')
  if(focus)button.focus({preventScroll:true})
 }
 function highlight(i){
  if(!items.length)return
  index=(i+items.length)%items.length
  items.forEach((row,j)=>row.classList.toggle('highlight',j===index))
  field.setAttribute('aria-activedescendant',items[index].id)
  items[index].scrollIntoView({block:'nearest'})
 }
 function filter(){
  list.replaceChildren()
  field.removeAttribute('aria-activedescendant')
  const query=field.value.trim().toLowerCase()
  items=[]
  let selected=0
  for(const m of library){
   const name=title(m)
   if(!name.toLowerCase().includes(query))continue
   const row=document.createElement('button')
   row.type='button'
   row.id='shader-option-'+m.id
   row.role='option'
   row.tabIndex=-1
   row.title=name
   row.setAttribute('aria-selected',String(m===current))
   const dot=document.createElement('i'),text=document.createElement('span')
   dot.style.backgroundColor='#'+(m.color?.getHexString()||'888888')
   text.textContent=name
   row.append(dot,text)
   if(m===current&&!query)selected=items.length
   row.onmousedown=e=>e.preventDefault()
   row.onpointermove=()=>highlight(items.indexOf(row))
   row.onclick=()=>{close(true);if(m!==current)choose(m)}
   items.push(row)
   list.append(row)
  }
  if(!items.length)list.textContent='No matching materials'
  highlight(selected)
 }
 function open(){
  field.value=''
  const r=button.getBoundingClientRect()
  const above=r.top>innerHeight-r.bottom&&innerHeight-r.bottom<300
  menu.classList.toggle('above',above)
  list.style.maxHeight=Math.max(50,Math.min(232,(above?r.top:innerHeight-r.bottom)-62))+'px'
  menu.hidden=false
  button.setAttribute('aria-expanded','true')
  field.setAttribute('aria-expanded','true')
  filter()
  field.focus({preventScroll:true})
 }
 button.onclick=()=>menu.hidden?open():close()
 button.onkeydown=e=>{
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();open()}
 }
 root.addEventListener('keydown',e=>e.stopPropagation())
 field.oninput=filter
 field.onkeydown=e=>{
  if(e.key==='Escape')close(true)
  else if(e.key==='Tab'){close();return}
  else if(e.key==='Enter')items[index]?.click()
  else if(e.key==='ArrowDown'||e.key==='ArrowUp')highlight(index+(e.key==='ArrowDown'?1:-1))
  else return
  e.preventDefault()
 }
 window.addEventListener('pointerdown',e=>{if(!root.contains(e.target)||e.target.closest('#pinMaterial'))close()},true)
 window.addEventListener('resize',()=>close())
 window.addEventListener('blur',()=>close())
 return m=>{
  current=m
  button.disabled=!library.size
  const name=m?title(m):''
  button.querySelector('span').textContent=name||'Material'
  $('nodeName').textContent=name
  button.title=name?'Switch material · '+name:'No materials'
  if(!menu.hidden)filter()
 }
}
