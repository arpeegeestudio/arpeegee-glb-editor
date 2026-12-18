import {rangeInputs,mathFields,operations,converter,converterControls,syncValues} from './math-node.js'
import {openMenu} from './node-menu.js'
import {hexInput} from './hex.js'
import {nodeSlider} from './node-slider.js'
import {rememberMap,changedMap} from './bake-cache.js'
import {syncTransform,mapping,mappedTexture,vector,transformDefaults} from './mapping.js'
import {previewBlock,refreshPreview} from './node-preview.js'
import {actions} from './node-actions.js'
import {pattern,modes,controls,settings,noiseSettings} from './patterns.js'
import {split,parentOf,redirect,autoPack} from './packing.js'
import {nodeView} from './node-view.js'
import {composite,sockets,depends,defaults,blendModes,expression,bakeMap,blendControls} from './blend.js'
import {CanvasTexture,Texture,RepeatWrapping,SRGBColorSpace,NoColorSpace} from 'three/webgpu'
import {materialReference as ref,normalMap,vec4} from 'three/tsl'

export const channels={
 color:['Base color','map'],metalness:['Metallic','metalnessMap'],roughness:['Roughness','roughnessMap'],
 opacity:['Opacity','alphaMap'],emissive:['Emission','emissiveMap'],normal:['Normal','normalMap'],
 ao:['Occlusion','aoMap'],clearcoat:['Clearcoat','clearcoatMap'],transmission:['Transmission','transmissionMap']
}
const graphs=new WeakMap()
const types={range:'Map Range',math:'Math',separate:'Separate RGB',combine:'Combine RGB',transform:'Transform',mix:'Mix',ramp:'Colour Ramp',uv:'UV',image:'Texture',noise:'Noise',colour:'Colour',surface:'PBR Material'}
const $=id=>document.getElementById(id)
function create(type,x,y,props={}){
 return {...(type==="noise"?noiseSettings():{}),...(type==="transform"?transformDefaults:{}),...(composite({type})?defaults(type):{}),type,x,y,scale:1,mode:'UV',colour:'#ffffff',seed:1,frequency:6,pattern:"Value",...props}
}
function noise(n){
 // Periodic procedural noise and baked for GLB export.
 const size=256,canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const ctx=canvas.getContext('2d'),img=ctx.createImageData(size,size)
 const values=pattern(n,size)
 for(let i=0;i<values.length;i++){
  const value=255*values[i]
  img.data.set([value,value,value,255],i*4)
 }
 ctx.putImageData(img,0,0)
 const map=new CanvasTexture(canvas)
 map.flipY=false
 map.name='Noise'
 return map
}
function source(n){
 if(n.type==='image')return n.image
 if(n.type==='noise')return n.generated??=noise(n)
 if(!n.generated){
  const c=document.createElement('canvas')
  c.width=c.height=2
  const ctx=c.getContext('2d')
  ctx.fillStyle=n.colour
  ctx.fillRect(0,0,2,2)
  n.generated=new CanvasTexture(c)
  n.generated.flipY=false
  n.generated.name='Colour'
 }
 return n.generated
}
function output(key,t){
 switch(key){
  case 'color':return t.mul(vec4(ref('color','color'),1))
  case 'emissive':return t.rgb.mul(ref('emissive','color')).mul(ref('emissiveIntensity','float'))
  case 'normal':return normalMap(t,ref('normalScale','vec2'))
  case 'ao':return t.r.sub(1).mul(ref('aoMapIntensity','float')).add(1)
  default:return t[key==='metalness'?'b':key==='clearcoat'||key==='transmission'?'r':'g'].mul(ref(key,'float'))
 }
}
const standard={metalness:'b',roughness:'g',ao:'r',opacity:'g',clearcoat:'r',transmission:'r'}
function nativeChannel(key,n){
 return n?.type==='split'&&n.imageNode.type==='image'&&standard[key]===n.component
}
async function loadImage(file){
 const image=new Texture(await createImageBitmap(file,{colorSpaceConversion:'none'}))
 image.name=file.name
 image.flipY=false
 image.needsUpdate=true
 return image
}
export async function addImages(m,files){
 const images=await Promise.all(files.map(loadImage))
 const g=graphFor(m)
 const y=Math.max(14,...g.nodes.filter(n=>Math.abs(n.x-202)<180).map(n=>n.y+(n.type==='noise'?325:260)))
 const nodes=images.map((image,i)=>create('image',202,y+i*160,{image}))
 g.nodes.push(...nodes)
 g.selection=new Set(nodes)
 for(const n of nodes)autoPack(g,m,n)
 compile(m,g)
}
export function compile(m,g){
 const saved={}
 g.samples?.forEach(t=>t.dispose())
 g.samples=[]
 for(const [key,[,slot]] of Object.entries(channels)){
  // Preserve native glTF maps at their original resolution and UV set.
  const link=g.links[key]
  const n=nativeChannel(key,link)?link.imageNode:link
  if(!n&&!g.managed.has(key))continue
  g.managed.add(key)
  if(composite(n)){
   const rgb=['color','emissive'].includes(key)
   m[slot]=null
   m[key+'Node']=output(key,expression(n,rgb,source,g.samples))
   if(key==='opacity')m.transparent=true
   g.owned.get(key)?.dispose()
   g.owned.delete(key)
   continue
  }
  const src=n&&source(n)
  if(key==='opacity'&&src)m.transparent=true
  const uv=n?.uv,{tri,scale,transformed}=mapping(uv)
  const nodeKey=key+'Node'
  delete m[nodeKey]
  if(src){
   const map=src.clone()
   map.colorSpace=['color','emissive'].includes(key)?SRGBColorSpace:NoColorSpace
   if(tri||transformed||scale!==1){
    map.wrapS=map.wrapT=RepeatWrapping
    if(!tri&&!transformed)map.repeat.multiplyScalar(scale)
   }
   map.needsUpdate=true
   m[slot]=map
   if(tri||transformed)m[nodeKey]=output(key,mappedTexture(map,uv))
   saved[key]={...(n.type==="noise"?noiseSettings(n):{}),type:n.type,colour:n.colour,frequency:n.frequency,pattern:n.pattern,seed:n.seed,mode:uv?.mode,scale:uv?.scale}
  }else m[slot]=null
  g.owned.get(key)?.dispose()
  if(src)g.owned.set(key,m[slot])
  else g.owned.delete(key)
 }
 m.userData.viewerPBR=saved
 refreshPreview(m,g)
 m.customProgramCacheKey=()=> (m.fragmentNode?.uuid||'')+Object.keys(channels).map(k=>m[k+'Node']?.uuid||'').join('/')
 m.needsUpdate=true
}
export function graphFor(m){
 if(graphs.has(m))return graphs.get(m)
 const g={surface:create('surface',436,14),nodes:[],links:{},managed:new Set(),owned:new Map()}
 graphs.set(m,g)
 let row=0,restore=false
 const coords=new Map()
 for(const [key,[,slot]] of Object.entries(channels)){
  if(!m[slot]?.isTexture)continue
  const data=m.userData.viewerPBR?.[key]
  const type=['noise','colour'].includes(data?.type)?data.type:'image'
  const n=create(type,202,14+row*155,{image:m[slot]})
  if(data){
   if(type==="noise")Object.assign(n,noiseSettings(data))
   n.frequency=Math.max(1,Math.min(32,Math.round(Number(data.frequency)||6)))
   n.seed=Number(data.seed)||1
   if(modes.includes(data.pattern))n.pattern=data.pattern
   n.colour=/^#[0-9a-f]{6}$/i.test(data.colour)?data.colour:'#ffffff'
   restore=true
  }
  if(type!=='colour'){
   const mode=data?.mode==='Triplanar'?'Triplanar':'UV'
   const scale=Math.max(.01,Math.min(100,Number(data?.scale)||1))
   const id=mode+scale
   if(!coords.has(id)){
    const uv=create('uv',13,14+coords.size*120,{mode,scale})
    coords.set(id,uv)
    g.nodes.push(uv)
   }
   n.uv=coords.get(id)
   if(type==='image'&&mode==='UV'&&scale!==1){
    n.image=m[slot].clone()
    n.image.repeat.divideScalar(scale)
   }
  }
  const std=standard[key]
  const shared=type==='image'&&std&&g.nodes.find(t=>t.type==='image'&&t.image===n.image)
  if(!shared)g.nodes.push(n)
  g.links[key]=type==='image'&&std?split(shared||n,std):n
  g.managed.add(key)
  row++
 }
 for(const [key,n] of Object.entries(g.links)){
  if(n.type==='noise')rememberMap(g,key,n,m[channels[key][1]])
 }
 const before=Object.keys(g.links).length
 for(const n of g.nodes)if(n.type==='image')autoPack(g,m,n)
 if(restore||Object.keys(g.links).length>before)compile(m,g)
 return g
}
export function copyGraph(m,copy){
 const g=graphFor(m),next={surface:{...g.surface},nodes:[],links:{},managed:new Set(),owned:new Map()}
 const clones=new Map(g.nodes.map(n=>[n,{...n,generated:null}]))
 for(const [n,c] of clones){for(const k of sockets(n))c[k]=redirect(n[k],clones);next.nodes.push(c)}
 for(const [k,n] of Object.entries(g.links))next.links[k]=redirect(n,clones)
 next.bakes=new Map(g.bakes)
 graphs.set(copy,next)
 compile(copy,next)
}
function el(parent,tag,text,cls){
 const e=document.createElement(tag)
 if(cls)e.className=cls
 if(text!=null)e.textContent=text
 parent.append(e)
 return e
}
export function mountGraph(m,box,library,refresh){
 const graph=$('graph'),g=graphFor(m),workspace=$('workspace')
 const blocks=new Map(),outputs=new Map(),inputs=new Map()
 const initial=g.nodes.some(composite)?Math.max(.76,Math.min(1,(workspace.clientWidth-8)/924)):1
 const firstView=!g.view
 const view=nodeView(g,blocks,initial)
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 graph.prepend(svg)
 let pending=null
 const hint=$('nodeHint')
 const textures=new Set()
 for(const mat of library){
  for(const n of graphFor(mat).nodes)if(n.type==='image'&&n.image)textures.add(n.image)
 }
 function draw(){
  let w=690,h=240
  for(const [node,div] of blocks){
   div.style.left=node.x+'px';div.style.top=node.y+'px'
   w=Math.max(w,node.x+div.offsetWidth+20)
   h=Math.max(h,node.y+div.offsetHeight+20)
  }
  graph.style.width=w+'px';graph.style.height=h+'px'
  const zoom=view.zoom
  const rect=graph.getBoundingClientRect()
  svg.replaceChildren()
  function wire(from,to,color,node,dest){
   const a=from.getBoundingClientRect(),b=to.getBoundingClientRect()
   const x=(a.left+a.width/2-rect.left)/zoom,y=(a.top+a.height/2-rect.top)/zoom
   const u=(b.left+b.width/2-rect.left)/zoom,v=(b.top+b.height/2-rect.top)/zoom
   const d=Math.max(36,Math.abs(u-x)*.48)
   const path=document.createElementNS(svg.namespaceURI,'path')
   path.setAttribute('d','M'+x+' '+y+' C'+(x+d)+' '+y+' '+(u-d)+' '+v+' '+u+' '+v)
   path.setAttribute('stroke',color)
   path.edge={from:node,dest}
   svg.append(path)
  }
  for(const [dest,port] of inputs){
   const n=typeof dest==='string'?g.links[dest]:dest.owner?dest.owner[dest.key]:dest.uv
   if(outputs.has(n))wire(outputs.get(n),port,vector(n)?'#9bafff':({r:'#ff7777',g:'#84ce88',b:'#7baafe'}[n.component]||'#e9b569'),n,dest)
  }
 }
 function update(){compile(m,g);refresh()}
 function connect(dest){
  const coord=typeof dest!=='string'&&!dest.owner
  if(dest.owner&&pending&&depends(pending,dest.owner)){
   hint.textContent='That connection would create a loop.'
   return
  }
  if(coord&&pending&&depends(pending,dest)){hint.textContent='That connection would create a loop.';return}
  if(pending&&coord!==vector(pending)){
   hint.textContent='Connect UV to Vector, or colour to a PBR channel.'
   return
  }
  if(dest.owner)dest.owner[dest.key]=pending
  else if(coord)dest.uv=pending
  else{
   if(pending){
    g.links[dest]=pending
    if(dest==='emissive'&&!m.emissive.getHex())m.emissive.set(0xffffff)
    if(dest==='metalness'&&m.metalness===0)m.metalness=1
    if(dest==='opacity')m.transparent=true
   }else delete g.links[dest]
  }
  update()
 }
 function disarm(){
  pending=null
  for(const port of outputs.values())port.classList.remove('armed')
  hint.textContent=''
  svg.querySelector('.preview')?.remove()
 }
 function dropMenu(e,from,dest){
  const reverse=dest!==undefined
  const coord=reverse?typeof dest!=='string'&&!dest.owner:vector(from)
  const choices=reverse
   ?coord?['uv','transform']:['image','colour','noise','ramp','mix','math','combine','range']
   :coord?['image','noise','transform']:['ramp','mix','math','separate','combine','range']
  const entries=choices.map(type=>({type,label:types[type]}))
  if(reverse&&!coord)for(const c of 'rgb')entries.push({type:'image',socket:c,label:'Texture · '+c.toUpperCase()})
  if(reverse&&!coord)for(const c of 'rgb')entries.push({type:'separate',socket:c,label:'Separate RGB · '+c.toUpperCase()})
  if(!reverse&&!coord){
   entries.find(item=>item.type==='range').label+=' · Value'
   for(const [socket,label] of rangeInputs.slice(1))entries.push({type:'range',socket,label:'Map Range · '+label})
   entries[2].label+=' · A'
   entries[4].label+=' · R'
   entries.push({type:'math',socket:'b',label:'Math · B'},{type:'combine',socket:'g',label:'Combine RGB · G'},{type:'combine',socket:'b',label:'Combine RGB · B'})
   entries[0].label+=' · Factor'
   entries[1].label+=' · A'
   entries.push({type:'mix',socket:'b',label:'Mix · B'},{type:'mix',socket:'mask',label:'Mix · Factor'})
  }
  openMenu({x:e.clientX,y:e.clientY},view.zoom,(type,point,socket)=>{
   const width=['mix','ramp','range'].includes(type)?181:159
   const node=create(type,point.x-(reverse?width:0),point.y-15)
   g.nodes.push(node)
   g.selection=new Set([node])
   if(reverse){
    pending=socket?split(node,socket):node
    connect(dest)
   }else{
    const key=coord?'uv':socket||({ramp:'mask',combine:'r',separate:'input',range:'input'}[type]||'a')
    node[key]=from
    if(type==='mix'||type==='math'||type==='combine')node.through=key
    update()
   }
  },entries)
 }
 function compatible(source,input){
  const coordinate=typeof input!=='string'&&!input.owner
  return vector(source)===coordinate&&!depends(source,input.owner||input)
 }
 function wireDrag(btn,from,dest){
  const reverse=dest!==undefined
  let start,original,anchor,marked,lifted
  function nearest(e){
   marked?.classList.remove('ready','blocked')
   marked=null
   let best=Infinity,hit
   function consider(port,source,input){
    const r=port.getBoundingClientRect()
    const x=r.left+r.width/2,y=r.top+r.height/2
    const d=Math.hypot(x-e.clientX,y-e.clientY)
    if(d>Math.max(14,r.width/2+5)||d>=best)return
    best=d
    marked=port
    hit={x,y,source,input,valid:compatible(source,input)}
   }
   if(!reverse||original)for(const [input,port] of inputs)consider(port,original||from,input)
   if(reverse)for(const [source,port] of outputs)consider(port,source,dest)
   if(hit)marked.classList.add(hit.valid?'ready':'blocked')
   return hit
  }
  function clean(){
   if(!start)return
   marked?.classList.remove('ready','blocked')
   lifted?.classList.remove('lifted')
   svg.querySelector('.preview')?.remove()
   window.removeEventListener('keydown',escape,true)
   window.removeEventListener('blur',cancel)
   start=marked=lifted=null
   if(workspace.dataset.gesture==='wire')delete workspace.dataset.gesture
  }
  function cancel(){
   if(!start)return
   const id=start.id
   clean()
   disarm()
   if(btn.hasPointerCapture(id))btn.releasePointerCapture(id)
  }
  function escape(e){
   if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel()}
  }
  btn.onpointerdown=e=>{
   if(e.button!==0)return
   if(!reverse){
    const wasArmed=pending===from
    disarm()
    if(wasArmed)return
    pending=from
    btn.classList.add('armed')
    hint.textContent=vector(from)?'Choose Vector':'Choose a channel, factor, A or B'
   }
   original=reverse&&(typeof dest==='string'?g.links[dest]:dest.owner?dest.owner[dest.key]:dest.uv)
   anchor=original?outputs.get(original):btn
   start={x:e.clientX,y:e.clientY,id:e.pointerId}
   workspace.dataset.gesture='wire'
   window.addEventListener('keydown',escape,true)
   window.addEventListener('blur',cancel)
   btn.setPointerCapture(e.pointerId)
  }
  const dragged=e=>start&&(start.moved ||= Math.hypot(e.clientX-start.x,e.clientY-start.y)>4)
  btn.onpointermove=e=>{
   if(!btn.hasPointerCapture(e.pointerId)||!dragged(e))return
   if(original&&!lifted){
    lifted=[...svg.querySelectorAll('path')].find(path=>path.edge?.dest===dest)
    lifted?.classList.add('lifted')
    hint.textContent='Drop on an input to reconnect or on empty space to disconnect'
   }
   const hit=nearest(e)
   const r=graph.getBoundingClientRect(),a=anchor.getBoundingClientRect()
   const x=(a.left+a.width/2-r.left)/view.zoom,y=(a.top+a.height/2-r.top)/view.zoom
   const u=((hit?.valid?hit.x:e.clientX)-r.left)/view.zoom,v=((hit?.valid?hit.y:e.clientY)-r.top)/view.zoom
   let cable=svg.querySelector('.preview')
   if(!cable){
    cable=document.createElementNS(svg.namespaceURI,'path')
    cable.setAttribute('class','preview')
    const coord=reverse?typeof dest!=='string'&&!dest.owner:vector(from)
    cable.setAttribute('stroke',coord?'#9bafff':'#e9b569')
    svg.append(cable)
   }
   const d=reverse&&!original?-45:45
   cable.setAttribute('d','M'+x+' '+y+' C'+(x+d)+' '+y+' '+(u-d)+' '+v+' '+u+' '+v)
  }
  btn.onlostpointercapture=btn.onpointercancel=cancel
  btn.onpointerup=e=>{
   if(!start||e.button!==0)return
   const target=document.elementFromPoint(e.clientX,e.clientY)
   const moved=dragged(e)
   const hit=moved&&nearest(e)
   clean()
   if(!moved){if(reverse)connect(dest);return}
   disarm()
   if(hit){
    if(!hit.valid||original&&hit.input===dest&&hit.source===original)return
    if(original&&hit.input!==dest){
     if(typeof dest==='string')delete g.links[dest]
     else if(dest.owner)dest.owner[dest.key]=null
     else dest.uv=null
    }
    pending=hit.source
    connect(hit.input)
    return
   }
   if(target&&workspace.contains(target)&&!target.closest('.block')){
    if(original)connect(dest)
    else dropMenu(e,from,dest)
   }
  }
 }
 function port(row,dest,label){
  const btn=el(row,'button','','socket input')
  btn.type='button'
  btn.ariaLabel='Input '+label
  btn.title=label+' · Drag into empty space to add a source'
  wireDrag(btn,null,dest)
  btn.onclick=e=>{e.preventDefault();if(e.detail===0)connect(dest)}
  inputs.set(dest,btn)
 }
 const tools=actions(g,blocks,svg,draw,refresh,update,add,disarm)
 function block(n,div){
  previewBlock(div,m,n,g,source)
  blocks.set(n,div)
  div.nodeRef=n
  div.classList.toggle("chosen",g.selection.has(n))
  const head=div.querySelector('b')
  head.onpointerdown=e=>{
   if(e.target!==head||e.button!==0||!g.selection.has(n))return
   const zoom=view.zoom
   let moved=false,detach=e.altKey
   const group=[...g.selection].map(node=>({node,x:node.x,y:node.y}))
   head.setPointerCapture(e.pointerId)
   div.style.zIndex=3
   head.onpointermove=ev=>{
    const dx=(ev.clientX-e.clientX)/zoom,dy=(ev.clientY-e.clientY)/zoom
    for(const start of group){
     start.node.x=start.x+dx
     start.node.y=start.y+dy
    }
    draw()
    moved ||= Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>3
    detach=e.altKey||ev.altKey
    if(moved&&!detach)tools.probe(ev)
    div.classList.toggle('detaching',moved&&detach&&n!==g.surface)
   }
   head.onpointerup=ev=>{
    if(!moved)return
    if(detach||ev.altKey)tools.detach()
    else tools.insert()
   }
   head.onlostpointercapture=()=>{head.onpointermove=null;div.style.zIndex='';div.classList.remove('detaching')}
  }
 }
 function add(type,point){
  if(point&&type!=='blend'){
   const n=create(type,point.x,point.y)
   g.nodes.push(n)
   g.selection=new Set([n])
   refresh()
   return
  }
  if(type==='blend'){
   const x=point?.x??14,y=point?.y??g.nodes.reduce((v,n)=>Math.max(v,n.y+(n.type==='noise'?325:255)),14)
   const mask=create('noise',x,y)
   const ramp=create('ramp',x+199,y,{mask})
   const blend=create('mix',x+421,y,{mask:ramp,a:g.links.color})
   g.nodes.push(mask,ramp,blend)
   g.links.color=blend
   if(point){
    if(g.surface.x<x+634&&g.surface.x+242>x&&g.surface.y<y+245&&g.surface.y+250>y)g.surface.x=x+646
    g.selection=new Set([mask,ramp,blend])
    update()
    return
   }
   Object.assign(g.surface,{x:660,y})
   const z=Math.min(1,(workspace.clientWidth-16)/914,(workspace.clientHeight-32)/310)
   Object.assign(view,{zoom:z,x:0,y:30-y*z})
   update()
   return
  }
  const col=type==='transform'?13:type==='uv'?-177:type==='ramp'||converter({type})?400:type==='mix'?625:202
  if(type==='ramp'||type==='mix'||converter({type}))g.surface.x=Math.max(g.surface.x,col+225)
  let y=14
  const height=t=>t==='noise'?325:t==='range'?235:t==='mix'||t==='math'?195:['ramp','transform'].includes(t)?260:155
  for(const other of g.nodes.filter(n=>Math.abs(n.x-col)<180).sort((a,b)=>a.y-b.y)){
   if(y<other.y+height(other.type)&&y+height(type)>other.y)y=other.y+height(other.type)
  }
  const n=create(type,col,y)
  g.nodes.push(n)
  refresh()
  $('frameNodes').click()
 }
 for(const btn of document.querySelectorAll('[data-add]'))btn.onclick=()=>add(btn.dataset.add)
 block(g.surface,box)
 for(const row of box.querySelectorAll('label'))port(row,row.dataset.key,channels[row.dataset.key][0])
 function numeric(div,label,value,min,max,step,change){
  const row=el(div,'label',label)
  const field=el(row,'input')
  Object.assign(field,{type:'number',min,max,step,value,ariaLabel:label})
  let last=value
  field.oninput=()=>{
   if(!Number.isFinite(field.valueAsNumber))return
   let v=Math.max(min,Math.min(max,field.valueAsNumber))
   if(step===1)v=Math.round(v)
   if(last===v)return
   last=v
   change(v)
   if(div.nodeRef.type==='transform')syncTransform(div.nodeRef)
   else if(converter(div.nodeRef))syncValues(div.nodeRef)
   else compile(m,g)
  }
  field.onchange=()=>{field.oninput();field.value=last;field.repaint()}
  return row
 }
 for(const n of g.nodes){
  const div=el(graph,'section',null,'block source '+n.type)
  const head=el(div,'b',types[n.type])
  const del=el(head,'button','×','del')
  del.title=del.ariaLabel='Remove '+types[n.type]+' node'
  del.onclick=()=>tools.remove([n])
  block(n,div)
  function outlet(n,channel){
  const output=el(div,'button',channel?channel.toUpperCase():'',channel?'socket rgb '+channel:'socket output')
  output.ariaLabel=channel?types[n.imageNode.type]+' '+channel.toUpperCase()+' output':types[n.type]+' output'
  output.title='Drag to an input or empty space, or click both sockets'
  outputs.set(n,output)
  wireDrag(output,n)
  }
  if(n.type!=='separate')outlet(n)
  if(n.type==='image'||n.type==='separate')for(const c of 'rgb')outlet(split(n,c),c)
  if(converter(n)){
   converterControls(n,div,port,update,el,numeric)
  }else if(composite(n)){
   blendControls(n,div,port,update,el)
  }else if(n.type==='transform'){
   port(el(div,'label','Vector'),n,'Vector')
   for(const [key,label] of Object.entries({offsetX:'Offset X',offsetY:'Offset Y',angle:'Rotation °',scaleX:'Scale X',scaleY:'Scale Y'})){
    numeric(div,label,n[key],-10000,10000,key==='angle'?.1:.01,v=>n[key]=v)
   }
  }else if(n.type==='uv'){
   const mode=el(div,'select')
   mode.ariaLabel='Projection'
   for(const name of ['UV','Triplanar'])mode.add(new Option(name,name,false,n.mode===name))
   mode.onchange=()=>{n.mode=mode.value;update()}
   numeric(div,'Scale',n.scale,.01,100,.1,v=>n.scale=v)
  }else if(n.type==='colour'){
   const field=el(el(div,'label','RGB'),'input')
   field.type='color';field.value=n.colour;field.ariaLabel='Colour input'
   field.oninput=()=>{n.colour=field.value;n.generated=null;compile(m,g)}
   field.onchange=refresh
  }else{
   const row=el(div,'label','Vector')
   el(row,'span',n.uv?.type==='transform'?'Transform':n.uv?.mode||'UV')
   port(row,n,'Vector')
   if(n.type==='image'){
    const menu=el(div,'select')
    menu.ariaLabel='Texture image'
    menu.add(new Option('Choose image…',''))
    for(const t of textures)menu.add(new Option(t.name||'Image '+t.id,t.id,false,n.image===t))
    menu.onchange=()=>{n.image=[...textures].find(t=>String(t.id)===menu.value);autoPack(g,m,n);update()}
    const file=el(div,'input')
    file.type='file';file.accept='image/png,image/jpeg,image/webp';file.hidden=true
    const load=el(div,'button','Open image…','browse')
    load.onclick=()=>file.click()
    file.onchange=async()=>{
     const f=file.files[0]
     if(!f)return
     try{
      const image=await loadImage(f)
      if(!g.nodes.includes(n))return
      n.image=image
      autoPack(g,m,n)
      update()
      window.dispatchEvent(new Event('viewer-image-loaded'))
     }catch{hint.textContent='Cannot read image'}
    }
   }else{
    const mode=el(div,'select')
    mode.ariaLabel='Noise type'
    for(const name of modes)mode.add(new Option(name,name,false,n.pattern===name))
    mode.onchange=()=>{n.pattern=mode.value;n.generated=null;update()}
    numeric(div,'Frequency',n.frequency,1,32,1,v=>{n.frequency=Math.round(v);n.generated=null})
    numeric(div,'Seed',n.seed,1,9999,1,v=>{n.seed=Math.round(v);n.generated=null})
    for(const key of controls[n.pattern]){
     const [label,,min,max,step]=settings[key]
     if(Array.isArray(min)){
      const option=el(div,'select')
      option.ariaLabel=option.title=label
      for(const value of min)option.add(new Option(value,value,false,n[key]===value))
      option.onchange=()=>{n[key]=option.value;n.generated=null;update()}
     }else numeric(div,label,n[key],min,max,step,v=>{n[key]=v;n.generated=null})
    }
   }
  }
 }
 for(const input of graph.querySelectorAll('input[type=number]'))nodeSlider(input)
 for(const field of graph.querySelectorAll('input[type=color]'))hexInput(field)
 draw()
 if(firstView&&g.nodes.length)$('frameNodes').click()
}

