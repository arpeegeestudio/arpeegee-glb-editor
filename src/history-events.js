// Register before the editor's capture handlers so consumed keystrokes and
// pointer releases still close the action that produced them.
let held=false,commit,timer
function after(){
 clearTimeout(timer)
 timer=setTimeout(()=>{if(!held)commit?.()},0)
}
window.addEventListener('pointerdown',()=>{
 if(!held)commit?.()
 held=true
},true)
for(const name of ['pointerup','pointercancel','dragend','drop','blur']){
 window.addEventListener(name,()=>{held=false;after()},name!=='blur')
}
window.addEventListener('pointermove',e=>{
 if(held&&!e.buttons){held=false;after()}
},true)
for(const type of ['click','change','focusout'])window.addEventListener(type,after,true)
window.addEventListener('keydown',e=>{
 if(e.target.matches('input,textarea')&&e.key!=='Enter')return
 if(['Enter','Escape','Delete','Backspace','x','X','ArrowLeft','ArrowRight'].includes(e.key))after()
},true)
export function onCommit(fn){commit=fn}
