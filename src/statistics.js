const format=new Intl.NumberFormat('en-US')
const panel=document.getElementById('sceneStats')
const counters=Array.from(panel.querySelectorAll('b'))
export function updateStats(assets){
 const materials=new Set()
 let triangles=0,objects=0,instances=0
 for(const {root} of assets)root.traverseVisible(o=>{
  if(o.isCamera||o.isLight){objects++;return}
  if(!o.isMesh&&!o.isLine&&!o.isPoints&&!o.isSprite)return
  const copies=o.isInstancedMesh?o.count:1
  if(!copies)return
  const g=o.geometry
  const total=g?.index?.count??g?.attributes.position?.count??0
  const range=g?.drawRange||{start:0,count:total}
  let drawn=false
  function include(material,start,count){
   if(!material?.visible)return
   const first=Math.max(0,range.start,start)
   const end=Math.min(total,range.start+range.count,start+count)
   if(end<=first)return
   drawn=true
   materials.add(material)
   if(o.isMesh)triangles+=Math.floor((end-first)/3)*copies
  }
  if(Array.isArray(o.material)){
   for(const group of g.groups)include(o.material[group.materialIndex],group.start,group.count)
  }else include(o.material,0,total)
  if(drawn){
   objects++
   if(o.isInstancedMesh)instances+=copies
  }
 })
 counters.forEach((element,i)=>{
  const text=format.format([triangles,objects,materials.size,instances][i])
  if(element.textContent!==text)element.textContent=text
 })
}
