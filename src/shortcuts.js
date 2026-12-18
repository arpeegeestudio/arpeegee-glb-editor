const $=id=>document.getElementById(id)
const workspace=$('workspace')
function strip(el,entries){
 const signature=entries.join('|')
 if(el.dataset.keys===signature)return
 el.dataset.keys=signature
 el.replaceChildren()
 for(const [key,text] of entries){
  const pair=document.createElement('span'),badge=document.createElement('kbd')
  badge.textContent=key
  pair.append(badge,' '+text)
  el.append(pair)
 }
}
function hints(){
 const selected=document.querySelector('#tree .sel')
 const camera=!$('exit').hidden
 const trackpad=$('trackpad').checked
 const view=camera?[['Esc','Exit camera']]:[]
 if(selected)view.push(['G','Move'],['R','Rotate'],['S','Scale'],['Num .','Frame'],['Del','Delete'])
 else view.push(['Click','Select'],['Home','Frame all'])
 if(!camera)view.push([trackpad?'2 fingers':'MMB','Orbit'],[trackpad?'Shift + drag':'Shift + MMB','Pan'],[trackpad?'Pinch':'Wheel','Zoom'])
 if(!document.querySelector('footer').hidden)view.push(['Space','Play / pause'])
 strip($('viewKeys'),view)
 let keys
 if($('nodeMenu'))keys=[['Type','Filter'],['↑ ↓','Navigate'],['Enter','Add'],['Esc','Close']]
 else if(workspace.dataset.gesture==='wire')keys=workspace.querySelector('.lifted')?[['Drop on input','Reconnect'],['Drop on canvas','Disconnect'],['Esc','Cancel']]:[['Green','Connect'],['Red','Incompatible'],['Drop on canvas','Add node'],['Esc','Cancel']]
 else if(workspace.dataset.gesture==='cut')keys=[['Release','Cut highlighted wires'],['Esc','Cancel']]
 else if(workspace.dataset.gesture==='box')keys=[['Release','Select'],['Esc','Cancel']]
 else if(workspace.classList.contains('moving'))keys=[['Click / Enter','Confirm'],['Esc','Cancel']]
 else if(workspace.querySelector('.sliding'))keys=[['Shift','Precision · 10× slower'],['Release','Confirm']]
 else if(workspace.querySelector('.selectedWire'))keys=[['Delete / X','Disconnect'],['Esc','Deselect']]
 else if(workspace.querySelector('.detaching'))keys=[['Release','Detach and reconnect']]
 else if(workspace.querySelector('.armed'))keys=[['Click input','Connect'],['Drop on canvas','Add connected node'],['Click output','Cancel']]
 else if(!workspace.querySelector('.block'))keys=[['＋ Material','Create a material to start']]
 else{
  keys=[['Shift + A / RMB','Add']]
  if(workspace.querySelector('.previewing'))keys.push(['Esc','Exit preview'])
  if(workspace.querySelector('.chosen'))keys.push(['G','Move'],['Shift + D','Duplicate'],['Alt + drag','Detach'],['X','Delete'])
  else keys.push(['Drag','Box select'],['A','Select all'])
  keys.push(['Ctrl + RMB','Cut'],['Ctrl + Shift + click','Preview'],['Home','Frame'])
 }
 strip($('nodeKeys'),keys)
}
const watch=new MutationObserver(hints)
for(const el of [workspace,$('tree')])watch.observe(el,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-gesture']})
watch.observe(document.body,{childList:true})
for(const el of [$('exit'),document.querySelector('footer')])watch.observe(el,{attributes:true,attributeFilter:['hidden']})
$('trackpad').addEventListener('change',hints)
hints()

// Display editor shortcuts locally. Never collect text field or search input.
const overlay=$('keyCast')
let timer
function hide(){
 clearTimeout(timer)
 overlay.replaceChildren()
}
function show(e,key){
 if(!$('showKeys').checked||e.isComposing||e.target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true],#nodeMenu'))return
 const combo=[e.ctrlKey?'Ctrl':'',e.metaKey?'⌘':'',e.altKey?'Alt':'',e.shiftKey?'Shift':'',key].filter(Boolean).join(' + ')
 if(!combo)return
 const badge=document.createElement('kbd')
 badge.textContent=combo
 overlay.replaceChildren(badge)
 clearTimeout(timer)
 timer=setTimeout(hide,1450)
}
window.addEventListener('keydown',e=>{
 if(e.repeat||!document.querySelector('main'))return
 const mod=['Control','Meta','Shift','Alt'].includes(e.key)
 const key=e.code.startsWith('Key')?e.code.slice(3):e.code.startsWith('Numpad')?'Num '+e.code.slice(6):e.key===' '?'Space':e.key==='Escape'?'Esc':e.key
 show(e,mod?'':key)
},true)
window.addEventListener('pointerdown',e=>{
 if(!e.target.closest('#workspace,canvas'))return
 if(e.button===0&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!e.metaKey)return
 show(e,['LMB','MMB','RMB'][e.button])
},true)
window.addEventListener('blur',hide)
$('showKeys').onchange=hide