// Keep the editable recipe alongside the standard GLB texture fallback.
const exportGraphs=new WeakMap()
function dependsOnTri(n,seen=new Set()){
 if(!n||seen.has(n))return false
 seen.add(n)
 return n.type==='uv'&&n.mode==='Triplanar'||sockets(n).some(k=>dependsOnTri(n[k],seen))
}
export async function bakeScene(scene,renderer,size){
 const copies=new Map()
 const meshes=[],parts=new Map()
 scene.traverse(o=>{
  if(!o.isMesh)return
  meshes.push(o)
  ;[o.material].flat().forEach((mat,i)=>{
   if(!parts.has(mat))parts.set(mat,[])
   parts.get(mat).push({geometry:o.geometry,index:Array.isArray(o.material)?i:null})
  })
 })
 for(const mesh of meshes){
  const list=[]
  for(const mat of [mesh.material].flat()){
   const g=graphFor(mat)
   const flat=size&&mat.userData.viewerCreated&&!g.links.color&&!mat.map
   const recipes=Object.entries(g.links).filter(([key,n])=>{
    const coords=mapping(parentOf(n).uv)
    return composite(n)||n.type==='noise'||coords.transformed||coords.tri
   })
   if(!recipes.length&&!flat){list.push(mat);continue}
   if(!copies.has(mat)){
    const copy=mat.clone(),baked=[]
    for(const [key,n] of recipes){
     const coords=mapping(parentOf(n).uv)
     if(nativeChannel(key,n)&&!coords.transformed&&!coords.tri)continue
     if(!size)continue
     const tri=dependsOnTri(n)
     copy[channels[key][1]]=await changedMap(g,key,n,()=>
      bakeMap(renderer,n,['color','emissive'].includes(key),source,size,tri?parts.get(mat):[]))
     baked.push(key)
    }
    if(flat){
     const colour=mat.color.getHexString()
     copy.map=await changedMap(g,'flat',{type:'colour',colour},()=>{
      const c=document.createElement('canvas')
      c.width=c.height=size
      const ctx=c.getContext('2d')
      ctx.fillStyle='#'+colour
      ctx.fillRect(0,0,size,size)
      const map=new CanvasTexture(c)
      map.name=mat.name+' Base Color'
      map.colorSpace=SRGBColorSpace
      map.flipY=false
      return map
     })
     copy.userData.viewerFlatColor=colour
     copy.color.set(0xffffff)
    }
    const {metalness,roughness}=g.links
    if(nativeChannel('metalness',metalness)&&nativeChannel('roughness',roughness)&&metalness.imageNode===roughness.imageNode&&!baked.includes('metalness')&&!baked.includes('roughness')){
     copy.metalnessMap=copy.roughnessMap
    }
    copies.set(mat,copy)
    if(recipes.length)exportGraphs.set(copy,{g,baked})
   }
   list.push(copies.get(mat))
  }
  mesh.material=Array.isArray(mesh.material)?list:list[0]
 }
}
export async function writeGraph(writer,mat,def){
 const {g,baked}=exportGraphs.get(mat)||{}
 if(!g)return
 const nodes=[],links={},indices=new Map()
 async function visit(n){
  if(indices.has(n))return indices.get(n)
  const data={}
  if(n.type==='noise')Object.assign(data,noiseSettings(n))
  for(const k of ['type','x','y','colour','scale','mode','seed','frequency','low','high','method','blendMode','left','right','factor','pattern','component','through',...mathFields,...Object.keys(transformDefaults)])data[k]=n[k]
  for(const k of sockets(n))if(n[k])data[k]=await visit(n[k])
  if(n.type==='image'&&n.image){
   const t=n.image
   data.texture=await writer.processTextureAsync(t)
   data.transform=[...t.repeat,...t.offset,t.rotation,t.channel]
  }
  const i=nodes.push(data)-1
  indices.set(n,i)
  return i
 }
 for(const [key,n] of Object.entries(g.links))links[key]=await visit(n)
 def.extras??={}
 def.extras.viewerBlend={nodes,links,baked,x:g.surface.x,y:g.surface.y}
}

