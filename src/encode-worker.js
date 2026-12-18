// Runs in a temporary module worker with the requested encoders prepended.
const align=n=>Math.ceil(n/4)*4
function requireExtension(json,name){
 for(const field of ['extensionsUsed','extensionsRequired']){
  json[field]??=[]
  if(!json[field].includes(name))json[field].push(name)
 }
}
function unpack(bytes){
 const length=new DataView(bytes).getUint32(12,true)
 const json=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,length)))
 const chunks=(json.bufferViews||[]).map(v=>new Uint8Array(bytes,28+length+(v.byteOffset||0),v.byteLength))
 return {json,chunks}
}
function pack({json,chunks}){
 if(!chunks.length)throw Error('No geometry or textures to compress')
 const remaining=new Set()
 const refs=[]
 function scan(obj){
  if(!obj||typeof obj!=='object')return
  for(const key of Object.keys(obj)){
   if(key==='extras')continue
   if(key==='bufferView'){remaining.add(obj[key]);refs.push(obj)}
   else scan(obj[key])
  }
 }
 scan(json)
 let offset=0
 const remap=new Map(),parts=[],views=[]
 for(const [i,part] of chunks.entries()){
  if(!remaining.has(i))continue
  remap.set(i,parts.length)
  views.push({...json.bufferViews[i],buffer:0,byteOffset:offset,byteLength:part.length})
  parts.push(part)
  offset+=align(part.length)
 }
 for(const ref of refs)ref.bufferView=remap.get(ref.bufferView)
 json.bufferViews=views
 json.buffers=[{byteLength:offset}]
 const str=new TextEncoder().encode(JSON.stringify(json)),length=align(str.length)
 const out=new Uint8Array(28+length+offset),view=new DataView(out.buffer)
 const word=(i,v)=>view.setUint32(i,v,true)
 word(0,0x46546c67);word(4,2);word(8,out.length)
 word(12,length);word(16,0x4e4f534a)
 out.fill(32,20,20+length)
 out.set(str,20)
 word(20+length,offset);word(24+length,0x004e4942)
 parts.forEach((p,i)=>out.set(p,28+length+views[i].byteOffset))
 return out.buffer
}
const types={
 5120:[Int8Array,'Int8'],5121:[Uint8Array,'UInt8'],5122:[Int16Array,'Int16'],
 5123:[Uint16Array,'UInt16'],5125:[Uint32Array,'UInt32'],5126:[Float32Array,'Float']
}
function read(g,id){
 const a=g.json.accessors[id],part=g.chunks[a.bufferView]
 const [Type,kind]=types[a.componentType],width={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type]
 const stride=g.json.bufferViews[a.bufferView].byteStride||width*Type.BYTES_PER_ELEMENT
 const off=part.byteOffset+(a.byteOffset||0)
 const values=new Type(a.count*width)
 if(stride===width*Type.BYTES_PER_ELEMENT)values.set(new Type(part.buffer,off,values.length))
 else for(let i=0;i<a.count;i++)values.set(new Type(part.buffer,off+i*stride,width),i*width)
 return {kind,width,values,count:a.count}
}
async function encodeMesh(g,wasmBinary){
 const D=await DracoEncoderModule({wasmBinary,locateFile:f=>f})
 const ext='KHR_draco_mesh_compression',j=g.json
 const primitives=(j.meshes||[]).flatMap(m=>m.primitives)
 const compressed=new Set(),retain=new Set()
 let processed=0
 for(const p of primitives){
  if((p.mode??4)!==4||p.attributes.POSITION===undefined){
   for(const id of [...Object.values(p.attributes),p.indices])retain.add(id)
   continue
  }
  self.postMessage({status:'Draco · mesh '+(++processed)+' / '+primitives.length})
  const builder=new D.MeshBuilder(),mesh=new D.Mesh(),encoder=new D.Encoder(),out=new D.DracoInt8Array()
  try{
   const count=j.accessors[p.attributes.POSITION].count
   const indices=p.indices===undefined?Int32Array.from({length:count},(_,i)=>i):Int32Array.from(read(g,p.indices).values)
   if(indices.length%3)throw Error('Invalid triangle indices')
   builder.AddFacesToMesh(mesh,indices.length/3,indices)
   const attrs={}
   for(const [key,id] of Object.entries(p.attributes)){
    const {kind,width,values,count:n}=read(g,id)
    const semantic={POSITION:D.POSITION,NORMAL:D.NORMAL,TEXCOORD:D.TEX_COORD,COLOR:D.COLOR}[key.split('_')[0]]??D.GENERIC
    const index=builder['Add'+kind+'Attribute'](mesh,semantic,n,width,values)
    if(index<0)throw Error('Draco could not encode '+key)
    attrs[key]=index
    compressed.add(id)
   }
   if(p.indices!==undefined)compressed.add(p.indices)
   encoder.SetSpeedOptions(5,5)
   encoder.SetAttributeQuantization(D.POSITION,15)
   encoder.SetAttributeQuantization(D.NORMAL,12)
   encoder.SetAttributeQuantization(D.TEX_COORD,14)
   encoder.SetEncodingMethod(p.targets?.length?D.MESH_SEQUENTIAL_ENCODING:D.MESH_EDGEBREAKER_ENCODING)
   const size=encoder.EncodeMeshToDracoBuffer(mesh,out)
   if(size<=0)throw Error('Draco encoding failed')
   const encoded=new Uint8Array(size)
   for(let i=0;i<size;i++)encoded[i]=out.GetValue(i)
   const bufferView=g.chunks.push(encoded)-1
   p.extensions??={}
   p.extensions[ext]={bufferView,attributes:attrs}
  }finally{for(const obj of [builder,mesh,encoder,out])D.destroy(obj)}
 }
 for(const id of compressed)if(!retain.has(id)){
  delete j.accessors[id].bufferView
  delete j.accessors[id].byteOffset
 }
 if(processed)requireExtension(j,ext)
}
async function encodeTextures(g,wasmBinary){
 const j=g.json,ext='KHR_texture_basisu'
 if(!j.images?.length)return
 const B=await BASIS({wasmBinary,locateFile:f=>f})
 B.initializeBasis()
 const srgb=new Set()
 for(const mat of j.materials||[]){
  for(const info of [mat.pbrMetallicRoughness?.baseColorTexture,mat.emissiveTexture,mat.extensions?.KHR_materials_sheen?.sheenColorTexture,mat.extensions?.KHR_materials_specular?.specularColorTexture]){
   if(info)srgb.add(j.textures[info.index].source)
  }
 }
 let count=0
 for(const [i,image] of j.images.entries()){
  if(!['image/jpeg','image/png','image/webp'].includes(image.mimeType))continue
  self.postMessage({status:'KTX2 · texture '+(i+1)+' / '+j.images.length})
  const bitmap=await createImageBitmap(new Blob([g.chunks[image.bufferView]],{type:image.mimeType}),{colorSpaceConversion:'none',premultiplyAlpha:'none'})
  const w=align(bitmap.width),h=align(bitmap.height)
  if(w*h>12*1024*1024)throw Error('KTX2 input exceeds 12 megapixels. Use a smaller texture or disable KTX2.')
  const ctx=new OffscreenCanvas(w,h).getContext('2d')
  ctx.drawImage(bitmap,0,0,w,h)
  bitmap.close()
  const pixels=ctx.getImageData(0,0,w,h).data
  const encoder=new B.BasisEncoder()
  try{
   const color=srgb.has(i)
   encoder.setCreateKTX2File(true)
   encoder.setUASTC(!color)
   encoder.setKTX2UASTCSupercompression(!color)
   encoder.setMipGen(true)
   encoder.setPerceptual(color)
   if(encoder.setKTX2AndBasisSRGBTransferFunc)encoder.setKTX2AndBasisSRGBTransferFunc(color)
   else encoder.setKTX2SRGBTransferFunc(color)
   encoder.setQualityLevel(180)
   if(encoder.setETC1SCompressionLevel)encoder.setETC1SCompressionLevel(1)
   else encoder.setCompressionLevel(1)
   if(encoder.setSliceSourceImage(0,new Uint8Array(pixels.buffer),w,h,0)===false)throw Error('Invalid KTX2 input')
   const buf=new Uint8Array(w*h*6+65536)
   const size=encoder.encode(buf)
   if(!size)throw Error('KTX2 encoding failed')
   g.chunks[image.bufferView]=buf.slice(0,size)
   image.mimeType='image/ktx2'
   count++
  }finally{encoder.delete()}
 }
 for(const t of j.textures||[]){
  const source=t.source??t.extensions?.EXT_texture_webp?.source
  if(j.images[source]?.mimeType!=='image/ktx2')continue
  t.extensions??={}
  t.extensions[ext]={source}
  delete t.source
  delete t.extensions.EXT_texture_webp
 }
 if(count)requireExtension(j,ext)
}
self.onmessage=async({data})=>{
 try{
  const g=unpack(data.bytes)
  if(data.mesh)await encodeMesh(g,data.mesh)
  if(data.basis)await encodeTextures(g,data.basis)
  const bytes=g.chunks.length?pack(g):data.bytes
  self.postMessage({bytes},[bytes])
 }catch(e){self.postMessage({error:e.message||String(e)})}
}
