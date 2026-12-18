const workspace=document.getElementById('workspace')
let context,selected,stroke
function clear(){
 selected?.classList.remove('selectedWire')
 selected=null
}
function disconnect(paths){
 const {g,update}=context
 for(const path of paths){
  const {dest}=path.edge
  if(typeof dest==='string')delete g.links[dest]
  else if(dest.owner)dest.owner[dest.key]=null
  else dest.uv=null
 }
 clear()
 update()
}
function end(commit){
 if(!stroke)return
 const {id,hits,overlay}=stroke
 stroke=null
 overlay.remove()
 delete workspace.dataset.gesture
 if(workspace.hasPointerCapture(id))workspace.releasePointerCapture(id)
 for(const path of hits)path.classList.remove('cutWire')
 if(commit&&hits.size)disconnect(hits)
}
export function wireActions(g,svg,update){
 end(false)
 clear()
 context={g,svg,update}
}
function curves(){
 const matrix=context.svg.getScreenCTM()
 const lines=[]
 for(const path of context.svg.querySelectorAll('path')){
  if(!path.edge)continue
  const len=path.getTotalLength(),steps=Math.max(8,Math.ceil(len*matrix.a/6))
  const points=[]
  for(let i=0;i<=steps;i++)points.push(path.getPointAtLength(len*i/steps).matrixTransform(matrix))
  lines.push({path,points})
 }
 return lines
}
const side=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)
function crosses(a,b,c,d){
 if(Math.max(a.x,b.x)<Math.min(c.x,d.x)||Math.max(c.x,d.x)<Math.min(a.x,b.x)||
    Math.max(a.y,b.y)<Math.min(c.y,d.y)||Math.max(c.y,d.y)<Math.min(a.y,b.y))return false
 return side(a,b,c)*side(a,b,d)<=0&&side(c,d,a)*side(c,d,b)<=0
}
function extend(e){
 const s=stroke
 const p={x:e.clientX,y:e.clientY}
 if(Math.hypot(p.x-s.last.x,p.y-s.last.y)<1)return
 for(const {path,points} of s.lines){
  if(s.hits.has(path))continue
  if(points.some((q,i)=>i&&crosses(s.last,p,points[i-1],q))){
   s.hits.add(path)
   path.classList.add('cutWire')
  }
 }
 s.d+=' L'+p.x+' '+p.y
 s.line.setAttribute('d',s.d)
 s.last=p
}
window.addEventListener('pointerdown',e=>{
 end(false)
 clear()
 if(!context?.svg.isConnected||!workspace.contains(e.target)||workspace.dataset.gesture||workspace.classList.contains('moving'))return
 if(e.button===2&&e.ctrlKey){
  e.preventDefault()
  e.stopImmediatePropagation()
  workspace.focus({preventScroll:true})
  workspace.setPointerCapture(e.pointerId)
  const overlay=document.createElementNS(context.svg.namespaceURI,'svg')
  overlay.id='wireStroke'
  const line=document.createElementNS(overlay.namespaceURI,'path')
  overlay.append(line)
  document.body.append(overlay)
  workspace.dataset.gesture='cut'
  stroke={id:e.pointerId,overlay,line,d:'M'+e.clientX+' '+e.clientY,last:{x:e.clientX,y:e.clientY},lines:curves(),hits:new Set()}
  return
 }
 if(e.button!==0||e.target.closest('.block'))return
 let distance=7
 for(const {path,points} of curves())for(const p of points){
  const d=Math.hypot(e.clientX-p.x,e.clientY-p.y)
  if(d<distance){selected=path;distance=d}
 }
 if(!selected)return
 e.preventDefault()
 e.stopImmediatePropagation()
 workspace.focus({preventScroll:true})
 context.g.selection.clear()
 workspace.querySelectorAll('.chosen').forEach(el=>el.classList.remove('chosen'))
 selected.classList.add('selectedWire')
},true)
window.addEventListener('pointermove',e=>{
 if(stroke?.id!==e.pointerId)return
 if(!(e.buttons&2)){end(false);return}
 extend(e)
},true)
window.addEventListener('pointerup',e=>{
 if(stroke?.id!==e.pointerId)return
 extend(e)
 end(true)
},true)
window.addEventListener('pointercancel',()=>end(false),true)
workspace.addEventListener('lostpointercapture',e=>{if(e.target===workspace)end(false)})
workspace.addEventListener('wheel',e=>{if(stroke){e.preventDefault();e.stopImmediatePropagation()}},{capture:true,passive:false})
window.addEventListener('blur',()=>end(false))
window.addEventListener('keydown',e=>{
 if(stroke){
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();end(false)}
  return
 }
 if(!selected?.isConnected||document.activeElement!==workspace)return
 const key=e.key.toLowerCase()
 if(!['delete','backspace','x','escape'].includes(key))return
 e.preventDefault()
 e.stopImmediatePropagation()
 if(key==='escape')clear()
 else disconnect([selected])
},true)