export async function readGraph(parser,m){
 const data=m.userData.viewerBlend
 delete m.userData.viewerBlend
 if(!data||!Array.isArray(data.nodes)||data.nodes.length>256||!data.links)return
 const number=(v,min,max,d)=>Number.isFinite(v)?Math.max(min,Math.min(v,max)):d
 const pos=v=>number(v,-20000,20000,14)
 const g={surface:create('surface',pos(data.x),pos(data.y)),nodes:[],links:{},managed:new Set(),owned:new Map()}
 const decoded=[]
 for(const raw of data.nodes){
  if(!raw||!['range','math','combine','separate','transform','uv','noise','image','colour','ramp','mix','split'].includes(raw.type))return
  if(raw.type==='split'){
   if(!Number.isInteger(raw.imageNode)||!['image','separate'].includes(decoded[raw.imageNode]?.type)||!['r','g','b'].includes(raw.component))return
   decoded.push(split(decoded[raw.imageNode],raw.component))
   continue
  }
  const n=create(raw.type,pos(raw.x),pos(raw.y))
  for(const k of ['colour','left','right'])if(/^#[0-9a-f]{6}$/i.test(raw[k]))n[k]=raw[k]
  if(n.type==='transform')for(const [k,v] of Object.entries(transformDefaults))n[k]=number(raw[k],-10000,10000,v)
  n.mode=raw.mode==='Triplanar'?raw.mode:'UV'
  n.scale=number(raw.scale,.01,100,1)
  n.frequency=Math.round(number(raw.frequency,1,32,6))
  if(n.type==="noise")Object.assign(n,noiseSettings(raw))
  if(modes.includes(raw.pattern))n.pattern=raw.pattern
  n.seed=number(raw.seed,1,9999,1)
  if(converter(n)){
   if(n.type==='range'){
    n.clamp=raw.clamp!==false
    for(const [,,k,v] of rangeInputs)n[k]=number(raw[k],-10000,10000,v)
   }
   if(n.type==='math'){
    if(operations.includes(raw.operation))n.operation=raw.operation
    n.clamp=raw.clamp===true
    for(const k of ['valueA','valueB'])n[k]=number(raw[k],-10000,10000,.5)
   }
   if(n.type==='combine')for(const k of ['red','green','blue'])n[k]=number(raw[k],0,1,0)
   if(sockets(n).includes(raw.through))n.through=raw.through
  }else if(composite(n)){
   if(n.type==='mix'&&['mask','a','b'].includes(raw.through))n.through=raw.through
   if(n.type==='mix'&&blendModes.includes(raw.blendMode))n.blendMode=raw.blendMode
   n.method=['Smooth','Step'].includes(raw.method)?raw.method:'Linear'
   n.factor=number(raw.factor,0,1,.5)
   n.low=number(raw.low,0,.999,0)
   n.high=number(raw.high,n.low+.001,1,1)
  }
  for(const key of sockets(n)){
   if(raw[key]==null)continue
   const other=decoded[raw[key]]
   if(!Number.isInteger(raw[key])||!other||(key==='uv')!==vector(other))return
   n[key]=other
  }
  if(n.type==='image'&&Number.isInteger(raw.texture)){
   if(!parser.json.textures?.[raw.texture])return
   const tex=await parser.getDependency('texture',raw.texture)
   if(!tex)return
   n.image=tex.clone()
   const t=raw.transform
   if(Array.isArray(t)&&t.length===6&&t.every(Number.isFinite)){
    n.image.repeat.set(t[0],t[1])
    n.image.offset.set(t[2],t[3])
    n.image.rotation=t[4]
    n.image.channel=t[5]
   }
  }
  g.nodes.push(n)
  decoded.push(n)
 }
 for(const [k,i] of Object.entries(data.links)){
  if(!Object.hasOwn(channels,k)||!Number.isInteger(i)||!decoded[i]||vector(decoded[i]))return
  g.links[k]=decoded[i]
  const fallback=m[channels[k][1]]
  const wasBaked=Array.isArray(data.baked)?data.baked.includes(k):composite(decoded[i])||decoded[i].type==='noise'
  if(fallback&&wasBaked)rememberMap(g,k,decoded[i],fallback)
 }
 graphs.set(m,g)
 compile(m,g)
}
