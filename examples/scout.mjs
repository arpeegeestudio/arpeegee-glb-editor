// Generate the animated demo offline with node examples/scout.mjs.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {writeFile} from 'node:fs/promises'

globalThis.FileReader=class {
 async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
}
const scene=new T.Scene(),bot=new T.Group()
bot.name='Scout'
scene.add(bot)
function paint(name,color,metalness=.2,roughness=.34,emissive=0){
 return new T.MeshStandardMaterial({name,color,metalness,roughness,emissive})
}
const sun=paint('Saffron',0xff8a15),white=paint('Porcelain',0xe8f0ed)
const ink=paint('Carbon',0x172239,.55),glass=paint('Visor',0x092439,.6,.16)
const mint=paint('Beacon',0x33ffee,.1,.2,0x0ccbbc)
function add(name,geo,mat,x,y,z,parent=bot){
 const part=new T.Mesh(geo,mat)
 part.name=name
 part.position.set(x,y,z)
 parent.add(part)
 return part
}
const box=(x,y,z,r)=>new RoundedBoxGeometry(x,y,z,4,r)
const disc=(r,h)=>new T.CylinderGeometry(r,r,h,64)
add('Shell',box(2.6,1.8,1.85,.56),sun,0,0,0)
add('Faceplate',box(2.24,1.36,.62,.3),ink,0,.03,.69)
add('Glass',box(2.1,1.22,.58,.28),glass,0,.03,.756)
add('Receiver',disc(.19,.13),ink,.72,.91,-.21)
add('Aerial',disc(.04,.48),white,.72,1.18,-.21)
add('Signal',new T.SphereGeometry(.125,32,20),mint,.72,1.43,-.21)
add('Motor',disc(.7,.19),ink,0,-.93,0)
add('Thruster',disc(.59,.11),mint,0,-1.06,0)
for(const side of [-1,1]){
 const tag=side===1?'R':'L'
 add('Eye_'+tag,box(.23,.52,.13,.065),mint,side*.44,.07,1.04)
 add('Joint_'+tag,disc(.51,.28),ink,side*1.28,0,0).rotation.z=Math.PI/2
 add('Pod_'+tag,box(.56,1.27,1.18,.27),white,side*1.58,0,0)
 add('Hub_'+tag,disc(.345,.08),ink,side*1.85,0,0).rotation.z=Math.PI/2
 add('Ring_'+tag,new T.TorusGeometry(.24,.034,12,48),mint,side*1.899,0,0).rotation.y=Math.PI/2
 for(let i=0;i<3;i++)add('Vent_'+tag+i,box(.12,.03,.42,.015),ink,side*(.18+i*.19),.9,.05)
}
add('Dock',disc(1.86,.18),ink,0,-1.85,0,scene)
add('Landing_pad',disc(1.71,.045),white,0,-1.74,0,scene)
add('Guide',new T.TorusGeometry(1.36,.03,10,80),sun,0,-1.71,0,scene).rotation.x=Math.PI/2
const tracks=[new T.VectorKeyframeTrack('Scout.position',[0,1.5,3],[0,0,0,0,.29,0,0,0,0],T.InterpolateSmooth)]
const data=await new GLTFExporter().parseAsync(scene,{binary:true,animations:[new T.AnimationClip('Hover',3,tracks)]})
await writeFile(new URL('Scout.glb',import.meta.url),new Uint8Array(data))
