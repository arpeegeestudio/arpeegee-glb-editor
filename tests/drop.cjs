const {chromium}=require('playwright-core')
const {resolve}=require('node:path')
const {pathToFileURL}=require('node:url')
const assert=require('node:assert')
;(async()=>{
 const b=await chromium.launch({channel:'chrome'})
 try{
 for(const url of ['http://127.0.0.1:4297/',...['index.html','dist/index.html'].map(f=>pathToFileURL(resolve(f)).href)]){
 const p=await b.newPage({viewport:{width:920,height:600}})
 const cdp=await p.context().newCDPSession(p)
 const downloads=[]
 p.on('download',d=>downloads.push(d.suggestedFilename()))
 p.on('pageerror',e=>console.log(e.message.slice(0,200)))
 if(url.startsWith('http'))await p.route('**/main-*.js',async r=>{await new Promise(r=>setTimeout(r,1400));await r.continue()})
 await p.goto(url,{waitUntil:'domcontentloaded'})
 for(const type of ['dragEnter','dragOver','drop']){
 await cdp.send('Input.dispatchDragEvent',{type,x:460,y:290,data:{items:[],files:[resolve(process.argv[2])],dragOperationsMask:1}})
 }
 await p.waitForTimeout(3000)
 console.log(url,downloads,await p.locator('body').innerText().then(s=>s.slice(0,190)))
 assert.equal(downloads.length,0)
 assert.equal(p.url(),url)
 await p.waitForSelector('#play:visible',{timeout:6000})
 await p.close()
 }
 }finally{await b.close()}
})()
