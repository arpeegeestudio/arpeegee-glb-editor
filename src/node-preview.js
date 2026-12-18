import {vec3,vec4} from 'three/tsl'
import {expression} from './blend.js'
import {split} from './packing.js'
import {mapping,vector} from './mapping.js'

let active
function clear(){
 if(!active)return
 const {m,original,owned}=active
 if(original===undefined)delete m.fragmentNode
 else m.fragmentNode=original
 m.needsUpdate=true
 owned.forEach(t=>t.dispose())
 active=null
 document.querySelectorAll('.previewing').forEach(el=>el.classList.remove('previewing'))
 document.getElementById('endPreview').hidden=true
}
function show(){
 const {m,n,index,owned,source}=active
 owned.splice(0).forEach(t=>t.dispose())
 const component='rgb'[index-1]
 const out=component?split(n,component):n
 const value=vector(n)?mapping(n).project(p=>vec3(p.fract(),0)):expression(out,true,source,owned).rgb
 m.fragmentNode=vec4(value,1)
 m.needsUpdate=true
 const btn=document.getElementById('endPreview')
 btn.hidden=false
 btn.textContent='Preview · '+(component?.toUpperCase()|| (vector(n)?'Vector':'Colour'))+' ×'
 btn.onclick=clear
}
export function refreshPreview(m,g){
 if(active?.m!==m)return
 if(g.nodes.includes(active.n))show()
 else clear()
}
export function checkPreview(m){
 if(active&&active.m!==m)clear()
}
export function previewBlock(div,m,n,g,source){
 if(active?.n===n)div.classList.add('previewing')
 div.addEventListener('pointerdown',e=>{
  if(!e.ctrlKey||!e.shiftKey)return
  e.preventDefault()
  e.stopImmediatePropagation()
  const index=n.type==='separate'?(active?.n===n?active.index%3+1:1):active?.n===n&&n.type==='image'?(active.index+1)%4:0
  clear()
  if(n===g.surface)return
  active={m,n,index,source,original:m.fragmentNode,owned:[]}
  div.classList.add('previewing')
  show()
 },true)
 div.addEventListener('click',e=>{
  if(e.ctrlKey&&e.shiftKey){e.preventDefault();e.stopImmediatePropagation()}
 },true)
}
window.addEventListener('keydown',e=>{
 if(active&&e.key==='Escape'&&!document.querySelector('#workspace.moving,#workspace[data-gesture]')){
  e.stopImmediatePropagation()
  clear()
 }
},true)
