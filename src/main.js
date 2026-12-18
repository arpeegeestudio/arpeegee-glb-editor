import {updateStats} from './statistics.js'
import './shortcuts.js'
import './history-events.js'
import {history} from './history.js'
import './panels.js'
import {inspector} from './inspector.js'
import {remember,save} from './export.js'
import {prepare,editable,listed} from './offsets.js'
import * as T from 'three/webgpu'
import {pass,uniform,mix,vec4} from 'three/tsl'
import {outline} from 'three/addons/tsl/display/OutlineNode.js'
import {TransformControls} from 'three/addons/controls/TransformControls.js'
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js'
import {readModel} from './loader.js'
import {animate,timeline,tick} from './timeline.js'
import {navigation} from './navigation.js'

const $=id=>document.getElementById(id)
const canvas=document.querySelector('canvas')
const scene=new T.Scene(),assets=[],owners=new Map(),folded=new Set()
const renderer=new T.WebGPURenderer({canvas,antialias:true,forceWebGL:location.search.includes('webgl')})
renderer.toneMapping=T.ACESFilmicToneMapping
scene.background=new T.Color(0x282b30)
const grid=new T.GridHelper(200,200,0x535961,0x40444b)
grid.material.transparent=true
grid.material.opacity=.6
scene.add(grid)
for(const [x,z,c] of [[100,0,0xbe5457],[0,100,0x519667]]){
  grid.add(new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(-x,.001,-z),new T.Vector3(x,.001,z)]),new T.LineBasicMaterial({color:c})))
}
let selected,dragged,pipeline,edges,base,outlined=[],camera
const nav=navigation({canvas,assets,renderer,grid,getSelection:()=>selected,select,changeCamera})
const gizmo=new TransformControls(nav.camera,canvas)
gizmo.setSize(.78)
scene.add(gizmo.getHelper())
nav.bind(gizmo)
const selection=new Set()
const panel=inspector({assets,nav,selection,refresh(){sync();tree()}})
const checkpoint=history({assets,panel,nav,restoreScene})
function restoreScene(order){
 for(const a of assets)if(!order.includes(a))scene.remove(a.root)
 for(const a of order)if(!assets.includes(a))scene.add(a.root)
 assets.splice(0,assets.length,...order)
 if(nav.embedded&&!assets.includes(owners.get(nav.embedded)))nav.use(null)
 if(selected&&!assets.includes(owners.get(selected)))select(null)
 for(const o of selection)if(!assets.includes(owners.get(o)))selection.delete(o)
 $('export').disabled=saving||!assets.length
 $('empty').hidden=$('note').hidden=!!assets.length
 timeline(assets)
}
window.addEventListener('viewer-image-loaded',checkpoint)
$('bake').onchange=()=>$('resolution').disabled=!$('bake').checked
$('ktx').onchange=()=>{
 const full=$('resolution').querySelector('[value="4096"]')
 full.disabled=$('ktx').checked
 if(full.disabled&&full.selected)$('resolution').value='2048'
}
let saving=false
$('export').onclick=async()=>{
 if(!assets.length||saving)return
 saving=true
 $('export').disabled=true
 $('status').textContent='Exporting GLB…'
 try{
  await save(assets.slice(),renderer,{
   size:$('bake').checked?Number($('resolution').value):0,
   ktx:$('ktx').checked,draco:$('draco').checked
  },message=>$('status').textContent=message)
  $('status').textContent=''
 }catch(e){
  console.error(e)
  $('status').textContent='Export failed · '+e.message
 }finally{
  saving=false
  $('export').disabled=!assets.length
 }
}
function changeCamera(next){
  camera=next
  gizmo.camera=next
  pipeline?.dispose()
  edges?.dispose()
  base?.dispose()
  outlined=selected?[selected]:[]
  pipeline=new T.RenderPipeline(renderer)
  base=pass(scene,camera)
  edges=outline(scene,camera,{selectedObjects:outlined,edgeThickness:uniform(1.3)})
  const weight=edges.visibleEdge.mul(4).add(edges.hiddenEdge.mul(1.3)).clamp()
  pipeline.outputNode=mix(base,vec4(uniform(new T.Color(0xffaf52)),1),weight)
  sync()
  tree()
}
const paths={
 folder:'M2 5h7l2 3h11v12H2z',
 mesh:'M12 2 2 7v10l10 5 10-5V7z M2 7l10 5 10-5 M12 12v10',
 camera:'M2 6h13v12H2z M15 10l7-4v12l-7-4',
 eye:'M2 12Q12 -2 22 12Q12 26 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 hidden:'M2 12Q12 -2 22 12Q12 26 2 12Z M3 3l18 18',
 open:'M6 9l6 6 6-6',closed:'M9 6l6 6-6 6',
 bone:'M5 18L18 5M3 16l5 5M16 3l5 5',node:'M12 3v18M3 12h18'
}
function icon(key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 24 24')
 svg.innerHTML='<path d="'+paths[key]+'"/>'
 return svg
}
function button(key,title,action){
 const el=document.createElement('button')
 el.append(icon(key))
 el.title=title
 el.ariaLabel=title
 el.onclick=e=>{e.stopPropagation();action()}
 return el
}
function visible(o){
 for(;o;o=o.parent)if(!o.visible)return false
 return true
}
function sync(){
 if(selected&&visible(selected)&&selected!==nav.embedded)gizmo.attach(editable(selected))
 else gizmo.detach()
 outlined.splice(0,outlined.length,...[...selection].filter(visible))
}
function select(o,extend=false,slot){
 const clicked=o
 if(!extend||!o)selection.clear()
 if(o){
  if(selection.has(o))selection.delete(o)
  else selection.add(o)
 }
 o=[...selection].at(-1)
 selected=o
 panel.show(o,owners.get(o),o===clicked?slot:undefined)
 for(let parent=o?.parent;parent;parent=parent.parent)folded.delete(parent)
 sync()
 tree()
 $('tree').querySelector('.sel')?.scrollIntoView({block:'nearest'})
 if(o)timeline(assets,owners.get(o))
}
window.addEventListener('keydown',e=>{
 if(!['Delete','Backspace'].includes(e.key)||e.repeat||e.defaultPrevented||e.isComposing)return
 if(e.ctrlKey||e.altKey||e.metaKey||nav.editing||!selection.size||saving)return
 if(e.target!==document.body&&e.target!==canvas&&!e.target.closest('#tree'))return
 if($('shaderDock').matches(':hover')||$('workspace').dataset.gesture||!$('help').hidden)return
 e.preventDefault()
 const picked=[...selection],before=assets.slice(),removed=new Set(),branches=[]
 for(const o of picked){
  let parent=o.parent
  while(parent&&!selection.has(parent))parent=parent.parent
  if(parent)continue
  o.traverse(child=>removed.add(child))
  if(owners.get(o).root===o)continue
  // Animated nodes have a pivot wrapper in the rendered hierarchy.
  const node=editable(o),host=node.parent
  branches.push({node,host,index:host.children.indexOf(node),o,row:listed(host).indexOf(o)})
 }
 let inUse=false
 for(const a of assets)a.root.traverse(o=>{
  if(!removed.has(o)&&o.skeleton?.bones.some(b=>removed.has(b)))inUse=true
 })
 if(inUse){
  $('status').textContent='These bones are used by a remaining mesh. Select the skinned mesh too to delete the rig.'
  return
 }
 const after=before.filter(a=>!removed.has(a.root))
 const cam=nav.embedded
 $('status').textContent=''
 checkpoint.perform(forward=>{
  selection.clear()
  selected=null
  if(forward){
   if(removed.has(nav.embedded))nav.use(null)
   for(const {node,host,o} of branches){
    host.remove(node)
    const rows=listed(host)
    if(rows!==host.children)rows.splice(rows.indexOf(o),1)
   }
  }else{
   // The logical and render orders can differ after animation setup.
   for(const {node,host,index} of branches.slice().sort((a,b)=>a.index-b.index)){
    host.add(node)
    host.children.pop()
    host.children.splice(index,0,node)
   }
   for(const {host,o,row} of branches.slice().sort((a,b)=>a.row-b.row)){
    const rows=listed(host)
    if(rows!==host.children)rows.splice(row,0,o)
   }
   if(removed.has(cam)&&nav.embedded!==cam)nav.use(cam)
  }
  restoreScene(forward?after:before)
  if(forward)select(null)
  else{
   for(const o of picked.slice(0,-1))selection.add(o)
   select(picked.at(-1),true)
  }
 })
})
$('treeSearch').oninput=tree
function tree(){
 updateStats(assets)
 const query=$('treeSearch').value.toLowerCase().trim()
 const matches=new Set()
 function scan(o,label){
  const hit=label.toLowerCase().includes(query)
  for(const c of listed(o))scan(c,c.name||c.type+' '+c.id)
  if(hit||listed(o).some(c=>matches.has(c)))matches.add(o)
 }
 if(query)for(const a of assets)scan(a.root,a.name)
 const frag=document.createDocumentFragment()
 function row(o,depth,a){
  if(query&&!matches.has(o))return
  const folder=depth===0
  const el=document.createElement('div')
  el.className='row'+(folder?' folder':'')+(selection.has(o)?' sel':'')+(!visible(o)?' dim':'')
  el.style.paddingLeft=4+depth*13+'px'
  const toggle=()=>{if(folded.has(o))folded.delete(o);else folded.add(o);tree()}
  const arrow=button(!query&&folded.has(o)?'closed':'open','Expand / collapse',toggle)
  if(!listed(o).length)arrow.style.visibility='hidden'
  el.append(arrow,icon(folder?'folder':o.isMesh?'mesh':o.isBone?'bone':o.isCamera?'camera':'node'))
  const name=document.createElement('span')
  name.textContent=folder?a.name:o.name||o.type+' '+o.id
  el.title=name.textContent
  el.append(name)
  el.onclick=e=>select(o,e.shiftKey)
  if(o.isCamera){
    const cam=button('camera','View through camera',()=>{nav.use(o);sync()})
    cam.classList.toggle('on',nav.embedded===o)
    el.append(cam)
  }
  el.append(button(o.visible?'eye':'hidden',o.visible?'Hide':'Show',()=>{o.visible=!o.visible;sync();tree()}))
  if(folder){
    el.draggable=true
    el.ondragstart=e=>{dragged=a;e.dataTransfer.setData('text/plain',a.name);e.dataTransfer.effectAllowed='move'}
    el.ondragend=()=>{dragged=null;tree()}
  }
  el.ondragover=e=>{if(dragged){e.preventDefault();el.classList.add('target')}}
  el.ondragleave=()=>el.classList.remove('target')
  el.ondrop=e=>{
    if(!dragged)return
    e.preventDefault()
    const to=assets.indexOf(a)
    assets.splice(assets.indexOf(dragged),1)
    assets.splice(to,0,dragged)
    dragged=null
    tree()
    timeline(assets)
  }
  frag.append(el)
  if(query||!folded.has(o))for(const child of listed(o))row(child,depth+1,a)
 }
 for(const a of assets)row(a.root,0,a)
 if(query&&!matches.size)frag.append(Object.assign(document.createElement('p'),{textContent:'No objects found'}))
 $('tree').replaceChildren(frag)
}
async function add(files){
 if(files.length&&files.every(f=>/\.(png|jpe?g|webp)$/i.test(f.name))){
  $('status').textContent=await panel.importImages(files)
  return
 }
 const roots=files.filter(f=>/\.gl(b|tf)$/i.test(f.name)),errors=[]
 if(!roots.length)errors.push('Choose a GLB or glTF file.')
 let focus
 for(const file of roots){
  $('status').textContent='Opening '+file.name+'…'
  try{
   const {gltf,missing}=await readModel(renderer,file,files)
   const root=gltf.scene
   const a={root,name:file.name,clips:gltf.animations}
   panel.indexPrimitives(root,gltf.parser.associations)
   prepare(root,a.clips)
   remember(a)
   animate(a)
   assets.push(a)
   panel.collect(a)
   scene.add(root)
   root.traverse(o=>{owners.set(o,a);if(listed(o).length)folded.add(o)})
   if(a.mixer&&!focus)focus=a
   if(missing.length)errors.push(file.name+' · Missing or ambiguous textures: '+missing.join(', '))
  }catch(e){console.error(e);errors.push(file.name+' · '+e.message)}
 }
 $('export').disabled=saving||!assets.length
 $('empty').hidden=$('note').hidden=!!assets.length
 $('status').textContent=errors.join(' · ')
 tree()
 timeline(assets,focus,true)
 if(assets.length)nav.frame()
}
async function start(){
 await renderer.init()
 $('api').textContent=renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2'
 const room=new RoomEnvironment(),pmrem=new T.PMREMGenerator(renderer)
 scene.environment=pmrem.fromScene(room,.04).texture
 room.dispose()
 pmrem.dispose()
 scene.add(new T.HemisphereLight(0xfff8ef,0x8992aa,.8))
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.5))
 nav.init()
 let last=performance.now()
 renderer.setAnimationLoop(now=>{
  const dt=Math.max(0,Math.min((now-last)/1000,.1))
  last=now
  for(const a of assets)tick(a,dt)
  panel.update()
  if(selected&&visible(selected)&&selected!==nav.embedded)pipeline.render()
  else renderer.render(scene,camera)
 })
}
let queue=start().catch(e=>{$('status').textContent=e.message;console.error(e)})
window.viewerDrop.load=files=>{queue=queue.then(()=>add(files)).then(checkpoint).catch(e=>{$('status').textContent=e.message;console.error(e)})}
if(window.viewerDrop.pending){window.viewerDrop.load(window.viewerDrop.pending);window.viewerDrop.pending=null}
$('helpBtn').onclick=()=>$('help').hidden=!$('help').hidden
