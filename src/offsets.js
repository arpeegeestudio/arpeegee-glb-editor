import * as T from 'three/webgpu'

// Keep animation tracks on their original nodes. An editable parent applies
// the user's offset around the object's pivot without changing the clip.
const targets=new WeakMap()
const children=new WeakMap()
export const editable=o=>targets.get(o)||o
export const listed=o=>children.get(o)||o.children
export function prepare(root,clips){
 const animated=new Set()
 for(const clip of clips)for(const track of clip.tracks){
  const binding=T.PropertyBinding.parseTrackName(track.name)
  if(['position','quaternion','scale'].includes(binding.propertyName)){
   const node=T.PropertyBinding.findNode(root,binding.nodeName)
   if(node)animated.add(node)
  }
 }
 const nodes=[]
 root.traverse(o=>{nodes.push(o);children.set(o,[...o.children])})
 for(const o of nodes){
  if(o.userData.viewerHidden===true)o.visible=false
  if(o===root)continue
  if(o.isSkinnedMesh && o.bindMode===T.AttachedBindMode){
   // The default attached skin cancels the mesh's own matrix every frame.
   // Keep the unedited mesh transform in the bind inverse so a local edit
   // moves the skin, while the parent rig still drives it exactly once.
   o.updateMatrix()
   const rest=o.matrix.clone()
   if(Array.isArray(o.userData.viewerSkinRest)&&o.userData.viewerSkinRest.length===16)rest.fromArray(o.userData.viewerSkinRest)
   o.userData.viewerSkinRest=rest.toArray()
   const update=o.updateMatrixWorld
   o.updateMatrixWorld=function(force){
    update.call(this,force)
    if(this.parent)this.bindMatrixInverse.multiplyMatrices(this.parent.matrixWorld,rest).invert()
   }
   continue
  }
  if(!animated.has(o))continue
  const pivot=new T.Group(),inverse=new T.Group()
  pivot.position.copy(o.position)
  inverse.position.copy(o.position).negate()
  o.parent.add(pivot)
  pivot.add(inverse)
  inverse.add(o)
  targets.set(o,pivot)
 }
}
