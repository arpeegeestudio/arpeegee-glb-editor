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
 await p.screenshot({path:'/tmp/graph-full.png'})
 await p.click('.matRow.sel button')
 await p.waitForSelector('.matUser')
 await p.click('.removeMat')
 await p.getByText('Undo removal',{exact:false}).click()
 await p.click('#fields .actions button:first-child')
 await p.click('#useNode')
 const add=kind=>p.click('[data-add="'+kind+'"]')
 const link=async(from,to)=>{await p.click('.'+from+' .output');await p.click(to)}
 const dest=key=>'[data-key="'+key+'"] .input'
 await add('blend')
 const read=name=>p.inputValue('[aria-label="'+name+'"]')
 const set=async(name,value)=>{
  const field=p.locator('.noise [aria-label="'+name+'"]')
  await field.fill(String(value))
  await field.press('Enter')
 }
 const select=(name,value)=>p.selectOption('.noise [aria-label="'+name+'"]',value)
 assert.equal(await read('Mix A'),'#000000')
 assert.equal(await read('Mix B'),'#ffffff')
 const presets=[
  ['Value','Smoothness',0],
  ['Perlin','Contrast',2],
  ['Ridged','Sharpness',6],
  ['Voronoi','Randomness',0]
 ]
 for(const [type,label,value] of presets){
  await select('Noise type',type)
  const before=await shot(type+'Default')
  await set(label,value)
  assert(!before.equals(await shot(type+'Changed')),type+' viewport')
 }
 await select('Distance metric','Manhattan')
 await select('Cell output','F2 − F1')
 await select('Noise type','Ridged')
 await set('Ridge width',1.45)
 await set('Octaves',3)
 await set('Roughness',.67)
 await set('Lacunarity',2.4)
 await p.keyboard.press('Control+z')
 assert.equal(await read('Lacunarity'),'2')
 await p.keyboard.press('Control+Shift+z')
 await p.fill('[aria-label="Mix A"]','#123456')
 await p.selectOption('#resolution','512')
 const download=p.waitForEvent('download')
 await p.click('#export')
 const result=fs.readFileSync(await (await download).path())
 const out=JSON.parse(result.subarray(20,20+result.readUInt32LE(12)))
 assert(out.materials[0].pbrMetallicRoughness.baseColorTexture)
 await p.reload()
 await p.setInputFiles('#files',{name:'blend.glb',mimeType:'model/gltf-binary',buffer:result})
 await p.click('#timelineGrip');await p.click('#stop')
 await p.click('.folder span')
 await p.click('summary')
 await p.waitForSelector('.mix')
 const check=async(name,expected)=>assert.equal(await p.inputValue('.noise [aria-label="'+name+'"]'),expected)
 await check('Noise type','Ridged')
 await check('Ridge width','1.45')
 await check('Sharpness','6')
 await check('Octaves','3')
 await check('Lacunarity','2.4')
 await check('Roughness','0.67')
 assert.equal(await read('Mix A'),'#123456')
 await select('Noise type','Voronoi')
 await check('Cell output','F2 − F1')
 await check('Distance metric','Manhattan')
 await check('Randomness','0')
 console.log(await p.innerText('#api'))
 assert.deepEqual(errors,[])
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await b.close()}
})()
