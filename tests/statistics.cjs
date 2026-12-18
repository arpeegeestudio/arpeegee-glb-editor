const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const mode of ['auto','webgl']){
 const p=await b.newPage({viewport:{width:1450,height:950}})
 p.setDefaultTimeout(5000)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 await p.goto(mode==='auto'?'http://127.0.0.1:4297/':pathToFileURL(process.cwd()+'/index.html').href+'?webgl')
 const data=Buffer.from(new Float32Array([0,0,0, 1,0,0, 0,1,0, 0,0,0, 2,0,0, 4,0,0, 0,0,1, 0,0,1, 0,0,1, 1,0,0,1, 1,0,0,1, 1,0,0,1]).buffer)
 const fixture={
  asset:{version:'2.0'},scene:0,scenes:[{nodes:[0,1]}],extensionsUsed:['EXT_mesh_gpu_instancing'],
  nodes:[{mesh:0,extensions:{EXT_mesh_gpu_instancing:{attributes:{TRANSLATION:1}}}},{mesh:0,translation:[0,2,0]}],
  meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:2,TANGENT:3},material:0}]}],materials:[{}],
  accessors:[0,1,2,3].map(i=>({bufferView:i,componentType:5126,count:3,type:i===3?'VEC4':'VEC3',min:i===3?[1,0,0,1]:[0,0,0],max:i===3?[1,0,0,1]:[i?4:1,1,1]})),
  bufferViews:[0,36,72,108].map(byteOffset=>({buffer:0,byteOffset,byteLength:byteOffset===108?48:36})),
  buffers:[{byteLength:data.length,uri:'data:application/octet-stream;base64,'+data.toString('base64')}]
 }
 const values=()=>p.locator('#sceneStats b').evaluateAll(nodes=>nodes.map(el=>Number(el.textContent.replaceAll(',',''))))
 await p.setInputFiles('#files',{name:'instances.gltf',mimeType:'model/gltf+json',buffer:Buffer.from(JSON.stringify(fixture))})
 await p.waitForSelector('.folder')
 console.log(await values())
 assert.deepEqual(await values(),[4,2,1,3])
 await p.click('.folder [aria-label="Hide"]')
 assert.deepEqual(await values(),[0,0,0,0])
 await p.keyboard.press('Control+z')
 assert.deepEqual(await values(),[4,2,1,3])
 await p.setInputFiles('#files',process.argv[2])
 await p.waitForSelector('footer')
 assert((await values())[0]>100)
 for(const width of [1450,1000,1793]){
  await p.setViewportSize({width,height:900})
  const stats=await p.locator('#sceneStats').boundingBox()
  const bar=await p.locator('footer').boundingBox()
  assert(stats.x+stats.width<bar.x||stats.y+stats.height<bar.y)
 }
 console.log(await p.innerText('#api'))
 assert.deepEqual(errors,[])
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await b.close()}
})()
