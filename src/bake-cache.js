import {mathFields} from './math-node.js'
import {controls} from './patterns.js'
import {sockets} from './blend.js'
import {transformDefaults} from './mapping.js'

// Only include parameters affecting pixels, never editor position or selection.
const fields=[...mathFields,'type','component','colour','mode','scale','frequency','pattern','seed','low','high','method','blendMode','factor','left','right',...Object.keys(transformDefaults)]
function fingerprint(root){
 const ids=new Map(),rows=[]
 function visit(n){
  if(!n)return null
  if(ids.has(n))return ids.get(n)
  const id=rows.length
  ids.set(n,id)
  const row=fields.map(k=>n[k])
  if(n.type==='noise')for(const key of controls[n.pattern])row.push(n[key])
  rows.push(row)
  if(n.image)row.push(n.image.uuid,n.image.version)
  for(const key of sockets(n))row.push(visit(n[key]))
  return id
 }
 visit(root)
 return JSON.stringify(rows)
}
export function rememberMap(g,key,n,map){
 g.bakes??=new Map()
 g.bakes.set(key,{signature:fingerprint(n),map})
}
export async function changedMap(g,key,n,render){
 const signature=fingerprint(n)
 const last=g.bakes?.get(key)
 if(last?.signature===signature)return last.map
 const map=await render()
 g.bakes??=new Map()
 g.bakes.set(key,{signature,map})
 return map
}
