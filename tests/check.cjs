const {chromium}=require('playwright-core')
const fs=require('node:fs')
const assert=require('node:assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true})
 try {
 for(const mode of ['auto','webgl']){
 const p=await b.newPage({viewport:{width:1100,height:720}})
 p.on('pageerror',e=>console.log(e.message.slice(0,500)))
 p.on('console',m=>{if(['warning','error'].includes(m.type()))console.log(m.text().slice(0,300))})
 p.setDefaultTimeout(10000)
 await p.goto('http://127.0.0.1:4297/?'+mode)
 const file=fs.readFileSync(process.argv[2])
 const dt=await p.evaluateHandle(data=>{
 const d=new DataTransfer()
 d.items.add(new File([Uint8Array.fromBase64(data)],'dog.glb'))
 return d
 },file.toString('base64'))
 await p.dispatchEvent('canvas','drop',{dataTransfer:dt})
 await p.waitForTimeout(2000)
 console.log(await p.locator('body').innerText().then(s=>s.slice(0,180)))
 const shot=async n=>{await p.waitForTimeout(450);return p.screenshot({path:'/tmp/atelier4297-'+mode+n+'.png',clip:{x:430,y:100,width:480,height:450}})}
 const a=await shot(0)
 assert(!a.equals(await shot(1)),'animation')
 await p.click('#timelineGrip')
 await p.click('#play')
 const paused=await shot(2)
 assert(paused.equals(await shot(3)),'pause')
 await p.mouse.move(600,250);await p.mouse.down({button:'middle'});await p.mouse.move(700,285,{steps:6});await p.mouse.up({button:'middle'})
 assert(!paused.equals(await shot(5)),'orbit')
 await p.selectOption('#clips',{index:1})
 assert(!(await shot(7)).equals(await shot(8)),'clip')
 // Compare a static pose with embedded and external textures.
 const len=file.readUInt32LE(12)
 const json=JSON.parse(file.subarray(20,20+len))
 delete json.animations
 function pack(){
   const data=Buffer.from(JSON.stringify(json))
   const padded=Buffer.concat([data,Buffer.alloc((4-data.length%4)%4,32)])
   const out=Buffer.concat([file.subarray(0,20),padded,file.subarray(20+len)])
   out.writeUInt32LE(out.length,8)
   out.writeUInt32LE(padded.length,12)
   return out
 }
 await p.reload()
 await p.setInputFiles('#files',{name:'static.glb',mimeType:'model/gltf-binary',buffer:pack()})
 await p.waitForFunction(()=>document.querySelector('.folder span')?.textContent==='static.glb')
 const ref=await shot(9)
 const files=json.images.map((image,i)=>{
   const view=json.bufferViews[image.bufferView]
   const offset=28+len+(view.byteOffset||0)
   delete image.bufferView
   image.uri='maps/tex'+i+'.jpg'
   return ['tex'+i+'.jpg',file.subarray(offset,offset+view.byteLength).toString('base64')]
 })
 files.push(['external.glb',pack().toString('base64')])
 await p.reload()
 const second=await p.evaluateHandle(items=>{const d=new DataTransfer();for(const [name,data] of items)d.items.add(new File([Uint8Array.fromBase64(data)],name,{type:name.endsWith('jpg')?'image/jpeg':'model/gltf-binary'}));return d},files)
 await p.dispatchEvent('canvas','drop',{dataTransfer:second})
 await p.waitForFunction(()=>document.querySelector('.folder span')?.textContent==='external.glb')
 assert.equal(await p.textContent('#status'),'')
 assert(ref.equals(await shot(10)),'external textures')
 console.log(mode,'ok')
 await p.close()
 }
 }finally{await b.close()}
})()
