import {rememberMap} from './bake-cache.js'
import basisCode from '../node_modules/three/examples/jsm/libs/basis/basis_transcoder.js?url&inline'
import basisBinary from '../node_modules/three/examples/jsm/libs/basis/basis_transcoder.wasm?url&inline'
import dracoCode from '../node_modules/three/examples/jsm/libs/draco/gltf/draco_wasm_wrapper.js?url&inline'
import dracoBinary from '../node_modules/three/examples/jsm/libs/draco/gltf/draco_decoder.wasm?url&inline'
import {readGraph,graphFor} from './material-graph.js'
import * as T from "three/webgpu"
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

export async function readModel(renderer, root, files){
  const urls = new Map(), missing = new Set()
  const manager = new T.LoadingManager()
  manager.setURLModifier(url=>{
    if(/^(blob:|data:)/i.test(url)) return url
    const name = decodeURIComponent(url.split(/[?#]/)[0]).split('/').pop()
    const matches = files.filter(f=>f.name.toLowerCase()===name.toLowerCase())
    if(matches.length!==1){
      missing.add(name)
      return 'data:application/octet-stream;base64,'
    }
    if(!urls.has(name)) urls.set(name,URL.createObjectURL(matches[0]))
    return urls.get(name)
  })
  manager.onError = url=>missing.add(url.startsWith('blob:')?'embedded texture':url)
  const decoders=new T.LoadingManager()
  const resources={'/basis/basis_transcoder.js':basisCode,'/basis/basis_transcoder.wasm':basisBinary,
   '/draco/draco_wasm_wrapper.js':dracoCode,'/draco/draco_decoder.wasm':dracoBinary}
  decoders.setURLModifier(url=>resources[url]||url)
  const draco = new DRACOLoader(decoders).setDecoderPath('/draco/')
  const basis = new KTX2Loader(decoders).setTranscoderPath('/basis/').detectSupport(renderer)
  try {
    const loader = new GLTFLoader(manager).setDRACOLoader(draco).setKTX2Loader(basis).setMeshoptDecoder(MeshoptDecoder)
    const gltf = await loader.parseAsync(await root.arrayBuffer(),'')
    if(!gltf.scene) throw Error('No scene')
    const materials=new Set()
    gltf.scene.traverse(o=>{if(o.isMesh)for(const m of [o.material].flat())materials.add(m)})
    for(const m of materials){
      const index=m.userData.viewerAlphaTexture
      if(Number.isInteger(index)&&index>=0&&index<gltf.parser.json.textures?.length){
        m.alphaMap=(await gltf.parser.getDependency('texture',index))?.clone()||null
        if(m.alphaMap){
          m.alphaMap.colorSpace=T.NoColorSpace
          const uv=m.userData.viewerPBR?.opacity
          if(uv?.mode==='UV'&&Number.isFinite(uv.scale))m.alphaMap.repeat.setScalar(uv.scale)
        }
      }
      delete m.userData.viewerAlphaTexture
      let flat
      if(m.color&&/^[a-f0-9]{6}$/i.test(m.userData.viewerFlatColor)){
        m.color.set('#'+m.userData.viewerFlatColor)
        flat=m.map
        m.map=null
        delete m.userData.viewerFlatColor
      }
      await readGraph(gltf.parser,m)
      if(flat)rememberMap(graphFor(m),'flat',{type:'colour',colour:m.color.getHexString()},flat)
    }
    return {gltf, missing:[...missing]}
  } finally{
    urls.forEach(url=>URL.revokeObjectURL(url))
    draco.dispose()
    basis.dispose()
  }
}
