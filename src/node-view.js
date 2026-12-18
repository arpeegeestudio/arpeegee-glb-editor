const workspace=document.getElementById('workspace')
const graph=document.getElementById('graph')
const fit=document.getElementById('frameNodes')
let active
export function nodeView(g,blocks,initial){
 endGesture(true)
 g.selection??=new Set()
 const state=g.view??={x:0,y:22,zoom:initial}
 function move(){
  workspace.scrollTop=workspace.scrollLeft=0
  graph.style.zoom=state.zoom
  graph.style.transform='translate('+state.x/state.zoom+'px,'+state.y/state.zoom+'px)'
  workspace.style.backgroundPosition=state.x+'px '+state.y+'px'
  workspace.style.backgroundSize=14*state.zoom+'px '+14*state.zoom+'px'
 }
 function frame(only){
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity
  for(const [n,div] of blocks){
   if(only&&only.size&&!only.has(n))continue
   x=Math.min(x,n.x);y=Math.min(y,n.y)
   r=Math.max(r,n.x+div.offsetWidth);b=Math.max(b,n.y+div.offsetHeight)
  }
  if(!isFinite(x))return
  const w=workspace.clientWidth,h=workspace.clientHeight
  state.zoom=Math.max(.05,Math.min(1.4,(w-32)/(r-x),(h-44)/(b-y)))
  state.x=(w-(r+x)*state.zoom)/2
  state.y=(h+22-(b+y)*state.zoom)/2
  move()
 }
 function zoom(factor,clientX,clientY){
  const z=Math.max(.05,Math.min(4,state.zoom*factor)),ratio=z/state.zoom
  const rect=workspace.getBoundingClientRect()
  const x=clientX==null?rect.width/2:clientX-rect.left
  const y=clientY==null?rect.height/2:clientY-rect.top
  state.x=x+(state.x-x)*ratio
  state.y=y+(state.y-y)*ratio
  state.zoom=z
  move()
 }
 active={state,frame,zoom,move,g,blocks}
 move()
 return state
}
workspace.tabIndex=0
fit.onclick=()=>active?.frame()
let drag,box
const rect=document.createElement('div')
rect.id='nodeBox'
rect.hidden=true
workspace.append(rect)
function endGesture(cancel=false){
 const gesture=box||drag
 if(!gesture)return
 if(cancel&&box){
  active.g.selection=box.previous
  highlight()
 }
 box=drag=null
 rect.hidden=true
 workspace.style.cursor=''
 delete workspace.dataset.gesture
 if(workspace.hasPointerCapture(gesture.id))workspace.releasePointerCapture(gesture.id)
}
// A mouse release outside the window need not produce a capture event here.
window.addEventListener('pointerup',e=>{
 if(e.pointerId===(box||drag)?.id)endGesture(false)
},true)
window.addEventListener('pointercancel',e=>{
 if(e.pointerId===(box||drag)?.id)endGesture(true)
},true)
window.addEventListener('pointermove',e=>{
 const gesture=box||drag
 if(gesture?.id===e.pointerId&&!(e.buttons&(box?1:4)))endGesture(true)
},true)
window.addEventListener('pointerdown',e=>{
 if((box||drag)?.id===e.pointerId)endGesture(true)
},true)
window.addEventListener('blur',()=>endGesture(true))
document.addEventListener('visibilitychange',()=>{if(document.hidden)endGesture(true)})
workspace.closest('details').addEventListener('toggle',()=>endGesture(true))
window.addEventListener('keydown',e=>{
 if(!(box||drag)||e.key!=='Escape')return
 e.preventDefault()
 e.stopImmediatePropagation()
 endGesture(true)
},true)
function highlight(){
 for(const [node,div] of active.blocks)div.classList.toggle('chosen',active.g.selection.has(node))
}
function boxMove(e){
 const bounds=workspace.getBoundingClientRect()
 const x=Math.max(bounds.left,Math.min(bounds.right,e.clientX))
 const y=Math.max(bounds.top,Math.min(bounds.bottom,e.clientY))
 const left=Math.min(box.x,x),top=Math.min(box.y,y)
 const right=Math.max(box.x,x),bottom=Math.max(box.y,y)
 Object.assign(rect.style,{left:left-bounds.left+'px',top:top-bounds.top+'px',width:right-left+'px',height:bottom-top+'px'})
 rect.hidden=right-left<2&&bottom-top<2
 const selected=new Set(box.base)
 if(!rect.hidden)for(const [n,div] of active.blocks){
  const r=div.getBoundingClientRect()
  if(r.right>=left&&r.left<=right&&r.bottom>=top&&r.top<=bottom){
   if(box.subtract)selected.delete(n)
   else selected.add(n)
  }
 }
 active.g.selection=selected
 highlight()
}
workspace.addEventListener('pointerdown',e=>{
 if(!active||box||drag)return
 const block=e.target.closest('.block')
 if(block&&e.ctrlKey&&e.shiftKey)return
 if(e.button===0&&!drag&&!box){
  const set=active.g.selection
  const subtract=e.ctrlKey||e.metaKey
  if(block){
   if(e.target.closest('button,input,select,label'))return
   const n=block.nodeRef
   if(subtract||e.shiftKey&&set.has(n))set.delete(n)
   else{
    if(!e.shiftKey&&!set.has(n))set.clear()
    set.add(n)
   }
   highlight()
   return
  }
  e.preventDefault()
  workspace.focus({preventScroll:true})
  workspace.setPointerCapture(e.pointerId)
  workspace.dataset.gesture='box'
  box={id:e.pointerId,previous:new Set(set),x:e.clientX,y:e.clientY,subtract,base:new Set(e.shiftKey||subtract?set:[])}
  boxMove(e)
  return
 }
 if(box)return
 if(e.button!==1)return
 e.preventDefault()
 e.stopImmediatePropagation()
 workspace.setPointerCapture(e.pointerId)
 workspace.dataset.gesture='pan'
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,zoom:e.ctrlKey}
 workspace.style.cursor='grabbing'
},true)
workspace.addEventListener('pointermove',e=>{
 if((box||drag)?.id!==e.pointerId)return
 if(box){boxMove(e);return}
 if(!drag)return
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y
 if(drag.zoom)active.zoom(Math.exp((dx-dy)*.008),drag.x,drag.y)
 else{active.state.x+=dx;active.state.y+=dy;active.move()}
 drag.x=e.clientX;drag.y=e.clientY
},true)
workspace.addEventListener('lostpointercapture',e=>{
 if(e.target===workspace&&e.pointerId===(box||drag)?.id)endGesture(true)
})
workspace.addEventListener('wheel',e=>{
 if(!active)return
 e.preventDefault()
 if(box||drag)return
 if(e.shiftKey||document.getElementById('trackpad').checked&&!e.ctrlKey){
  active.state.x-=e.shiftKey&&!e.deltaX?e.deltaY:e.deltaX
  active.state.y-=e.shiftKey&&!e.deltaX?0:e.deltaY
  active.move()
 }else active.zoom(Math.exp(-Math.max(-.35,Math.min(.35,e.deltaY*.003))),e.clientX,e.clientY)
},{passive:false})
window.addEventListener('keydown',e=>{
 if(!active||!workspace.matches(':hover')||!workspace.closest('details').open||e.target.matches('input:focus:not([type=range]),select:focus')&&workspace.contains(e.target))return
 if(e.key==='Home')active.frame()
 else if(e.code==='NumpadDecimal')active.frame(active.g.selection)
 else if(['NumpadAdd','NumpadSubtract'].includes(e.code))active.zoom(e.code==='NumpadAdd'?1.2:1/1.2)
 else return
 e.preventDefault()
 e.stopImmediatePropagation()
},true)
