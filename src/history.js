import {onCommit} from './history-events.js'
import {editable,listed} from './offsets.js'
import {graphFor,compile} from './material-graph.js'
import {adjust} from './blend.js'
import {checkPreview} from './node-preview.js'

const same=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]))
const sameRecord=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.is(a[k],b[k]))
const properties=['name','roughness','metalness','opacity','transparent','emissiveIntensity','clearcoat','transmission','ior','side']
function graphState(m){
 const g=graphFor(m)
 const nodes=[g.surface,...g.nodes].map(node=>{
  const {generated,...data}=node
  return {node,data}
 })
 return {nodes,links:{...g.links},selection:[...g.selection||[]]}
}
function sameGraph(a,b){
 return sameRecord(a.links,b.links)&&a.nodes.length===b.nodes.length&&a.nodes.every(({node,data},i)=>
  b.nodes[i].node===node&&sameRecord(data,b.nodes[i].data))
}
function restoreGraph(m,state){
 const g=graphFor(m)
 g.nodes=state.nodes.slice(1).map(item=>item.node)
 g.links={...state.links}
 g.selection=new Set(state.selection)
 for(const {node,data} of state.nodes){
  for(const key of Object.keys(node))if(!(key in data))delete node[key]
  Object.assign(node,data)
  if(node.type==='mix'||node.type==='ramp')adjust(node)
 }
 compile(m,g)
}
function materialState(m){
 return [...properties.map(k=>m[k]),...m.color?.toArray()||[],...m.emissive?.toArray()||[]]
}
function restoreMaterial(m,values){
 properties.forEach((key,i)=>{if(values[i]!==undefined)m[key]=values[i]})
 m.color?.fromArray(values,properties.length)
 m.emissive?.fromArray(values,properties.length+3)
 m.needsUpdate=true
}
function objectState(o){
 const t=editable(o)
 return [o.visible,o.material,...t.position.toArray(),...t.quaternion.toArray(),...t.scale.toArray(),
  o.fov,o.zoom,o.near,o.far,o.intensity,...o.color?.toArray()||[]]
}
function restoreObject(o,v){
 const t=editable(o)
 o.visible=v[0]
 if(v[1])o.material=v[1]
 t.position.fromArray(v,2)
 t.quaternion.fromArray(v,5)
 t.scale.fromArray(v,9)
 if(o.isCamera){
  if(o.isPerspectiveCamera)o.fov=v[12]
  o.zoom=v[13];o.near=v[14];o.far=v[15]
  o.updateProjectionMatrix()
 }
 if(o.isLight){o.intensity=v[16];o.color.fromArray(v,17)}
}

// Keep only changed records in the stack. Mesh buffers, textures, animation
// clips and shader resources are never serialized or copied into history.
export function history({assets,panel,nav,restoreScene}){
 const undo=[],redo=[]
 const workspace=document.getElementById('workspace')
 let restoring=false
 function capture(){
  const state=panel.historyState()
  const objects=new Map(),materials=new Map(),graphs=new Map()
  function visit(o){
   objects.set(o,objectState(o))
   for(const c of listed(o))visit(c)
  }
  for(const a of assets)visit(a.root)
  for(const m of state.library){
   materials.set(m,materialState(m))
   graphs.set(m,graphState(m))
  }
  return {assets:assets.slice(),state,objects,materials,graphs}
 }
 let previous=capture()
 function checkpoint(){
  if(restoring||nav.editing||workspace.classList.contains('moving')||workspace.dataset.gesture)return
  const next=capture(),steps=[]
  function diff(a,b,equal,apply){
   for(const [item,after] of b){
    const before=a.get(item)
    if(before&&!equal(before,after))steps.push(forward=>apply(item,forward?after:before))
   }
  }
  const old=previous.state,now=next.state
  const library=!same(old.library,now.library)||old.removed!==now.removed
  const order=previous.assets
  if(!same(order,next.assets)){
   const current=next.assets
   steps.push(forward=>restoreScene(forward?current:order))
  }
  diff(previous.objects,next.objects,same,restoreObject)
  diff(previous.graphs,next.graphs,sameGraph,restoreGraph)
  diff(previous.materials,next.materials,same,restoreMaterial)
  previous=next
  if(!steps.length&&!library)return
  undo.push(forward=>{
   for(const apply of steps)apply(forward)
   panel.restoreHistory(forward?now:old,library)
  })
  if(undo.length>80)undo.shift()
  redo.length=0
 }
 function run(forward){
  if(nav.editing||workspace.classList.contains('moving')||workspace.dataset.gesture)return
  const field=document.activeElement
  if(field?.matches('input,select'))field.blur()
  checkpoint()
  const entry=(forward?redo:undo).pop()
  if(!entry)return
  restoring=true
  try{
   checkPreview(null)
   entry(forward)
   previous=capture()
   ;(forward?undo:redo).push(entry)
  }finally{restoring=false}
 }
 window.addEventListener('keydown',e=>{
  if(!(e.ctrlKey||e.metaKey)||e.altKey||e.key.toLowerCase()!=='z')return
  if(e.target.matches('input[type=search],textarea,[contenteditable=true]'))return
  e.preventDefault()
  e.stopImmediatePropagation()
  if(!e.repeat)run(e.shiftKey)
 },true)
 // Structural edits retain the original nodes and animation bindings.
 checkpoint.perform=apply=>{
  checkpoint()
  apply(true)
  previous=capture()
  undo.push(apply)
  if(undo.length>80)undo.shift()
  redo.length=0
 }
 onCommit(checkpoint)
 return checkpoint
}
