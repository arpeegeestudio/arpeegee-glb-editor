import {rangeInputs,converter,convert,converterDefaults} from './math-node.js'
import {mapping,mappedTexture} from './mapping.js'
import {Scene,Mesh,OrthographicCamera,DoubleSide,Color,CanvasTexture,RenderTarget,NodeMaterial,QuadMesh,SRGBColorSpace,NoColorSpace,RepeatWrapping} from 'three/webgpu'
import {uv,vec2,vec3,vec4,float,mix,step,uniform,sRGBTransferOETF} from 'three/tsl'

export const composite=n=>converter(n)||n?.type==='mix'||n?.type==='ramp'||n?.type==='split'
const rangeSockets=rangeInputs.map(row=>row[0])
export const sockets=n=>n.type==='range'?rangeSockets:n.type==='math'?['a','b']:n.type==='combine'?['r','g','b']:n.type==='separate'?['input']:n.type==='split'?['imageNode']:n.type==='mix'?['mask','a','b']:n.type==='ramp'?['mask']:['uv']
export function depends(n,target,seen=new Set()){
 if(n===target)return true
 if(!n||seen.has(n))return false
 seen.add(n)
 return sockets(n).some(key=>depends(n[key],target,seen))
}
export const blendModes=['Mix','Darken','Multiply','Burn','Lighten','Screen','Dodge','Add','Overlay','Soft Light','Linear Light','Difference','Exclusion','Subtract','Divide']

// Both preview and GLB baking use this same linear RGB expression.
function blendRGB(mode,a,b){
 const one=vec3(1)
 switch(mode){
  case 'Darken':return a.min(b)
  case 'Multiply':return a.mul(b)
  case 'Burn':return one.sub(one.sub(a).div(b.max(.000001))).clamp()
  case 'Lighten':return a.max(b)
  case 'Screen':return one.sub(one.sub(a).mul(one.sub(b)))
  case 'Dodge':return a.div(one.sub(b).max(.000001)).clamp()
  case 'Add':return a.add(b)
  case 'Overlay':return mix(a.mul(b).mul(2),one.sub(one.sub(a).mul(one.sub(b)).mul(2)),step(vec3(.5),a))
  case 'Soft Light':return a.mul(a).add(a.mul(one.sub(a)).mul(b).mul(2))
  case 'Linear Light':return a.add(b.mul(2)).sub(1)
  case 'Difference':return a.sub(b).abs()
  case 'Exclusion':return a.add(b).sub(a.mul(b).mul(2))
  case 'Subtract':return a.sub(b)
  case 'Divide':return mix(a,a.div(b.max(.000001)),step(vec3(.000001),b))
  default:return b
 }
}

export function defaults(type){
 if(converter({type}))return converterDefaults(type)
 return {blendMode:'Mix',low:0,high:1,method:'Linear',factor:.5,left:'#000000',right:'#ffffff'}
}
const weights=vec3(.2126,.7152,.0722)
const parameters=new WeakMap()
function params(n){
 if(!parameters.has(n)){
  parameters.set(n,{low:uniform(n.low),high:uniform(n.high),factor:uniform(n.factor),
   left:uniform(new Color(n.left)),right:uniform(new Color(n.right))})
 }
 return parameters.get(n)
}
export function adjust(n){
 const u=params(n)
 for(const k of ['low','high','factor'])u[k].value=n[k]
 for(const k of ['left','right'])u[k].value.set(n[k])
}

