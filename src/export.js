import {compress} from './compression.js'
import {decompress} from 'three/addons/utils/WebGPUTextureUtils.js'
import {bakeScene,writeGraph} from './material-graph.js'
import {Scene,PropertyBinding} from 'three/webgpu'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {clone} from 'three/addons/utils/SkeletonUtils.js'
import {editable} from './offsets.js'

// Capture the default pose before the mixer samples its first frame.
export function remember(a){
 a.bindings=new Map()
 for(const clip of a.clips)for(const track of clip.tracks){
  const {nodeName,propertyName}=PropertyBinding.parseTrackName(track.name)
  const node=PropertyBinding.findNode(a.root,nodeName)
  if(!node)continue
  const value=node[propertyName]
  a.bindings.set(track,{node,propertyName,rest:value?.clone?.()||value?.slice?.()})
 }
}

function snapshot(a,scene,animations,prefix){
 const copy=clone(a.root),pairs=new Map()
 function pair(src,dst){
  pairs.set(src,dst)
  src.children.forEach((child,i)=>pair(child,dst.children[i]))
 }
 pair(a.root,copy)
 copy.name=copy.name||a.name.replace(/\.gl(b|tf)$/i,'')
 scene.add(copy)
 for(const [src,dst] of pairs){
  if(!src.visible)dst.userData.viewerHidden=true
  else delete dst.userData.viewerHidden
  if(src.isPerspectiveCamera)dst.fov=src.getEffectiveFOV()
  if(src.isOrthographicCamera){
   // Compensate for r186's orthographic full-extents serialization.
   dst.right=src.right/(2*src.zoom)
   dst.top=src.top/(2*src.zoom)
  }
  if(src.isCamera)dst.zoom=1
  const pivot=editable(src)
  if(pivot!==src){
   const parent=pairs.get(pivot)
   const inverse=dst.parent
   if(parent.position.clone().add(inverse.position).lengthSq()<1e-14 &&
      parent.quaternion.w===1 && parent.scale.toArray().every(v=>v===1)){
    parent.parent.add(dst)
    parent.removeFromParent()
   }else{
    parent.name=(src.name||src.type)+' offset'
    inverse.name='Pivot compensation'
   }
  }
 }
 for(const source of a.clips){
  const clip=source.clone()
  if(prefix)clip.name=copy.name+' / '+source.name
  clip.tracks=clip.tracks.filter((_,i)=>{
   const track=source.tracks[i]
   const binding=a.bindings.get(track)
   if(!binding)throw Error('Missing animation target '+track.name)
   const {node,propertyName,rest}=binding
   const target=pairs.get(node)
   if(!target)return false
   if(rest?.isQuaternion||rest?.isVector3)target[propertyName].copy(rest)
   else if(Array.isArray(rest))target[propertyName]=rest.slice()
   // Names often repeat across imports. Bind each track to its clone.
   clip.tracks[i].name=target.uuid+'.'+propertyName
   return true
  })
  if(clip.tracks.length)animations.push(clip)
 }
}

export async function save(assets,renderer,options,report){
 const scene=new Scene(),animations=[]
 for(const a of assets)snapshot(a,scene,animations,assets.length>1)
 scene.updateMatrixWorld(true)
 await bakeScene(scene,renderer,options.size)
 // glTF only standardizes alpha inside the base-colour texture. Keep a
 // separate opacity source accessible to the viewer without altering RGB.
 const exporter=new GLTFExporter()
 exporter.setTextureUtils({decompress:async(t,size)=>{
  const raw=await decompress(t,size)
  raw.flipY=false
  return raw
 }})
 exporter.register(writer=>({
  async writeMaterialAsync(mat,def){
   await writeGraph(writer,mat,def)
   if(!mat.alphaMap)return
   def.extras??={}
   def.extras.viewerAlphaTexture=await writer.processTextureAsync(mat.alphaMap)
  }
 }))
 const raw=await exporter.parseAsync(scene,{binary:true,animations,onlyVisible:false,trs:true})
 const bytes=await compress(raw,options,report)
 const url=URL.createObjectURL(new Blob([bytes],{type:'model/gltf-binary'}))
 const link=document.createElement('a')
 link.href=url
 link.download=(assets.length===1?assets[0].name.replace(/\.gl(b|tf)$/i,''):'Scene')+'-edited.glb'
 document.body.append(link)
 link.click()
 link.remove()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
}
