// A channel is a virtual source attached to one image, not another visible block.
const components=new WeakMap()
export function split(image,component){
 if(!components.has(image))components.set(image,{})
 const map=components.get(image)
 return map[component]??={type:'split',imageNode:image,component}
}
export const parentOf=n=>n?.type==='split'?n.imageNode:n
export function redirect(n,copies){
 if(!n)return n
 if(n.type==='split')return split(copies.get(n.imageNode)||n.imageNode,n.component)
 return copies.get(n)||n
}
const packs={
 MRO:['metalness','roughness','opacity'],
 ORM:['ao','roughness','metalness'],
 ARM:['ao','roughness','metalness'],
 RMA:['roughness','metalness','ao'],
 MRA:['metalness','roughness','ao'],
 RMO:['roughness','metalness','opacity'],
 OMR:['ao','metalness','roughness'],
 METALLICROUGHNESS:[null,'roughness','metalness']
}
export function packed(name){
 const tokens=(name||'').toUpperCase().split(/[^A-Z]+/)
 for(const word of tokens)if(Object.hasOwn(packs,word))return packs[word]
 return null
}
export function autoPack(g,m,n){
 const layout=packed(n.image?.name)
 if(!layout)return
 layout.forEach((dest,i)=>{
  if(!dest||g.links[dest])return
  g.links[dest]=split(n,'rgb'[i])
  if(dest==='opacity')m.transparent=true
  if(dest==='metalness'&&!m.metalness)m.metalness=1
 })
}
