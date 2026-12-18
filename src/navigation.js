import * as T from 'three/webgpu'
const $=id=>document.getElementById(id)
const V=T.Vector3,Q=T.Quaternion
const axes={x:new V(1,0,0),y:new V(0,1,0),z:new V(0,0,1)}
const modes={g:'translate',r:'rotate',s:'scale'}
export function navigation({canvas,assets,renderer,grid,getSelection,select,changeCamera}){
 const persp=new T.PerspectiveCamera(42,1,.01,10000),ortho=new T.OrthographicCamera()
 const target=new V(),ray=new T.Raycaster()
 let cam=persp,embedded=null,gizmo,drag,edit,lastCam,click
 let yaw=.56,pitch=.38,distance=10,mouse=new T.Vector2()
 const height=()=>2*distance*Math.tan(persp.fov*Math.PI/360)
 function update(){
  const w=canvas.clientWidth,h=canvas.clientHeight,aspect=w/h
  if(!embedded){
   cam.quaternion.setFromEuler(new T.Euler(-pitch,yaw,0,'YXZ'))
   cam.position.set(0,0,distance).applyQuaternion(cam.quaternion).add(target)
   cam.near=distance/5000
   cam.far=distance*1000
   grid.scale.setScalar(10**Math.floor(Math.log10(distance/3)))
   if(cam===ortho){
    const y=height()/2
    Object.assign(ortho,{left:-y*aspect,right:y*aspect,top:y,bottom:-y})
   }
  }
  if(cam.isPerspectiveCamera)cam.aspect=aspect
  cam.updateProjectionMatrix()
  cam.updateWorldMatrix(true,false)
  $('exit').hidden=!embedded
  $('view').textContent=embedded?(embedded.name||'Camera'):cam===ortho?'Orthographic':'Perspective'
 }
 function use(o){
  embedded=o===embedded?null:o
  if(embedded)lastCam=o
  cam=embedded||persp
  update()
  changeCamera(cam)
 }
 function frame(single){
  if(embedded)use(null)
  const box=new T.Box3()
  for(const root of single?[single]:assets.map(a=>a.root)){
   root.updateWorldMatrix(true,true)
   box.expandByObject(root,true)
  }
  if(box.isEmpty())return
  const sphere=box.getBoundingSphere(new T.Sphere())
  target.copy(sphere.center)
  distance=1.28*(sphere.radius||1)/Math.sin(Math.atan(Math.tan(persp.fov*Math.PI/360)*Math.min(1,canvas.clientWidth/canvas.clientHeight)))
  update()
 }
 function mode(m){
  gizmo.setMode(m)
  document.querySelectorAll('.tool').forEach(b=>b.classList.toggle('on',b.dataset.mode===m))
 }
 function zoom(amount){distance=T.MathUtils.clamp(distance*Math.exp(amount),.0001,1e8);update()}
 function pick(e){
  const r=canvas.getBoundingClientRect()
  ray.setFromCamera(new T.Vector2(2*(e.clientX-r.left)/r.width-1,1-2*(e.clientY-r.top)/r.height),cam)
  const hit=ray.intersectObjects(assets.map(a=>a.root),true).find(h=>{
   for(let o=h.object;o;o=o.parent)if(!o.visible)return false
   return true
  })
  select(hit?.object,e.shiftKey,hit?.face?.materialIndex)
 }
 function begin(m){
  const o=gizmo.object
  if(!o)return
  if(edit)finish(true)
  mode(m)
  o.updateWorldMatrix(true,false)
  const r=canvas.getBoundingClientRect()
  const origin=o.getWorldPosition(new V()),p=origin.clone().project(cam)
  const center=new T.Vector2(r.left+(p.x+1)*r.width/2,r.top+(1-p.y)*r.height/2)
  const units=cam.isPerspectiveCamera?2*Math.abs(origin.clone().applyMatrix4(cam.matrixWorldInverse).z)*Math.tan(cam.fov*Math.PI/360)/r.height:(cam.top-cam.bottom)/r.height
  edit={o,m,center,start:mouse.clone(),delta:new T.Vector2(),pos:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone(),units,origin,axis:''}
  gizmo.enabled=false
  apply()
 }
 function restore(){
  const {o,pos,q,s}=edit
  o.position.copy(pos);o.quaternion.copy(q);o.scale.copy(s)
 }
 function finish(cancel){
  if(cancel)restore()
  edit=null
  gizmo.enabled=true
  $('hint').textContent=''
 }
 function apply(){
  restore()
  const {o,m,center,start,pos,q,s,units,axis,origin}=edit
  const delta=edit.delta
  const a=start.clone().sub(center),b=a.clone().add(delta)
  const direction=axes[axis]
  const cq=cam.getWorldQuaternion(new Q())
  if(m==='translate'){
   const v=new V(delta.x,-delta.y,0).applyQuaternion(cq).multiplyScalar(units)
   if(direction){
    const screen=direction.clone().applyQuaternion(cq.clone().invert())
    const len=screen.x**2+screen.y**2
    v.copy(direction).multiplyScalar(units*(len<.001?-delta.y:(delta.x*screen.x-delta.y*screen.y)/len))
   }
   o.position.copy(o.parent.worldToLocal(origin.clone().add(v)))
  }else if(m==='rotate'){
   const angle=a.length()<5?delta.x*.015:Math.atan2(b.cross(a),a.dot(b))
   const local=(direction||new V(0,0,1).applyQuaternion(cq)).clone().applyQuaternion(o.parent.getWorldQuaternion(new Q()).invert())
   o.quaternion.premultiply(new Q().setFromAxisAngle(local,angle))
  }else{
   const factor=Math.max(.001,a.length()<5?1+delta.x*.01:b.length()/a.length())
   if(direction)o.scale[axis]=s[axis]*factor
   else o.scale.multiplyScalar(factor)
  }
  $('hint').textContent=m.toUpperCase()+' '+axis.toUpperCase()+'   ·   X Y Z constrain   ·   Enter apply   ·   Esc cancel'
 }
 canvas.addEventListener('pointerdown',e=>{
  canvas.focus()
  if(edit){e.stopImmediatePropagation();finish(e.button!==0);return}
  if(e.button===1){
   e.preventDefault();e.stopImmediatePropagation()
   if(embedded)use(null)
   canvas.setPointerCapture(e.pointerId)
   drag={x:e.clientX,y:e.clientY,kind:e.shiftKey?'pan':e.ctrlKey?'zoom':'orbit'}
  }
 },true)
 canvas.addEventListener('pointermove',e=>{
  // Weight only the new movement. Toggling Shift never rescales prior travel.
  if(edit){
   const gain=e.shiftKey ? .1 : 1
   edit.delta.x+=(e.clientX-mouse.x)*gain
   edit.delta.y+=(e.clientY-mouse.y)*gain
  }
  mouse.set(e.clientX,e.clientY)
  if(edit){apply();return}
  if(!drag)return
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y
  drag.x=e.clientX;drag.y=e.clientY
  if(drag.kind==='pan')target.add(new V(-dx,dy,0).applyQuaternion(cam.quaternion).multiplyScalar(height()/canvas.clientHeight))
  if(drag.kind==='zoom')zoom(dy*.01)
  if(drag.kind==='orbit'){yaw-=dx*.008;pitch+=dy*.008}
  update()
 })
 canvas.addEventListener('pointerup',e=>{
  if(drag){drag=null;e.stopImmediatePropagation();return}
  if(click&&!gizmo.dragging&&e.button===0&&click.distanceTo(new T.Vector2(e.clientX,e.clientY))<5)pick(e)
  click=null
 },true)
 canvas.onpointercancel=()=>{drag=click=null}
 canvas.oncontextmenu=e=>e.preventDefault()
 canvas.addEventListener('wheel',e=>{
  e.preventDefault()
  if(embedded)use(null)
  if($('trackpad').checked&&!e.ctrlKey){
   if(e.shiftKey)target.add(new V(e.deltaX,-e.deltaY,0).applyQuaternion(cam.quaternion).multiplyScalar(height()/canvas.clientHeight))
   else {yaw+=e.deltaX*.006;pitch-=e.deltaY*.006}
   update()
  }else zoom(Math.sign(e.deltaY)*Math.min(.18,Math.abs(e.deltaY)*.008))
 },{passive:false})
 window.addEventListener('keydown',e=>{
  if(e.metaKey||e.altKey||e.target.tagName==='INPUT'&&e.target.type!=='range')return
  const key=e.key.toLowerCase(),n=e.code.replace('Numpad','')
  if(edit){
   if(['x','y','z'].includes(key)){edit.axis=edit.axis===key?'':key;apply()}
   if(['escape','enter'].includes(key))finish(key==='escape')
   e.preventDefault();return
  }
  if(e.code==='Space'){e.preventDefault();if(assets.some(a=>a.mixer))$('play').click();return}
  if(key==='escape'){if(embedded)use(null);else select(null);$('help').hidden=true;return}
  if(key==='?'&&!e.ctrlKey){$('helpBtn').click();return}
  if(key==='home'){e.preventDefault();frame();return}
  if(e.code==='NumpadDecimal'){frame(getSelection());return}
  if(!e.ctrlKey&&Object.hasOwn(modes,key)){begin(modes[key]);return}
  if(!e.code.startsWith('Numpad'))return
  e.preventDefault()
  if(n==='0'){
   let first
   for(const a of assets)a.root.traverse(o=>{if(o.isCamera&&!first)first=o})
   if(lastCam&&!assets.some(a=>a.root.getObjectById(lastCam.id)))lastCam=null
   if(embedded||first)use(embedded?null:lastCam||first)
   return
  }
  if(embedded)use(null)
  if(n==='Add'||n==='Subtract'){zoom(n==='Add'?-.18:.18);return}
  if(n==='5')cam=cam===ortho?persp:ortho
  if(['1','3','7'].includes(n)){
   yaw=(n==='3'?Math.PI/2:0)+(e.ctrlKey&&n!=='7'?Math.PI:0)
   pitch=n==='7'?(e.ctrlKey?-1:1)*Math.PI/2:0
   cam=ortho
  }
  const step=Math.PI/12
  yaw+=n==='4'?-step:n==='6'?step:n==='9'?Math.PI:0
  pitch+=n==='8'?step:n==='2'?-step:0
  update()
  if(gizmo.camera!==cam)changeCamera(cam)
 })
 return {
  get camera(){return cam},get embedded(){return embedded},get editing(){return !!edit||gizmo.dragging},
  frame,use,
  bind(g){
   gizmo=g
   canvas.addEventListener('pointerdown',e=>{click=e.button===0&&!g.dragging?new T.Vector2(e.clientX,e.clientY):null})
   document.querySelectorAll('.tool').forEach(b=>b.onclick=()=>mode(b.dataset.mode))
   $('fit').onclick=()=>frame()
   $('exit').onclick=()=>use(null)
  },
  init(){
   new ResizeObserver(()=>{renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);update()}).observe(canvas)
   renderer.setSize(canvas.clientWidth,canvas.clientHeight,false)
   update()
   changeCamera(cam)
  }
 }
}