// Masks use linear data. A and B use the destination channel's colour space.
export function expression(root,rgb,source,owned,bake=false){
 const cache=[new Map(),new Map()]
 function visit(n,colour){
  const stored=cache[+colour]
  if(stored.has(n))return stored.get(n)
  let result
  if(n.type==='split'){
   const channel=visit(n.imageNode,n.imageNode.type==='separate'&&colour)[n.component]
   result=vec4(vec3(channel),1)
  }else if(converter(n)){
   result=convert(n,visit,colour)
  }else if(composite(n)){
   const p=params(n)
   let f=n.mask?visit(n.mask,false).rgb.dot(weights).clamp():p.factor
   if(n.type==='ramp'){
    f=f.sub(p.low).div(p.high.sub(p.low).max(.00001)).clamp()
    if(n.method==='Smooth')f=f.mul(f).mul(float(3).sub(f.mul(2)))
    if(n.method==='Step')f=step(.5,f)
   }
   const a=n.a?visit(n.a,colour):vec4(p.left,1)
   const b=n.b?visit(n.b,colour):vec4(p.right,1)
   result=n.type==='mix'&&n.blendMode!=='Mix'
    ?vec4(mix(a.rgb,blendRGB(n.blendMode,a.rgb,b.rgb),f),a.a)
    :mix(a,b,f)
  }else{
   const src=source(n)
   if(!src)return vec4(1,1,1,1)
   const map=src.clone()
   owned.push(map)
   map.colorSpace=colour&&n.type!=='noise'?SRGBColorSpace:NoColorSpace
   const {tri,scale,transformed}=mapping(n.uv)
   if(tri||transformed||scale!==1)map.wrapS=map.wrapT=RepeatWrapping
   map.needsUpdate=true
   result=mappedTexture(map,n.uv,bake)
  }
  stored.set(n,result)
  return result
 }
 return visit(root,rgb)
}

// Export a standard UV texture as a fallback for readers without graph support.
export async function bakeMap(renderer,root,rgb,source,size=1024,parts=[]){
 const owned=[]
 const target=new RenderTarget(size,size,{depthBuffer:false})
 const material=new NodeMaterial()
 const meshBake=parts.length&&parts.every(({geometry:g})=>g.attributes.uv&&g.attributes.normal)
 const value=expression(root,rgb,source,owned,meshBake?'mesh':true)
 material.fragmentNode=rgb?vec4(sRGBTransferOETF(value.rgb.clamp()),value.a):value
 material.toneMapped=false
 let render
 if(meshBake){
  // Rasterize UV0 while sampling rest-pose local positions and normals.
  material.vertexNode=vec4(uv().mul(vec2(2,-2)).add(vec2(-1,1)),0,1)
  material.side=DoubleSide
  material.depthTest=material.depthWrite=false
  const scene=new Scene(),camera=new OrthographicCamera()
  for(const {geometry,index} of parts){
   const mats=index==null?material:Array.from({length:index+1},(_,i)=>i===index?material:undefined)
   const obj=new Mesh(geometry,mats)
   obj.frustumCulled=false
   scene.add(obj)
  }
  render=()=>renderer.render(scene,camera)
 }else{
  const quad=new QuadMesh(material)
  render=()=>quad.render(renderer)
 }
 const prev=renderer.getRenderTarget()
 try{
  try{renderer.setRenderTarget(target);render()}
  finally{renderer.setRenderTarget(prev)}
  const pixels=await renderer.readRenderTargetPixelsAsync(target,0,0,size,size)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d')
  const data=ctx.createImageData(size,size)
  for(let y=0;y<size;y++){
   const start=(renderer.backend.isWebGPUBackend?y:size-1-y)*size*4
   data.data.set(pixels.subarray(start,start+size*4),y*size*4)
  }
  ctx.putImageData(data,0,0)
  const map=new CanvasTexture(canvas)
  map.flipY=false
  map.colorSpace=rgb?SRGBColorSpace:NoColorSpace
  map.name='Baked '+root.type
  return map
 }finally{
  target.dispose()
  material.dispose()
  owned.forEach(t=>t.dispose())
 }
}

