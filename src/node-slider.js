// One control for scrubbing and keyboard entry. Keep the input mounted during
// drags so the browser can deliver capture events and maintain a single edit.
export function nodeSlider(field){
 if(field.disabled)return
 const min=+field.min,max=+field.max,step=+field.step
 const span=max-min
 const limited=span<=32
 const inspector=!!field.closest('#fields')
 const speed=inspector?step:field.ariaLabel==='Rotation °'?1:step===1 ? .3 : .015
 field.classList.add('scrub')
 field.title='Drag to adjust · Shift for precision · Click to type · Esc to cancel'
 let drag,original=field.value
 function paint(){
  const v=field.valueAsNumber
  if(!Number.isFinite(v))return
  const ratio=limited?(v-min)/span:min<0?.5+Math.atan(v/(speed*90))/Math.PI:Math.atan((v-min)/(speed*90))*2/Math.PI
  field.style.setProperty('--level',Math.max(0,Math.min(100,ratio*100))+'%')
 }
 field.repaint=paint
 field.addEventListener('input',paint)
 field.addEventListener('focus',()=>{original=field.value})
 field.addEventListener('blur',()=>field.classList.remove('typing'))
 function set(v){
  field.value=String(v)
  field.dispatchEvent(new Event('input',{bubbles:true}))
 }
 function stop(cancel){
  if(!drag)return
  const {id,moved,start}=drag
  drag=null
  field.classList.remove('sliding')
  if(field.hasPointerCapture(id))field.releasePointerCapture(id)
  window.removeEventListener('blur',cancelDrag)
  window.removeEventListener('keydown',escape,true)
  if(cancel){if(moved)set(start);return}
  if(!moved){
   field.classList.add('typing')
   field.focus({preventScroll:true})
   field.select()
  }else field.dispatchEvent(new Event('change',{bubbles:true}))
 }
 const cancelDrag=()=>stop(true)
 function escape(e){
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();stop(true)}
 }
 field.addEventListener('pointerdown',e=>{
  if(e.button!==0||field.classList.contains('typing'))return
  e.preventDefault()
  const start=field.valueAsNumber
  drag={id:e.pointerId,x:e.clientX,start,value:start,moved:false}
  field.setPointerCapture(e.pointerId)
  window.addEventListener('blur',cancelDrag)
  window.addEventListener('keydown',escape,true)
 })
 field.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return
  const dx=e.clientX-drag.x
  if(!drag.moved&&Math.abs(dx)<2)return
  drag.moved=true
  field.classList.add('sliding')
  drag.x=e.clientX
  const gain=limited?span/Math.max(70,field.getBoundingClientRect().width):speed
  drag.value=Math.min(max,Math.max(min,drag.value+dx*gain*(e.shiftKey ? .1 : 1)))
  // Keep the accumulated value when precision changes mid-gesture.
  // Shift only affects movement speed. Keep the fine resolution on release.
  const increment=inspector?Math.min(step/10,.001):step===1?1:Math.min(step,.001)
  const value=+Math.max(min,Math.min(max,Math.round(drag.value/increment)*increment)).toFixed(6)
  if(field.valueAsNumber!==value)set(value)
 })
 field.addEventListener('pointerup',()=>stop(false))
 field.addEventListener('lostpointercapture',cancelDrag)
 field.addEventListener('pointercancel',cancelDrag)
 field.addEventListener('keydown',e=>{
  if(e.key==='Escape'){set(original);field.blur()}
  if(e.key==='Enter')field.blur()
 })
 paint()
}
