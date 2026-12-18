import basisJS from '../node_modules/ktx2-encoder/dist/basis/basis_encoder.js?raw'
import basisWasm from '../node_modules/ktx2-encoder/dist/basis/basis_encoder.wasm?url&inline'
import dracoJS from '../node_modules/draco3dgltf/draco_encoder_gltf_nodejs.js?raw'
import dracoWasm from '../node_modules/draco3dgltf/draco_encoder.wasm?url&inline'
import code from './encode-worker.js?raw'

export async function compress(bytes,{ktx,draco},report){
 if(!ktx&&!draco)return bytes
 const binary=async url=>new Uint8Array(await (await fetch(url)).arrayBuffer())
 const sources=['const scriptUrl=self.location.href;\n']
 if(ktx)sources.push(basisJS.replace('export default BASIS;','').replaceAll(/import\.meta\.url/g,'scriptUrl'),'\n')
 if(draco)sources.push(dracoJS,'\n')
 sources.push(code)
 const url=URL.createObjectURL(new Blob(sources,{type:'text/javascript'}))
 const worker=new Worker(url)
 try{
  const basis=ktx?await binary(basisWasm):null
  const mesh=draco?await binary(dracoWasm):null
  return await new Promise((resolve,reject)=>{
   worker.onerror=e=>reject(Error(e.message||'Cannot start encoder'))
   worker.onmessage=({data})=>{
    if(data.error)reject(Error(data.error))
    else if(data.status)report(data.status)
    else resolve(data.bytes)
   }
   worker.postMessage({bytes,basis,mesh},[bytes])
  })
 }finally{worker.terminate();URL.revokeObjectURL(url)}
}
