const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const url of ['http://127.0.0.1:4297/',pathToFileURL(process.cwd()+'/index.html').href+'?webgl']){
  const p=await b.newPage({viewport:{width:1250,height:760}})
  p.setDefaultTimeout(6000)
  await p.goto(url)
  await p.setInputFiles('#files',process.argv[2])
  await p.click('#timelineGrip');await p.click('#stop')
  await p.click('.folder span')
  const key=k=>p.keyboard.press(k)
  const read=async()=>p.locator('.xyz input').evaluateAll(inputs=>inputs.map(i=>i.valueAsNumber))
  const move=async d=>{
   await p.mouse.move(700+d,280+d)
   await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
   return read()
  }
  for(const mode of ['g','r','s']){
   const base=await move(0)
   await key(mode)
   const expected=[]
   for(const d of [60,64,74])expected.push(await move(d))
   assert.notDeepEqual(expected[0],expected[1])
   await key('Escape')
   assert.deepEqual(await move(0),base)
   await key(mode)
   assert.deepEqual(await move(60),expected[0])
   await p.keyboard.down('Shift')
   assert.deepEqual(await move(100),expected[1])
   await p.keyboard.up('Shift')
   assert.deepEqual(await move(110),expected[2])
   await key('Escape')
   assert.deepEqual(await move(0),base)
   console.log(url,mode,'passed')
  }
  await p.close()
 }
 }finally{await b.close()}
})()
