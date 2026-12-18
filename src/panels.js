const $=id=>document.getElementById(id)
for(const [id,label] of [['leftToggle','outliner'],['rightToggle','inspector']]){
 const button=$(id),panel=$(label)
 function sync(){
  button.setAttribute('aria-expanded',String(!panel.hidden))
  button.title=button.ariaLabel=(panel.hidden?'Show ':'Hide ')+label
 }
 button.onclick=()=>{panel.hidden=!panel.hidden;sync()}
 sync()
}
const grip=$('nodeGrip'),workspace=$('workspace'),editor=$('nodes')
function limits(){
 if(!editor.open)return
 const chrome=editor.offsetHeight-workspace.offsetHeight
 const max=Math.max(110,innerHeight-chrome-Math.min(210,innerHeight*.32))
 workspace.style.setProperty('--room',max+'px')
 return max
}
function resize(px){
 workspace.style.height=Math.max(110,Math.min(limits(),px))+'px'
}
new ResizeObserver(limits).observe($('nodeBar'))
window.addEventListener('resize',limits)
editor.addEventListener('toggle',limits)
let moved=false,foldTimer
grip.onpointerdown=e=>{
 if(e.button!==0)return
 clearTimeout(foldTimer)
 moved=false
 grip.setPointerCapture(e.pointerId)
 const open=editor.open,initial=open?workspace.getBoundingClientRect().height:0
 const previous=workspace.style.height
 function drag(ev){
  const dy=e.clientY-ev.clientY
  if(!moved&&Math.abs(dy)<4)return
  moved=true
  const height=initial+dy
  if(height<(open?80:4)){
   editor.open=false
   workspace.style.height=previous
  }else{
   editor.open=true
   resize(height)
  }
 }
 grip.onpointermove=drag
 grip.onpointerup=drag
 grip.onlostpointercapture=()=>{grip.onpointermove=grip.onpointerup=null}
}
grip.onclick=e=>{
 if(moved&&e.detail)e.preventDefault()
 else if(e.detail&&editor.open&&workspace.style.height){
  // Keep the grip under the pointer long enough to accept a reset double-click.
  e.preventDefault()
  clearTimeout(foldTimer)
  foldTimer=setTimeout(()=>{editor.open=false},240)
 }
 moved=false
}
grip.oncontextmenu=e=>{
 e.preventDefault()
 editor.open=true
 $('nodeBar').hidden=!$('nodeBar').hidden
 limits()
}
editor.addEventListener('toggle',()=>{if(!editor.open)$('nodeBar').hidden=true})
grip.ondblclick=()=>{clearTimeout(foldTimer);workspace.style.removeProperty('height')}
grip.onkeydown=e=>{
 if(!['ArrowUp','ArrowDown'].includes(e.key))return
 e.preventDefault()
 if(!editor.open){if(e.key==='ArrowUp')editor.open=true;return}
 const next=workspace.offsetHeight+(e.key==='ArrowUp'?24:-24)
 if(next<110)editor.open=false
 else resize(next)
}
