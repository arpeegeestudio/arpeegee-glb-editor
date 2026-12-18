import * as T from 'three/webgpu'
const $=id=>document.getElementById(id)
let active, scrubbing=false
const footer=document.querySelector('footer'),grip=$('timelineGrip')
new ResizeObserver(()=>{
 $('stage').style.setProperty('--timeline-clear',footer.offsetHeight+39+'px')
}).observe(footer)
function fold(collapsed){
 footer.classList.toggle('folded',collapsed)
 grip.setAttribute('aria-expanded',String(!collapsed))
 grip.ariaLabel=collapsed?'Expand timeline':'Fold timeline'
 grip.title=grip.ariaLabel+(collapsed?' · Click or drag up':' · Click or drag down')
 grip.blur()
}
const clip=$('playbackClip')
let gesture,moved=false
function slide(e){
 if(!gesture||gesture.id!==e.pointerId)return
 const dy=e.clientY-gesture.y
 if(!moved&&Math.abs(dy)<3)return
 moved=true
 footer.classList.remove('folded')
 footer.classList.add('folding')
 const height=$('playback').offsetHeight
 const visible=T.MathUtils.clamp((gesture.closed?0:height)-dy,0,height)
 clip.style.height=visible+'px'
 clip.style.opacity=String(visible/height)
}
function finish(cancel){
 if(!gesture)return
 const {closed,id}=gesture
 gesture=null
 const collapsed=cancel||!moved?closed:clip.offsetHeight<$('playback').offsetHeight/2
 clip.style.removeProperty('height')
 clip.style.removeProperty('opacity')
 footer.classList.remove('folding')
 if(moved)fold(collapsed)
 if(grip.hasPointerCapture(id))grip.releasePointerCapture(id)
}
grip.onpointerdown=e=>{
 if(e.button!==0||gesture)return
 moved=false
 gesture={id:e.pointerId,y:e.clientY,closed:footer.classList.contains('folded')}
 grip.setPointerCapture(e.pointerId)
}
grip.onpointermove=slide
grip.onpointerup=e=>{
 if(gesture?.id!==e.pointerId)return
 slide(e)
 finish(false)
}
grip.onpointercancel=grip.onlostpointercapture=()=>finish(true)
window.addEventListener('blur',()=>{finish(true);scrubbing=false})
grip.onclick=e=>{
 if(!moved||!e.detail)fold(!footer.classList.contains('folded'))
 moved=false
}
grip.onkeydown=e=>{
 if(e.key==='ArrowDown'||e.key==='ArrowUp'){
  e.preventDefault()
  fold(e.key==='ArrowDown')
 }
 if(e.key==='Enter'||e.code==='Space')e.stopPropagation()
}
function sample(a){
  a.action.time=a.time
  a.mixer.update(0)
}
function choose(a,index){
  a.mixer.stopAllAction()
  a.index=index
  a.time=0
  a.dir=1
  a.playing=true
  a.duration=a.clips[index].duration
  a.action=a.mixer.clipAction(a.clips[index]).reset().setLoop(T.LoopOnce,1).play()
  a.action.clampWhenFinished=true
  a.action.paused=true
  sample(a)
}
export function animate(a){
  if(!a.clips.length)return
  a.mixer=new T.AnimationMixer(a.root)
  a.loop=true
  a.ping=false
  choose(a,0)
}
function buttons(){
  $('play').innerHTML=active.playing?'❚❚':'▶'
  $('play').ariaLabel=active.playing?'Pause':'Play'
  $('stop').textContent='■'
  $('loop').textContent='↻ Loop'
  $('loop').classList.toggle('on',active.loop)
  $('ping').classList.toggle('on',active.ping)
  $('time').max=active.duration
  display()
}
function display(){
  $('time').value=active.time
  $('clock').textContent=active.time.toFixed(2)+' / '+active.duration.toFixed(2)+' s'
}
export function timeline(assets,focus,importing=false){
  if(importing&&focus?.mixer)fold(true)
  const list=assets.filter(a=>a.mixer)
  document.querySelector('footer').hidden=!list.length
  if(!list.length)return
  const previous=active
  active=list.includes(focus)?focus:list.includes(active)?active:list[0]
  $('asset').replaceChildren(...list.map(a=>new Option(a.name,a.root.id)))
  $('asset').value=active.root.id
  $('asset').hidden=list.length<2
  $('asset').onchange=()=>timeline(assets,list[$('asset').selectedIndex])
  $('clipSearch').hidden=active.clips.length<=10
  if(previous!==active)$('clipSearch').value=''
  filterClips()
  buttons()
}
function filterClips(){
 const query=$('clipSearch').value.toLowerCase().trim()
 const menu=$('clips')
 menu.replaceChildren()
 active.clips.forEach((clip,i)=>{
  const name=clip.name||'Clip '+(i+1)
  if(name.toLowerCase().includes(query))menu.add(new Option(name,i))
 })
 menu.disabled=!menu.options.length
 if(menu.disabled)menu.add(new Option('No matches',''))
 else if([...menu.options].some(o=>+o.value===active.index))menu.value=active.index
 else{
  const prompt=new Option('Choose clip…','',true,true)
  prompt.disabled=true
  menu.prepend(prompt)
  menu.value=''
 }
}
$('clipSearch').oninput=filterClips
$('clipSearch').onkeydown=e=>{
 if(e.key==='Enter'){
  const option=$('clips').querySelector('option:not([disabled])')
  if(option&&option.value!==''){choose(active,+option.value);filterClips();buttons()}
 }
}
$('clips').onchange=()=>{choose(active,+$('clips').value);filterClips();buttons()}
$('play').onclick=()=>{
  if(!active.ping && !active.playing && active.time>=active.duration && active.dir===1)active.time=0
  active.playing=!active.playing
  buttons()
}
$('stop').onclick=()=>{active.playing=false;active.time=0;active.dir=1;sample(active);buttons()}
$('loop').onclick=()=>{active.loop=!active.loop;if(!active.loop){active.ping=false;active.dir=1}buttons()}
$('ping').onclick=()=>{active.ping=!active.ping;active.loop=true;active.dir=1;buttons()}
$('time').onpointerdown=e=>{scrubbing=true;e.target.setPointerCapture(e.pointerId)}
$('time').onpointerup=$('time').onpointercancel=$('time').onlostpointercapture=()=>scrubbing=false
$('time').oninput=e=>{active.time=+e.target.value;sample(active);display()}
export function tick(a,dt){
  if(!a.playing||!a.duration||(a===active&&scrubbing))return
  a.time+=dt*a.dir
  if(!a.loop && a.time>=a.duration){
    a.time=a.duration
    a.playing=false
    if(a===active)buttons()
  }else if(a.ping){
    const t=((a.dir>0?a.time:2*a.duration-a.time)%(2*a.duration))
    a.dir=t>=a.duration?-1:1
    a.time=Math.min(t,2*a.duration-t)
  }else if(a.loop)a.time%=a.duration
  sample(a)
  if(a===active)display()
}
