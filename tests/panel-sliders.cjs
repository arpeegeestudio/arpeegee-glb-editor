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
 await p.setInputFiles('#files',process.argv[2])
 await p.click('#timelineGrip');await p.click('#stop')
 await p.click('.folder span')
 const screenshot=async()=>{await p.waitForTimeout(300);return p.screenshot({clip:{x:420,y:120,width:590,height:460}})}
 const key=k=>p.keyboard.press(k)
 const field=name=>p.locator('#fields input.scrub[aria-label="'+name+'"]')
 const value=async name=>Number(await field(name).inputValue())
 const drag=async(name,dx)=>{
  const r=await field(name).boundingBox()
  const x=r.x+r.width/2,y=r.y+r.height/2
  await p.mouse.move(x,y)
  await p.mouse.down()
  await p.mouse.move(x+dx,y,{steps:5})
  const normal=await value(name)
  await p.keyboard.down('Shift')
  await p.mouse.move(x+dx*2,y,{steps:5})
  await p.keyboard.up('Shift')
  return [normal,await value(name)]
 }
 const x='Position X'
 const start=await value(x),before=await screenshot()
 const [a,precise]=await drag(x,22)
 assert(Math.abs((precise-a)/(a-start)-.1)<.01)
 assert(!before.equals(await screenshot()),'position updates during drag')
 await p.mouse.up()
 await key('Control+z')
 assert.equal(await value(x),start)
 await p.click('#materials')
 await p.selectOption('#materialSlots','1');await p.click('#fields .actions button:first-child')
 await p.click('#fields .actions button:last-child')
 const base=await screenshot()
 const [c,d]=await drag('Opacity',-40)
 assert(Math.abs((d-c)/(c-1)-.1)<.02)
 assert(!base.equals(await screenshot()),'opacity updates during drag')
 await p.mouse.up()
 await key('Control+z')
 assert.equal(await value('Opacity'),1)
 await field('Roughness').click()
 await p.keyboard.type('0.735')
 await key('Enter')
 assert.equal(await value('Roughness'),.735)
 for(const [width,height] of [[1450,950],[1000,620],[1793,1315]]){
  await p.setViewportSize({width,height})
  const options=await p.locator('#exportOptions').boundingBox()
  const button=await p.locator('#exportOptions > #export:last-child').boundingBox()
  assert(button.width>options.width*.85&&button.height>=40)
  assert(Math.abs(options.y+options.height-button.y-button.height-11)<2)
  assert(button.y+button.height<=height)
  assert(await p.locator('#fields').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
 }
 const download=p.waitForEvent('download',{timeout:30000})
 await p.click('#export')
 assert((await download).suggestedFilename().endsWith('.glb'))
 console.log(await p.innerText('#api'))
 assert.deepEqual(errors,[])
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await b.close()}
})()
