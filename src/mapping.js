import {uniform,uv,vec2,vec3,texture,positionLocal,normalLocal,positionGeometry,normalGeometry} from 'three/tsl'

export const vector=n=>n?.type==='uv'||n?.type==='transform'
export const transformDefaults={offsetX:0,offsetY:0,angle:0,scaleX:1,scaleY:1}
// Keep a transform's live shader inputs shared across all its consumers.
const transforms=new WeakMap()
export function syncTransform(t){
 if(!transforms.has(t))transforms.set(t,{sx:uniform(1),sy:uniform(1),x:uniform(0),y:uniform(0),c:uniform(1),s:uniform(0)})
 const u=transforms.get(t),angle=t.angle*Math.PI/180
 u.sx.value=t.scaleX
 u.sy.value=t.scaleY
 u.x.value=t.offsetX
 u.y.value=t.offsetY
 u.c.value=Math.cos(angle)
 u.s.value=Math.sin(angle)
 return u
}
export function mapping(node){
 const stack=[]
 while(node?.type==='transform'){stack.unshift(node);node=node.uv}
 const tri=node?.mode==='Triplanar'
 const scale=node?.scale??1
 function apply(p){
  let q=p.mul(scale)
  for(const t of stack){
   const {sx,sy,c,s,x,y}=syncTransform(t)
   const v=q.mul(vec2(sx,sy))
   q=vec2(v.x.mul(c).sub(v.y.mul(s)),v.x.mul(s).add(v.y.mul(c))).add(vec2(x,y))
  }
  return q
 }
 function project(sample,channel=0,bake=false){
  if(!tri||bake===true)return sample(apply(uv(bake===true?0:channel)))
  const w=(bake==='mesh'?normalGeometry:normalLocal).abs()
  const weights=w.div(w.dot(vec3(1)).max(.00001))
  const p=bake==='mesh'?positionGeometry:positionLocal
  return sample(apply(p.yz)).mul(weights.x)
   .add(sample(apply(p.zx)).mul(weights.y))
   .add(sample(apply(p.xy)).mul(weights.z))
 }
 return {tri,scale,project,transformed:stack.length>0}
}
export function mappedTexture(map,node,bake=false){
 const coords=mapping(node)
 map.updateMatrix()
 const matrix=map.matrix
 return coords.project(p=>{
  const v=vec3(p,1)
  const e=matrix.elements
  return texture(map,vec2(v.dot(vec3(e[0],e[3],e[6])),v.dot(vec3(e[1],e[4],e[7]))))
 },map.channel,bake)
}
