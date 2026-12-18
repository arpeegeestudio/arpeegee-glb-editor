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
 await p.click('summary')
 await p.click('#nodeGrip',{button:'right'})
 await p.click('#fields .actions button:first-child')
 await p.click('[data-add=blend]')
 const box=s=>p.locator(s).boundingBox()
 const drag=async(x,y,x2,y2,inside)=>{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x2,y2,{steps:5});if(inside)await inside();await p.mouse.up()}
 const before=await box('#stage')
 for(const id of ['left','right']){
  const btn=await box('#'+id+'Toggle')
  assert(Math.abs(btn.y+btn.height/2-(await box("#stage")).height/2)<1)
  await p.click('#'+id+'Toggle')
 }
 assert.equal((await box('#stage')).width,1450)
 await p.click('#rightToggle');await p.click('#leftToggle')
 assert.equal((await box('#stage')).width,before.width)
 const grip=await box('#nodeGrip'),h=(await box('#workspace')).height
 await drag(grip.x+32,grip.y+8,grip.x+32,grip.y-112)
 const height=(await box('#workspace')).height
 assert(Math.abs(height-h-120)<2)
 await p.click('summary');await p.waitForSelector('#workspace',{state:'hidden'});await p.click('summary')
 assert.equal((await box('#workspace')).height,height)
 await p.click('#nodeGrip',{button:'right'})
 await p.click('#frameNodes')
 const a=await box('.noise'),r=await box('.ramp')
 await drag(a.x-6,a.y-5,r.x+20,r.y+25,async()=>assert(await p.isVisible('#nodeBox')))
 assert.equal(await p.locator('.chosen').count(),2)
 assert(!await p.isVisible('#nodeBox'))
 for(const why of ['Escape','blur','lost','cancel','released']){
  await p.mouse.move(a.x-6,a.y-5)
  await p.mouse.down()
  await p.mouse.move(a.x+35,a.y+25,{steps:4})
  assert(await p.isVisible('#nodeBox'))
  assert.equal(await p.locator('.chosen').count(),1)
  if(why==='Escape')await p.keyboard.press('Escape')
  if(why==='blur')await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
  if(why==='lost'){
   await p.evaluate(()=>document.querySelector('#workspace').releasePointerCapture(1))
   await p.mouse.move(a.x+40,a.y+30)
  }
  if(why==='cancel'||why==='released')await p.evaluate(why=>window.dispatchEvent(new PointerEvent(why==='cancel'?'pointercancel':'pointermove',{pointerId:1,buttons:0})),why)
  assert(!await p.isVisible('#nodeBox'),why)
  await p.mouse.up()
  assert.equal(await p.locator('.chosen').count(),2,why)
 }
 await drag(a.x+35,a.y+12,a.x+55,a.y+50)
 for(const [name,bounds] of [['.noise',a],['.ramp',r]]){
  const next=await box(name)
  assert(Math.abs(next.x-bounds.x-20)<2)
  assert(Math.abs(next.y-bounds.y-38)<2)
 }
 await p.screenshot({path:'/tmp/panels-'+mode+'.png'})
 await p.keyboard.down('Shift')
 await p.click('.mix b')
 await p.keyboard.up('Shift')
 assert.equal(await p.locator('.chosen').count(),3)
 const w=await box('#workspace')
 await p.mouse.click(w.x+5,w.y+6)
 assert.equal(await p.locator('.chosen').count(),0)
 await p.dblclick('#nodeGrip')
 assert.equal((await box('#workspace')).height,h)
 assert.deepEqual(errors,[])
 console.log(mode,'passed')
 await p.close()
 }
 }finally{await b.close()}
})()
