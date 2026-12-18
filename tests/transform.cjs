const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const mode of ['auto','webgl']){
 const p=await b.newPage({viewport:{width:1480,height:940}})
 p.setDefaultTimeout(7500)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,250))})
 p.on('console',m=>{if(['warning','error'].includes(m.type())){console.log(m.text().slice(0,350));if(m.type()==='error')errors.push(m.text().slice(0,150))}})
 await p.goto(mode==='auto'?'http://127.0.0.1:4297/':pathToFileURL(process.cwd()+'/index.html').href+'?webgl')
 await p.setInputFiles('#files',process.argv[2])
 await p.click('#timelineGrip');await p.click('#stop')
 await p.click('.folder span')
 await p.click('summary')
 await p.click('#nodeGrip',{button:'right'})
 await p.waitForSelector('.image')
 const shot=async label=>{await p.waitForTimeout(550);return p.screenshot({path:'/tmp/graph-'+mode+label+'.png',clip:{x:400,y:65,width:680,height:350}})}
 const raw=await shot('raw')
 await p.locator('.image b').first().click({modifiers:['Control','Shift']})
 assert(!raw.equals(await shot('rawPreview')))
 await p.keyboard.press('Escape')
 assert(raw.equals(await shot('rawRestored')))
 await p.click('.matRow.sel button')
 await p.waitForSelector('.matUser')
 await p.click('.removeMat')
 await p.getByText('Undo removal',{exact:false}).click()
 await p.click('#fields .actions button:first-child')
 // This bake fixture needs the same shader on every primitive.
 const shader=await p.innerText('#nodeName')
 await p.click('#useNode')
 for(let i=1;i<await p.locator('#materialSlots option').count();i++){
  await p.selectOption('#materialSlots',String(i))
  await p.click('#pickMaterial')
  await p.fill('#shaderSearch',shader)
  await p.keyboard.press('Enter')
  await p.click('#useNode')
 }
 const add=kind=>p.click('[data-add="'+kind+'"]')
 const link=async(from,to)=>{await p.click('.'+from+' .output');await p.click(to)}
 const dest=key=>'[data-key="'+key+'"] .input'
 await add('image')
 await p.selectOption('.image select',{index:1})
 await add('uv')
 await add('transform')
 await link('uv','.transform .input')
 await link('transform','.image .input')
 await link('image',dest('color'))
 const edit=async(label,value)=>{
  await p.fill('.transform input[aria-label="'+label+'"]',String(value))
  await p.keyboard.press('Enter')
 }
 const before=await shot('before')
 await edit('Offset X',0)
 assert.equal(await p.inputValue('.transform input[aria-label="Offset X"]'),'0')
 await edit('Offset X',.33)
 const shifted=await shot('shifted')
 assert(!before.equals(shifted),'offset')
 await p.selectOption('.uv select','Triplanar')
 const tri=await shot('triprojection')
 assert(!tri.equals(shifted),'projection')
 await edit('Rotation °',47)
 const rotated=await shot('rotated')
 assert(!rotated.equals(tri),'rotation')
 const preview=sel=>p.click(sel+' b',{modifiers:['Control','Shift']})
 const images=new Set()
 for(const name of ['Colour','R','G','B','Colour']){
  await preview('.image')
  assert((await p.innerText('#endPreview')).includes(name))
  images.add((await shot('preview'+name)).toString('base64'))
 }
 console.log('distinct previews',images.size)
 assert.equal(images.size,4)
 await p.keyboard.press('Escape')
 assert(rotated.equals(await shot('restored')),'restore')
 await add('noise')
 await link('transform','.noise .input')
 await link('noise',dest('roughness'))
 await preview('.noise')
 const a=await shot('triNoise')
 await edit('Scale Y',3)
 assert(!a.equals(await shot('triNoiseScaled')),'noise scale')
 await preview('#graph .block:not(.source)')
 assert(await p.isHidden('#endPreview'))
 const save=async()=>{
  const download=p.waitForEvent('download',{timeout:30000})
  await p.click('#export')
  const bin=fs.readFileSync(await (await download).path())
  const doc=JSON.parse(bin.subarray(20,20+bin.readUInt32LE(12)))
  const image=key=>{
   const index=doc.materials[0].pbrMetallicRoughness[key].index
   const view=doc.bufferViews[doc.images[doc.textures[index].source].bufferView]
   const start=28+bin.readUInt32LE(12)+(view.byteOffset||0)
   return bin.subarray(start,start+view.byteLength)
  }
  return {bin,doc,color:image('baseColorTexture'),mr:image('metallicRoughnessTexture')}
 }
 const instrument=()=>p.evaluate(()=>{
  window.bakes=0
  const put=CanvasRenderingContext2D.prototype.putImageData
  CanvasRenderingContext2D.prototype.putImageData=function(...args){
   if(this.canvas.width===512)window.bakes++
   return put.apply(this,args)
  }
 })
 await p.selectOption('#resolution','512')
 await instrument()
 const first=await save()
 console.log('maps',first.color.length,first.mr.length,await p.evaluate(()=>window.bakes))
 assert(first.color.length>10000)
 assert(first.mr.length>10000)
 await p.selectOption('#resolution','1024')
 await p.evaluate(()=>window.bakes=0)
 const repeat=await save()
 assert.equal(await p.evaluate(()=>window.bakes),1,'only glTF metallic/roughness packing')
 assert(first.color.equals(repeat.color))
 const reload=async bin=>{
  await p.reload()
  await p.setInputFiles('#files',{name:'Mapped.glb',mimeType:'model/gltf-binary',buffer:bin})
  await p.click('#timelineGrip');await p.click('#stop')
  await p.click('.folder span')
  await p.click('summary')
 }
 await reload(first.bin)
 await p.waitForSelector('.transform')
 assert.equal(await p.inputValue('.transform input[aria-label="Rotation °"]'),'47')
 assert.equal(await p.inputValue('.uv select'),'Triplanar')
 await p.selectOption('#resolution','1024')
 const untouched=await save()
 assert.equal(untouched.color.readUInt32BE(16),512)
 assert.equal(untouched.mr.readUInt32BE(16),512)
 await p.fill('.noise input[aria-label="Seed"]','27')
 await p.keyboard.press('Enter')
 const edited=await save()
 assert.equal(edited.color.readUInt32BE(16),512)
 assert.equal(edited.mr.readUInt32BE(16),1024)
 console.log(await p.innerText('#api'),'selective bake passed')
 assert.deepEqual(errors,[])
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await b.close()}
})()