export function blendControls(n,div,port,update,el){
 const ramp=n.type==='ramp'
 if(!ramp){
  const menu=el(div,'select')
  menu.ariaLabel=menu.title='Blending mode'
  for(const name of blendModes)menu.add(new Option(name,name,false,n.blendMode===name))
  menu.onchange=()=>{n.blendMode=menu.value;update()}
 }
 const gradient=el(div,'div',null,'gradient')
 const handles={}
 function preview(){
  const l=ramp?n.low*100:0,h=ramp?n.high*100:100
  const stop=n.method==='Step'?(l+h)/2:null
  gradient.style.background='linear-gradient(to right,'+n.left+' '+(stop??l)+'%,'+n.right+' '+(stop??h)+'%)'
  for(const [key,handle] of Object.entries(handles)){
   handle.style.left=(100*n[key])+'%'
   handle.style.backgroundColor=key==='low'?n.left:n.right
   handle.setAttribute('aria-valuenow',n[key])
  }
  adjust(n)
 }
 function colour(text,key,input){
  const row=el(div,'label',text)
  if(input)port(row,{owner:n,key:input},text)
  const field=el(row,'input')
  field.type='color';field.ariaLabel=(ramp?'Ramp ':'Mix ')+text
  field.value=n[key];field.disabled=!!n[input]
  field.oninput=()=>{n[key]=field.value;preview()}
 }
 function slider(text,key,isInput){
  const row=el(div,'label',text)
  if(isInput)port(row,{owner:n,key:'mask'},text)
  const field=el(row,'input')
  Object.assign(field,{type:'number',min:0,max:1,step:.001,value:n[key],ariaLabel:(ramp?'Ramp ':'Mix ')+text})

  if(key==='low'||key==='high'){
   const handle=handles[key]=el(gradient,'button',null,'rampHandle')
   handle.ariaLabel='Ramp '+text+' handle'
   handle.title='Drag to adjust · Shift for precision'
   handle.setAttribute('role','slider')
   handle.setAttribute('aria-valuemin',0)
   handle.setAttribute('aria-valuemax',1)
   const change=v=>{field.value=+Math.max(0,Math.min(1,v)).toFixed(3);field.oninput();field.repaint?.()}
   handle.onkeydown=e=>{
    if(['ArrowLeft','ArrowRight'].includes(e.key)){
     e.preventDefault()
     change(n[key]+(e.key==='ArrowRight'?1:-1)*(e.shiftKey ? .001 : .01))
    }
   }
   handle.onpointerdown=e=>{
    e.preventDefault()
    handle.setPointerCapture(e.pointerId)
    const bounds=gradient.getBoundingClientRect()
    let x=e.clientX,value=n[key]
    handle.classList.add('sliding')
    handle.onpointermove=ev=>{
     if(ev.pointerId!==e.pointerId)return
     value+=(ev.clientX-x)*(ev.shiftKey ? .1 : 1)/bounds.width
     x=ev.clientX
     value=key==='low'?Math.max(0,Math.min(n.high-.001,value)):Math.min(1,Math.max(n.low+.001,value))
     change(value)
    }
    handle.onlostpointercapture=()=>{
     handle.classList.remove('sliding')
     handle.onpointermove=null
    }
   }
  }
  field.disabled=!!(isInput&&n.mask)
  if(field.disabled){field.hidden=true;el(row,'small','Map')}
  field.oninput=()=>{
   if(!Number.isFinite(field.valueAsNumber))return
   let value=Math.min(1,Math.max(0,field.valueAsNumber))
   if(key==='low')value=Math.min(value,n.high-.001)
   if(key==='high')value=Math.max(value,n.low+.001)
   n[key]=value
   if(field.classList.contains('sliding'))field.value=+value.toFixed(3)
   preview()
  }
  field.onchange=()=>{field.value=n[key];field.repaint()}
 }
 slider('Factor','factor',true)
 if(ramp){
  const method=el(div,'select')
  method.ariaLabel='Ramp interpolation'
  for(const name of ['Linear','Smooth','Step'])method.add(new Option(name,name,false,name===n.method))
  method.onchange=()=>{n.method=method.value;update()}
  slider('Start','low')
  slider('End','high')
  colour('Low','left')
  colour('High','right')
 }else{
  colour('A','left','a')
  colour('B','right','b')
 }
 preview()
}
