export const modes=['Value','Perlin','Voronoi','Ridged']
const fractal=['octaves','roughness','lacunarity']
export const controls={
 Value:[...fractal,'smoothness'],
 Perlin:[...fractal,'contrast'],
 Ridged:[...fractal,'ridgeWidth','sharpness'],
 Voronoi:['randomness','metric','feature']
}
// [label, default, minimum, maximum, step] or [label, default, choices].
export const settings={
 octaves:['Octaves',4,1,8,1],
 roughness:['Roughness',.5,0,1,.01],
 lacunarity:['Lacunarity',2,1,4,.01],
 smoothness:['Smoothness',1,0,1,.01],
 contrast:['Contrast',1,0,4,.01],
 ridgeWidth:['Ridge width',1,.1,3,.01],
 sharpness:['Sharpness',2,.1,8,.01],
 randomness:['Randomness',1,0,1,.01],
 metric:['Distance metric','Euclidean',['Euclidean','Manhattan','Chebyshev']],
 feature:['Cell output','F1',['F1','F2','F2 − F1']]
}
export function noiseSettings(raw={}){
 const result={}
 for(const [key,[,fallback,min,max,step]] of Object.entries(settings)){
  const value=raw[key]
  if(Array.isArray(min))result[key]=min.includes(value)?value:fallback
  else result[key]=Number.isFinite(value)?Math.min(max,Math.max(min,step===1?Math.round(value):value)):fallback
 }
 return result
}
// Wrap the lattice on both axes to keep tiled noise seamless.
export function pattern(n,size=256){
 const values=new Float32Array(size*size)
 let seed=n.seed
 function random(){
  seed=(Math.imul(1664525,seed)+1013904223)>>>0
  return seed/4294967296
 }
 const mode=n.pattern||'Value'
 const opts=noiseSettings(n)
 const layers=mode==='Voronoi'?1:opts.octaves
 const radius=opts.feature==='F1'&&opts.metric==='Euclidean'?1:2
 // Round each octave to a whole tile count. Bound lattice size at high frequencies.
 const counts=[]
 let total=0
 for(let oct=0;oct<layers;oct++){
  const cells=Math.round(n.frequency*opts.lacunarity**oct)
  if(oct&&cells>size)break
  counts.push(cells)
  total+=opts.roughness**oct
 }
 const fade=t=>t*t*t*(t*(t*6-15)+10)
 const lerp=(a,b,t)=>a+(b-a)*t
 for(const [oct,cells] of counts.entries()){
  const weight=opts.roughness**oct/total
  if(!weight)break
  const tx=new Float32Array(cells*cells),ty=new Float32Array(tx.length)
  for(let i=0;i<tx.length;i++){
   const k=random()
   if(mode==='Voronoi'){tx[i]=.5+(k-.5)*opts.randomness;ty[i]=.5+(random()-.5)*opts.randomness}
   else if(mode==='Value')tx[i]=k
   else{tx[i]=Math.cos(k*Math.PI*2);ty[i]=Math.sin(k*Math.PI*2)}
  }
  function dot(i,x,y){return tx[i]*x+ty[i]*y}
  for(let i=0;i<values.length;i++){
   const x=(i%size)*cells/size,y=Math.floor(i/size)*cells/size
   const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
   if(mode==='Voronoi'){
    let nearest=Infinity,second=Infinity
    for(let dx=-radius;dx<=radius;dx++)for(let dy=-radius;dy<=radius;dy++){
     const id=((b+dy+cells*2)%cells)*cells+(a+dx+cells*2)%cells
     const px=Math.abs(dx+tx[id]-u),py=Math.abs(dy+ty[id]-v)
     const distance=opts.metric==='Manhattan'?px+py:opts.metric==='Chebyshev'?Math.max(px,py):px*px+py*py
     if(distance<nearest){second=nearest;nearest=distance}
     else if(distance<second)second=distance
    }
    if(opts.metric==='Euclidean'){nearest=Math.sqrt(nearest);second=Math.sqrt(second)}
    values[i]=opts.feature==='F1'?nearest:opts.feature==='F2'?second:second-nearest
    continue
   }
   const r=(a+1)%cells,s=(b+1)%cells
   const p=b*cells+a,q=b*cells+r,j=s*cells+a,k=s*cells+r
   let value
   if(mode==='Value'){
    const f=lerp(u,u*u*(3-2*u),opts.smoothness),h=lerp(v,v*v*(3-2*v),opts.smoothness)
    value=lerp(lerp(tx[p],tx[q],f),lerp(tx[j],tx[k],f),h)
   }else{
    const f=fade(u)
    const gradient=lerp(lerp(dot(p,u,v),dot(q,u-1,v),f),lerp(dot(j,u,v-1),dot(k,u-1,v-1),f),fade(v))
    value=mode==='Ridged'?(1-Math.min(1,Math.abs(gradient)*1.6/opts.ridgeWidth))**opts.sharpness:.5+gradient*.9*opts.contrast
   }
   values[i]+=value*weight
  }
 }
 return values
}
