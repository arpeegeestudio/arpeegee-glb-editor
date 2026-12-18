import {twoInputs} from './math-node.js'
import {openMenu,closeMenu} from './node-menu.js'
import {wireActions} from './wire-actions.js'
import {vector} from './mapping.js'
import {sockets,depends} from './blend.js'
import {redirect,parentOf} from './packing.js'

const workspace=document.getElementById('workspace')
let current,move,mouse
function consume(e){e.preventDefault();e.stopImmediatePropagation()}
function finish(cancel){
 const op=move
 if(!op)return
 move=null
 if(cancel){
  for(const {node,x,y} of op.start)Object.assign(node,{x,y})
  if(op.copies){
   op.ctx.g.nodes=op.ctx.g.nodes.filter(n=>!op.copies.has(n))
   op.ctx.g.selection=op.previous
   op.ctx.refresh()
  }else op.ctx.draw()
 }else op.ctx.insert()
 workspace.classList.remove('moving')
}
function begin(duplicate){
 const {g,refresh}=current
 const previous=g.selection
 let copies
 if(duplicate){
  const map=new Map()
  for(const n of previous)if(n!==g.surface)map.set(n,{...n,generated:null})
  if(!map.size)return
  for(const [original,clone] of map){
   for(const socket of sockets(original))clone[socket]=redirect(original[socket],map)
   g.nodes.push(clone)
  }
  g.selection=copies=new Set(map.values())
  refresh()
 }
 if(!g.selection.size)return
 const start=[...g.selection].map(node=>({node,x:node.x,y:node.y}))
 move={ctx:current,start,previous,copies,origin:mouse}
 workspace.classList.add('moving')
}
window.addEventListener('pointermove',e=>{
 mouse={x:e.clientX,y:e.clientY}
 if(!move)return
 const {ctx,start}=move
 move.origin??=mouse
 for(const {node,x,y} of start){
  node.x=x+(mouse.x-move.origin.x)/ctx.g.view.zoom
  node.y=y+(mouse.y-move.origin.y)/ctx.g.view.zoom
 }
 ctx.draw()
 if(!move.copies)ctx.probe(e)
},true)
window.addEventListener('pointerdown',e=>{
 if(!move)return
 consume(e)
 finish(e.button!==0)
},true)
workspace.addEventListener('contextmenu',e=>e.preventDefault())
workspace.addEventListener('pointerdown',e=>{
 if(e.button!==2||e.ctrlKey||e.shiftKey||move||workspace.dataset.gesture||!current?.svg.isConnected)return
 e.preventDefault()
 e.stopImmediatePropagation()
 current.disarm()
 openMenu({x:e.clientX,y:e.clientY},current.g.view.zoom,current.add)
},true)
window.addEventListener('blur',()=>finish(true))
window.addEventListener('keydown',e=>{
 if(move){
  consume(e)
  if(e.key==='Escape'||e.key==='Enter')finish(e.key==='Escape')
  return
 }
 if(workspace.dataset.gesture||!current||!current.svg.isConnected||!workspace.matches(':hover')||!workspace.closest('details').open)return
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input:not([type=range]),textarea,[contenteditable=true]'))return
 const k=e.key.toLowerCase()
 if(!['a','g','x','delete'].includes(k)&&!(k==='d'&&e.shiftKey))return
 consume(e)
 if(e.repeat)return
 const {g,refresh,remove}=current
 if(k==='a'&&e.shiftKey&&mouse){
  openMenu(mouse,g.view.zoom,current.add)
 }else if(k==='a'){
  g.selection=new Set([...g.nodes,g.surface])
  refresh()
 }else if(k==='x'||k==='delete')remove(g.selection)
 else begin(k==='d')
},true)

export function actions(g,blocks,svg,draw,refresh,update,add,disarm){
 closeMenu()
 wireActions(g,svg,update)
 let candidate
 function remove(nodes){
  const gone=new Set([...nodes].filter(n=>n!==g.surface))
  if(!gone.size)return
  g.nodes=g.nodes.filter(n=>!gone.has(n))
  for(const n of gone)g.selection.delete(n)
  for(const n of g.nodes)for(const key of sockets(n))if(gone.has(parentOf(n[key])))n[key]=null
  for(const [k,v] of Object.entries(g.links))if(gone.has(parentOf(v)))delete g.links[k]
  update()
 }
 function detach(){
  candidate=null
  const group=new Set([...g.selection].filter(n=>n!==g.surface))
  if(!group.size)return
  // Follow the original chain before disconnecting any of its inputs.
  function bypass(link){
   const n=parentOf(link)
   if(!group.has(n))return link
   if(n.type==='transform')return bypass(n.uv)
   if(n.type==='ramp')return bypass(n.mask)
   if(n.type==='separate'||n.type==='range')return bypass(n.input)
   if(['mix','math','combine'].includes(n.type)){
    const order=new Set([n.through,...(n.type==='mix'?['a','b','mask']:sockets(n))])
    for(const key of order)if(key&&n[key]){
     const source=bypass(n[key])
     if(source)return source
    }
   }
   return null
  }
  for(const [key,link] of Object.entries(g.links)){
   if(!group.has(parentOf(link)))continue
   const replacement=bypass(link)
   if(replacement)g.links[key]=replacement
   else delete g.links[key]
  }
  for(const n of g.nodes)if(!group.has(n)){
   for(const key of sockets(n))if(group.has(parentOf(n[key])))n[key]=bypass(n[key])||null
  }
  for(const n of group)for(const key of sockets(n)){
   if(n[key]&&!group.has(parentOf(n[key])))n[key]=null
  }
  update()
 }
 function probe(e){
  candidate=null
  if(g.selection.size!==1||e.altKey)return
  const n=[...g.selection][0]
  const candidates={range:['input'],transform:['uv'],ramp:['mask'],mix:['a','b','mask'],math:twoInputs(n)?['a','b']:['a']}
  const socket=candidates[n.type]?.find(key=>!n[key])
  if(!socket||n[socket])return
  const r=blocks.get(n).getBoundingClientRect()
  const transform=svg.getScreenCTM()
  let best=Infinity
  for(const path of svg.querySelectorAll('path')){
   if(!path.edge)continue
   const {from,dest}=path.edge
   if(vector(from)!==vector(n)||depends(from,n)||depends(n,dest.owner||dest))continue
   const length=path.getTotalLength()
   for(let i=1;i<32;i++){
    const p=path.getPointAtLength(i*length/32).matrixTransform(transform)
    if(p.x<r.left-3||p.x>r.right+3||p.y<r.top-3||p.y>r.bottom+3)continue
    const score=Math.hypot(p.x-e.clientX,p.y-e.clientY)
    if(score<best){best=score;candidate={n,socket,from,dest,path}}
   }
  }
  candidate?.path.classList.add('hotWire')
 }
 function insert(){
  if(!candidate?.path.isConnected)return
  const {n,socket,from,dest}=candidate
  candidate=null
  n[socket]=from
  if(n.type==='mix'||n.type==='math')n.through=socket
  if(socket==='uv')dest.uv=n
  else if(dest.owner)dest.owner[dest.key]=n
  else g.links[dest]=n
  update()
 }
 current={g,svg,draw,refresh,remove,probe,insert,detach,add,disarm}
 return current
}
