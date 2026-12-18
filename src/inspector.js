import {materialPicker} from './material-picker.js'
import {hexInput} from './hex.js'
import {updateStats} from './statistics.js'
import {nodeSlider} from './node-slider.js'
import {checkPreview} from './node-preview.js'
import {addImages,graphFor,mountGraph,copyGraph} from './material-graph.js'
import {MeshStandardMaterial,DoubleSide,FrontSide,MathUtils} from 'three/webgpu'
import {editable} from './offsets.js'
const $=id=>document.getElementById(id)
const fields=$('fields')
function element(tag,text,parent=fields){
 const el=document.createElement(tag)
 if(text!=null)el.textContent=text
 parent.append(el)
 return el
}
export function inspector({refresh,nav,assets,selection}){
 let object,owner,materialTab=false,material,readers=[]
 function input(label,type,get,set,parent=fields){
  const row=element('label',label,parent)
  const field=element('input',null,row)
  field.type=type
  field.ariaLabel=label
  function update(){
   if(document.activeElement===field)return
   const value=get()
   if(type==='checkbox')field.checked=value
   else {
    const str=typeof value==='number'?String(+value.toFixed(5)):value
    if(field.value!==str){field.value=str;field.repaint?.();field.syncHex?.()}
   }
  }
  update()
  readers.push(update)
  field.oninput=()=>{
   if(type==='checkbox')set(field.checked)
   else if(type==='number'){
    if(Number.isFinite(field.valueAsNumber))set(field.valueAsNumber)
   }else set(field.value)
  }
  field.onblur=update
  field.onkeydown=e=>{
   if(e.key==='Enter')field.blur()
  }
  return field
 }
 function number(label,get,set,min=-1e9,max=1e9,step=.01,parent){
  const field=input(label,'number',get,v=>set(MathUtils.clamp(v,min,max)),parent)
  Object.assign(field,{min,max,step})
  nodeSlider(field)
  return field
 }
 function color(label,c){
  hexInput(input(label,'color',()=>'#'+c.getHexString(),v=>c.set(v)))
 }
 function slider(label,key,max=1){
  if(typeof material[key]!=='number')return
  const get=()=>material[key]
  const set=v=>{
   material[key]=v
   if(key==='opacity')material.transparent=v<1||!!material.alphaMap
   material.needsUpdate=true
  }
  number(label,get,set,0,max,.01)
 }
 function properties(){
  const o=object,t=editable(o)
  input('Visible','checkbox',()=>o.visible,v=>{o.visible=v;refresh()})
  element('h3',t===o?'Local transform':'Animation offset')
  for(const [name,key] of [['Position','position'],['Rotation · degrees','rotation'],['Scale','scale']]){
   element('div',name)
   const line=element('div')
   line.className='xyz'
   const factor=key==='rotation'?180/Math.PI:1
   for(const axis of ['x','y','z']){
    const label=axis.toUpperCase()
    const field=number(label,()=>t[key][axis]*factor,v=>{t[key][axis]=v/factor},-1e8,1e8,key==='rotation'?1:.01,line)
    field.ariaLabel=name.split(' ')[0]+' '+label
   }
  }
  if(o.isCamera){
   element('h3',o.isPerspectiveCamera?'Perspective camera':'Orthographic camera')
   function lens(label,key,min,max,step){
    number(label,()=>o[key],v=>{
     if(key==='near'&&v>=o.far||key==='far'&&v<=o.near)return
     o[key]=v
     o.updateProjectionMatrix()
    },min,max,step)
   }
   if(o.isPerspectiveCamera)lens('Vertical FOV °','fov',1,179,1)
   lens('Zoom','zoom',.001,1000,.1)
   lens('Near clip','near',.00001,1e8,.01)
   lens('Far clip','far',.001,1e10,1)
   const view=element('button','View through camera')
   view.onclick=()=>nav.use(o)
   readers.push(()=>{const text=nav.embedded===o?'Exit camera':'View through camera';if(view.textContent!==text)view.textContent=text})
  }
  if(o.isLight){
   element('h3','Light')
   color('Color',o.color)
   number('Intensity',()=>o.intensity,v=>o.intensity=v,0,1e9,.1)
  }
  if(o.geometry){
   element('h3','Geometry')
   element('p',(o.geometry.attributes.position?.count||0).toLocaleString()+' vertices')
  }
 }
 function mats(o){
  return [o.material].flat().filter(Boolean)
 }
 let activeSlot=0,pinned=false
 const chosenSlots=new WeakMap(),parts=new WeakMap(),pin=$('pinMaterial'),slots=$('materialSlots')
 // GLTFLoader represents a multi-primitive mesh as a group of sibling meshes.
 function indexPrimitives(root,associations){
  root.traverse(group=>{
   const id=associations.get(group)?.meshes
   if(id==null||group.isMesh)return
   const meshes=group.children.filter(child=>{
    const ref=associations.get(child)
    return child.isMesh&&ref?.meshes===id&&ref.primitives!=null
   })
   if(meshes.length<2)return
   parts.set(group,meshes)
   for(const mesh of meshes)parts.set(mesh,meshes)
  })
 }
 function assignments(root=object){
  const result=[]
  function append(mesh){
   if(mesh.isMesh)[mesh.material].flat().forEach((m,index)=>{if(m)result.push({mesh,index,m})})
  }
  if(parts.has(root))parts.get(root).filter(mesh=>mesh.parent).forEach(append)
  else if(root?.isMesh)append(root)
  else root?.traverse(append)
  return result
 }
 function activeMaterial(){return assignments()[activeSlot]?.m}
 function syncSlots(){
  const list=assignments()
  slots.replaceChildren()
  list.forEach(({m,mesh},i)=>{
   const suffix=mesh!==object&&!parts.has(object)&&mesh.name?' · '+mesh.name:''
   slots.add(new Option((i+1)+' · '+title(m)+suffix,String(i)))
  })
  slots.disabled=!list.length
  slots.selectedIndex=list.length?activeSlot:-1
  slots.previousElementSibling.textContent='Slot '+(slots.selectedIndex+1)+' / '+list.length
  const count=new Set(list.map(s=>s.m)).size
  slots.title=list.length?count+(count===1?' material':' materials')+' · '+slots.selectedOptions[0].textContent:'No material slots'
  pin.disabled=!material
  pin.setAttribute('aria-pressed',String(pinned))
  pin.title=pinned?'Unpin and follow the selected object':'Keep editing this material across selections'
 }
 slots.onkeydown=e=>e.stopPropagation()
 slots.onchange=()=>{
  activeSlot=slots.selectedIndex
  chosenSlots.set(object,activeSlot)
  revealMaterial=true
  selectMaterial(activeMaterial())
 }
 pin.onclick=()=>{
  pinned=!pinned
  if(!pinned&&activeMaterial())selectMaterial(activeMaterial())
  else syncSlots()
 }
 const library=new Set(),expanded=new Set()
 let removed
 function replaceSlots(o,from,to){
  if(Array.isArray(o.material))o.material=o.material.map(v=>v===from?to:v)
  else if(o.material===from)o.material=to
 }
 function removeMaterial(){
  pinned=false
  const old=material,users=[]
  for(const a of assets)a.root.traverse(o=>{if(mats(o).includes(old))users.push(o)})
  const replacement=new MeshStandardMaterial({color:0xbcbcbc,roughness:.7})
  replacement.name='Default '+replacement.id
  for(const o of users)replaceSlots(o,old,replacement)
  library.delete(old)
  if(users.length)library.add(replacement)
  removed={old,users,replacement}
  material=users.length?replacement:library.values().next().value
  draft=false
  query=''
  render()
 }
 function undoRemoval(){
  const {old,users,replacement}=removed
  for(const o of users)replaceSlots(o,replacement,old)
  let used=false
  for(const a of assets)a.root.traverse(o=>{if(mats(o).includes(replacement))used=true})
  if(!used)library.delete(replacement)
  library.add(old)
  removed=null
  material=old
  query=''
  render()
 }
 let query='',serial=1,draft=false
 const title=m=>m.name||'Material '+m.id
 function selectMaterial(m){
  material=m
  draft=!assignments().some(s=>s.m===m)&&![...targets()].some(o=>mats(o).includes(m))
  query=''
  render()
 }
 const syncPicker=materialPicker(library,title,selectMaterial)
 function targets(){
  const meshes=new Set()
  for(const root of selection)root.traverse(o=>{if(o.isMesh)meshes.add(o)})
  return meshes
 }
 function create(){
  material=new MeshStandardMaterial({roughness:.5})
  material.userData.viewerCreated=true
  do{material.name='PBR '+String(serial++).padStart(2,'0')}while([...library].some(m=>m.name===material.name))
  library.add(material)
  materialTab=true
  draft=true
  query=''
  render()
 }
 function assign(){
  if(!material)return
  // Each selected root has its own slot. A glTF primitive can be a sibling
  // of the clicked mesh, so resolve the same entry the dropdown displays.
  for(const root of selection){
   const slot=assignments(root)[chosenSlots.get(root)??0]
   if(!slot||slot.m===material)continue
   const {mesh,index}=slot
   if(Array.isArray(mesh.material)){
    const copy=mesh.material.slice()
    copy[index]=material
    mesh.material=copy
   }else mesh.material=material
  }
  draft=false
  render()
 }
 function materials(){
  const search=element('input')
  search.type='search'
  search.className='search'
  search.placeholder='Search materials…'
  search.ariaLabel='Search materials'
  search.value=query
  const menu=element('div')
  menu.className='materialTree'
  menu.ariaLabel='Material slot'
  menu.setAttribute('role','tree')
  const usage=new Map([...library].map(m=>[m,[]]))
  for(const a of assets)a.root.traverse(o=>{
   for(const m of new Set(mats(o)))usage.get(m)?.push([a,o])
  })
  function filter(){
   const list=[...library].filter(m=>title(m).toLowerCase().includes(query.trim().toLowerCase()))
   menu.replaceChildren()
   if(!list.length)element('p','No materials found',menu)
   for(const m of list){
    const users=usage.get(m)
    const row=element('div',null,menu)
    row.className='matRow'+(m===material?' sel':'')
    row.setAttribute('role','treeitem')
    row.setAttribute('aria-selected',m===material)
    row.tabIndex=0
    const arrow=element('button',expanded.has(m)?'▾':'▸',row)
    arrow.ariaLabel='Show users of '+title(m)
    arrow.disabled=!users.length
    arrow.onclick=e=>{e.stopPropagation();if(expanded.has(m))expanded.delete(m);else expanded.add(m);filter()}
    const dot=element('i',null,row)
    dot.style.backgroundColor='#'+(m.color?.getHexString()||'888888')
    const name=element('span',title(m),row)
    name.title=title(m)
    element('em',users.length,row)
    row.onclick=()=>selectMaterial(m)
    row.onkeydown=e=>{if(e.key==='Enter'&&e.target===row)row.click()}
    if(expanded.has(m))for(const [a,o] of users){
     const child=element('div',a.name+' / '+(o.name||o.type+' '+o.id),menu)
     child.className='matUser'
     child.title=child.textContent
    }
   }
   const current=menu.querySelector('.sel')
   if(current)menu.scrollTop=Math.max(0,current.offsetTop-45)
  }
  filter()
  search.oninput=()=>{query=search.value;filter()}
  search.onkeydown=e=>{if(e.key==='Enter')menu.querySelector('.matRow')?.click()}
  if(removed)element('button','Undo removal · '+title(removed.old)).onclick=undoRemoval
  const actions=element('div')
  actions.className='actions'
  element('button','＋ Add material',actions).onclick=create
  const apply=element('button','Apply material',actions)
  apply.title=$('useNode').title
  apply.disabled=!material||!targets().size
  apply.onclick=assign
  if(!material){element('p','Create a PBR material or select a mesh.');return}
  const m=material
  const remove=element('button','Remove material')
  remove.className='removeMat'
  remove.onclick=removeMaterial
  remove.title='Meshes using this material will receive a neutral default.'
  const name=input('Name','text',()=>title(m),v=>{m.name=v;filter();syncPicker(m);syncSlots()})
  name.onchange=()=>{m.name=m.name.trim()||'Material '+m.id;filter();syncPicker(m);syncSlots()}
  element('p',targets().size+' selected meshes · Shift-click to select more')
  const users=[]
  for(const a of assets)a.root.traverse(o=>{if(mats(o).includes(m))users.push(o)})
  element('p',m.type.replace(/^Mesh|Material$/g,'')+' · '+users.length+(users.length===1?' object':' objects share these edits'))
  if(users.length>1&&[...targets()].some(o=>mats(o).includes(m))){
   element('button','Make unique to selection').onclick=()=>{
    const copy=m.clone()
    copy.name=(m.name||'Material')+' copy'
    for(const o of targets()){
     if(Array.isArray(o.material))o.material=o.material.map(v=>v===m?copy:v)
     else if(o.material===m)o.material=copy
    }
    copyGraph(m,copy)
    library.add(copy)
    material=copy
    render()
   }
  }
  element('h3','Surface')
  if(m.color)color('Base color',m.color)
  slider('Roughness','roughness')
  slider('Metallic','metalness')
  slider('Opacity','opacity')
  if(m.emissive){
   element('h3','Emission')
   color('Emissive color',m.emissive)
   number('Intensity',()=>m.emissiveIntensity,v=>m.emissiveIntensity=v,0,1e5,.1)
  }
  if(m.isMeshPhysicalMaterial){
   element('h3','Physical')
   slider('Clearcoat','clearcoat')
   slider('Transmission','transmission')
   number('IOR',()=>m.ior,v=>m.ior=v,1,2.333,.01)
  }
  element('h3','Options')
  input('Double sided','checkbox',()=>m.side===DoubleSide,v=>{m.side=v?DoubleSide:FrontSide;m.needsUpdate=true})
  const maps=Object.entries(m).filter(([,v])=>v?.isTexture)
  if(maps.length){
   element('h3','Linked textures')
   for(const [key,map] of maps)element('p',key+' · '+(map.name||'Embedded')+'  '+(map.image?.width||'')+' × '+(map.image?.height||''))
  }
 }
 let revealMaterial=false
 function node(){
  const graph=$('graph'),m=material
  checkPreview($('nodes').open?m:null)
  if(graph.dataset.material!==String(m?.id)){
   revealMaterial=true
   graph.dataset.material=String(m?.id)
   $('workspace').scrollTo(0,0)
  }
  graph.replaceChildren()
  graph.style.width=graph.style.height=''
  for(const btn of document.querySelectorAll('[data-add]'))btn.disabled=!m?.isMeshStandardMaterial
  syncPicker(m)
  syncSlots()
  $('useNode').title=selection.size>1?'Replace the active slot on each selected object':'Replace slot '+(activeSlot+1)
  $('useNode').disabled=!m||!targets().size
  $('nodeHint').textContent=draft&&!pinned?'Apply to preview on selection':''
  if(!$('nodes').open)return
  if(!m||!m.isMeshStandardMaterial){
   element('p',m?'Unlit material. Add a PBR material to begin.':'Choose or add a material.',graph)
   return
  }
  const box=element('section',null,graph)
  box.className='block'
  element('b','PBR Material',box)
  function channel(label,key){
   if(m[key]===undefined)return
   const rgb=m[key]?.isColor
   const row=element('label',null,box)
   row.dataset.key=key
   element('span',label,row)
   const swatch=element('input',null,row)
   swatch.type='color'
   swatch.ariaLabel='Node '+label+(rgb?'':' color')
   const value=rgb?null:element('input',null,row)
   function set(n){
    m[key]=MathUtils.clamp(n,0,1)
    if(key==='opacity')m.transparent=m.opacity<1
    m.needsUpdate=true
   }
   if(value){
    Object.assign(value,{type:'number',step:.01,min:0,max:1,ariaLabel:'Node '+label})
    value.oninput=()=>{if(Number.isFinite(value.valueAsNumber))set(value.valueAsNumber)}
    swatch.title='Grayscale factor · black 0 to white 1'
   }
   swatch.oninput=()=>{
    if(rgb)m[key].set(swatch.value)
    else{
     const [r,g,b]=swatch.value.slice(1).match(/../g).map(s=>parseInt(s,16))
     set((.2126*r+.7152*g+.0722*b)/255)
    }
   }
   const read=()=>{
    const hex=rgb?m[key].getHexString():Math.round(MathUtils.clamp(m[key],0,1)*255).toString(16).padStart(2,'0').repeat(3)
    if(swatch.value!=='#'+hex){swatch.value='#'+hex;swatch.syncHex?.()}
    if(row.style.getPropertyValue('--port')!=='#'+hex)row.style.setProperty('--port','#'+hex)
    if(value&&document.activeElement!==value&&value.value!==String(+m[key].toFixed(4))){value.value=+m[key].toFixed(4);value.repaint?.()}
   }
   readers.push(read)
   read()
  }
  channel('Base color','color')
  channel('Metallic','metalness')
  channel('Roughness','roughness')
  channel('Opacity','opacity')
  channel('Emission','emissive')
  channel('Clearcoat','clearcoat')
  channel('Transmission','transmission')
  for(const [key,label] of [['normal','Normal'],['ao','Occlusion']]){
   const row=element('label',null,box)
   row.dataset.key=key
   element('span',label,row)
   element('em',m[key+'Map']?'Linked':'Map',row)
  }
  mountGraph(m,box,library,render)
  if(revealMaterial){
   revealMaterial=false
   const view=$('workspace').getBoundingClientRect(),surface=box.getBoundingClientRect()
   if(surface.left<view.left||surface.right>view.right||surface.top<view.top||surface.bottom>view.bottom){
    $('frameNodes').click()
   }
  }
 }
 $('newNode').onclick=create
 $('useNode').onclick=assign
 $('nodes').ontoggle=()=>{if($('nodes').open)materialTab=true;render()}
 $('nodes').addEventListener('keydown',e=>e.stopPropagation())
 function render(){
  updateStats(assets)
  readers=[]
  fields.replaceChildren()
  $('properties').classList.toggle('on',!materialTab)
  $('materials').classList.toggle('on',materialTab)
  node()
  if(!object&&materialTab){materials();return}
  if(!object){element('p','Select an object in the viewport or outliner.').className='empty';return}
  element('h2',object===owner.root?owner.name:object.name||object.type+' '+object.id)
  element('p',object.type)
  if(materialTab)materials()
  else properties()
 }
 $('properties').onclick=()=>{materialTab=false;render()}
 $('materials').onclick=()=>{materialTab=true;render()}
 $('inspector').addEventListener('keydown',e=>e.stopPropagation())
 render()
 return {
  indexPrimitives,
  historyState(){return {library:[...library],material,removed,draft,object,activeSlot}},
  restoreHistory(state,libraryChanged){
   if(libraryChanged){
    library.clear()
    for(const m of state.library)library.add(m)
    removed=state.removed
    query=''
   }
   const current=state.object!==object||state.activeSlot!==activeSlot?activeMaterial():null
   if(pinned&&!library.has(material))pinned=false
   if(pinned)draft=![...targets()].some(mesh=>mats(mesh).includes(material))
   else if(current){
    material=current
    draft=false
   }else if(libraryChanged||state.material&&library.has(state.material)){
    material=state.material
    draft=state.draft
   }
   refresh()
   render()
  },
  async importImages(files){
   const target=material
   if(!target?.isMeshStandardMaterial)return 'Choose a PBR material before dropping images.'
   try{await addImages(target,files)}catch{return 'Could not load the dropped texture images.'}
   if(material===target){
    $('nodes').open=true
    materialTab=true
    render()
    $('frameNodes').click()
   }
   return ''
  },
  collect(a){
   a.root.traverse(o=>{if(o.isMesh)for(const m of mats(o)){library.add(m);graphFor(m)}})
   if(!material)material=library.values().next().value
   render()
  },
  show(o,a,slot){
   revealMaterial=true
   object=o
   owner=a
   const list=assignments()
   const index=list.findIndex(s=>s.mesh===o&&s.index===(slot??0))
   const remembered=chosenSlots.get(o)
   activeSlot=slot!=null&&index>=0?index:list[remembered]?remembered:
    index>=0?index:Math.max(0,list.findIndex(s=>s.m===material))
   if(o)chosenSlots.set(o,activeSlot)
   if(o?.isCamera||o?.isLight)materialTab=false
   const current=list[activeSlot]?.m
   if(pinned)draft=![...targets()].some(mesh=>mats(mesh).includes(material))
   else if(current){
    material=current
    draft=false
   }
   query=''
   render()
  },
  update(){
   for(const read of readers)read()
   const sphere=$('pickMaterial').firstElementChild
   const tint=material?.color?.getHexString()||'888888'
   if(sphere.dataset.color!==tint){sphere.dataset.color=tint;sphere.style.backgroundColor='#'+tint}
   const dot=fields.querySelector('.matRow.sel i')
   if(dot&&material?.color){
    const color=material.color.getHexString()
    if(dot.dataset.color!==color){dot.dataset.color=color;dot.style.backgroundColor='#'+color}
   }
  }
 }
}
