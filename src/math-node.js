import {uniform,vec3,vec4,select,float} from 'three/tsl'
import {Color} from 'three/webgpu'

const binary=['Add','Subtract','Multiply','Divide','Power','Minimum','Maximum','Modulo','Less Than','Greater Than']
export const operations=[...binary,'Square Root','Absolute','Sign','Round','Floor','Ceil','Fraction','Sine','Cosine','Tangent']
export const twoInputs=n=>binary.includes(n.operation)
export const rangeInputs=[
 ['input','Value','value',0],['fromLow','From Min','fromMin',0],['fromHigh','From Max','fromMax',1],
 ['toLow','To Min','toMin',0],['toHigh','To Max','toMax',1]
]
const rangeFields=rangeInputs.map(row=>row[2])
export const mathFields=[...rangeFields,'operation','clamp','valueA','valueB','red','green','blue']
export const converter=n=>['range','math','combine','separate'].includes(n?.type)
export function converterDefaults(type){
 if(type==='range')return {clamp:true,...Object.fromEntries(rangeInputs.map(([, ,key,v])=>[key,v]))}
 if(type==='math')return {operation:'Add',clamp:false,valueA:.5,valueB:.5}
 if(type==='combine')return {red:0,green:0,blue:0}
 return {}
}
const uniforms=new WeakMap()
export function syncValues(n){
 if(!uniforms.has(n))uniforms.set(n,{})
 const u=uniforms.get(n)
 if(n.type==='separate'){
  u.colour??=uniform(new Color())
  u.colour.value.set(n.colour)
 }else for(const k of n.type==='range'?rangeFields:n.type==='math'?['valueA','valueB']:['red','green','blue']){
  u[k]??=uniform(n[k])
  u[k].value=n[k]
 }
 return u
}
function calculate(op,a,b){
 switch(op){
  case 'Subtract':return a.sub(b)
  case 'Multiply':return a.mul(b)
  case 'Divide':return select(b.equal(0),float(0),a.div(select(b.equal(0),float(1),b)))
  case 'Power':{
   const magnitude=a.abs().max(1e-20).pow(b)
   const negative=select(b.equal(b.round()),select(b.abs().mod(2).equal(1),magnitude.negate(),magnitude),float(0))
   return select(a.equal(0),select(b.equal(0),float(1),float(0)),select(a.lessThan(0),negative,magnitude))
  }
  case 'Minimum':return a.min(b)
  case 'Maximum':return a.max(b)
  case 'Modulo':{
   const divisor=select(b.equal(0),float(1),b)
   return select(b.equal(0),float(0),a.sub(a.div(divisor).trunc().mul(b)))
  }
  case 'Less Than':return select(a.lessThan(b),float(1),float(0))
  case 'Greater Than':return select(a.greaterThan(b),float(1),float(0))
  case 'Square Root':return a.max(0).sqrt()
  case 'Absolute':return a.abs()
  case 'Sign':return a.sign()
  case 'Round':return a.add(.5).floor()
  case 'Floor':return a.floor()
  case 'Ceil':return a.ceil()
  case 'Fraction':return a.fract()
  case 'Sine':return a.sin()
  case 'Cosine':return a.cos()
  case 'Tangent':return a.tan()
  default:return a.add(b)
 }
}
export function convert(n,visit,colour){
 const u=syncValues(n)
 const value=(key,fallback)=>n[key]?visit(n[key],colour).rgb.dot(vec3(.2126,.7152,.0722)):u[fallback]
 if(n.type==='separate')return n.input?visit(n.input,colour):vec4(u.colour,1)
 if(n.type==='combine')return vec4(value('r','red'),value('g','green'),value('b','blue'),1)
 if(n.type==='range'){
  const [v,start,end,low,high]=rangeInputs.map(([socket,,prop])=>value(socket,prop))
  const span=end.sub(start),empty=span.equal(0)
  const t=select(empty,float(0),v.sub(start).div(select(empty,float(1),span)))
  return vec4(vec3(low.add(high.sub(low).mul(n.clamp?t.clamp():t))),1)
 }
 const result=calculate(n.operation,value('a','valueA'),twoInputs(n)?value('b','valueB'):null)
 return vec4(vec3(n.clamp?result.clamp():result),1)
}
export function converterControls(n,div,port,update,el,numeric){
 if(n.type==='separate'){
  const row=el(div,'label','RGB')
  port(row,{owner:n,key:'input'},'Colour')
  if(n.input)el(row,'small','Linked')
  else{
   const field=el(row,'input')
   Object.assign(field,{type:'color',value:n.colour,ariaLabel:'Separate RGB colour'})
   field.oninput=()=>{n.colour=field.value;syncValues(n)}
  }
  return
 }
 const math=n.type==='math',range=n.type==='range'
 if(math){
  const menu=el(div,'select')
  menu.ariaLabel='Math operation'
  for(const name of operations)menu.add(new Option(name,name,false,n.operation===name))
  menu.onchange=()=>{n.operation=menu.value;update()}
 }
 if(math||range){
  const check=el(el(div,'label','Clamp'),'input')
  Object.assign(check,{type:'checkbox',checked:n.clamp,ariaLabel:'Clamp',title:range?'Limit result to the To range':'Limit result to 0–1'})
  check.onchange=()=>{n.clamp=check.checked;update()}
 }
 const inputs=range?rangeInputs:math?[['a','A','valueA'],['b','B','valueB']]:[['r','R','red'],['g','G','green'],['b','B','blue']]
 for(const [key,label,prop] of inputs){
  if(math&&key==='b'&&!twoInputs(n))continue
  const name=range?label:(math?'Math ':'Combine ')+label
  const row=n[key]?el(div,'label',label):numeric(div,label,n[prop],math||range?-10000:0,math||range?10000:1,.01,v=>n[prop]=v)
  port(row,{owner:n,key},name)
  if(n[key])el(row,'small','Linked')
  else row.querySelector('input').ariaLabel=name
 }
}
