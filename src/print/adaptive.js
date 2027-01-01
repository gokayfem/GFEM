// Illustrative preview only. Project triangle centroids through all Z onto XY,
// keeping the largest relative von Mises value per cell. Flood empty cells
// from their nearest seeds in Manhattan distance. This is not a volume solve.
;(()=>{
'use strict'
const layers=typeof module!=='undefined'&&module.exports?require('./layers'):globalThis.PrintLayers
const size=32
function field({vertices,faces},stress,peak){
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 for(const f of faces)for(const i of f){
  const [x,y]=vertices[i]
  x0=Math.min(x0,x);x1=Math.max(x1,x)
  y0=Math.min(y0,y);y1=Math.max(y1,y)
 }
 const dx=(x1-x0)/size,dy=(y1-y0)/size
 if(!(dx>0&&dy>0&&Number.isFinite(dx+dy)))throw RangeError('Invalid stress projection bounds.')
 const clamp=t=>Math.max(0,Math.min(size-1,Math.floor(t)))
 const index=(x,y)=>clamp((x-x0)/dx)+size*clamp((y-y0)/dy)
 const values=new Float64Array(size*size).fill(-1),queue=[]
 faces.forEach(([i,j,k],f)=>{
  const a=vertices[i],b=vertices[j],c=vertices[k]
  const cell=index(a[0]/3+b[0]/3+c[0]/3,a[1]/3+b[1]/3+c[1]/3)
  if(values[cell]<0)queue.push(cell)
  values[cell]=Math.max(values[cell],stress[f]/peak)
 })
 function extend(from,to){
  if(values[to]<0){values[to]=values[from];queue.push(to)}
 }
 for(let i=0;i<queue.length;i++){
  const cell=queue[i]
  if(cell%size)extend(cell,cell-1)
  if(cell%size<size-1)extend(cell,cell+1)
  if(cell>=size)extend(cell,cell-size)
  if(cell<size*(size-1))extend(cell,cell+size)
 }
 return {dx,dy,sample:(x,y)=>values[index(x,y)]}
}

// Bit-reversed thresholds distribute retained rows evenly at half density
// and progressively insert intermediate rows as the local stress increases.
function threshold(row){
 let value=0
 for(let bit=.5;row>0;row>>=1,bit/=2)if(row&1)value+=bit
 return value
}
function slice(mesh,z,{spacing=0,angle=0,stress=null,nozzle=.4}={}){
 if(!Number.isFinite(nozzle)||nozzle<=0)throw RangeError('Expected a positive nozzle diameter.')
 if(!Number.isFinite(spacing)||spacing<0)throw RangeError('Expected non-negative hatch spacing.')
 const base=spacing?Math.max(nozzle,spacing):0
 let peak=0
 if(stress!=null){
  if(!(Array.isArray(stress)||ArrayBuffer.isView(stress))||stress.length!==mesh.faces.length||stress.length>200000)
   throw Error('Expected one stress per triangle.')
  for(const value of stress){
   if(!Number.isFinite(value)||value<0)throw Error('Expected non-negative finite von Mises stress in MPa.')
   peak=Math.max(peak,value)
  }
 }
 const pitch=peak&&base?Math.max(nozzle,base/2):base
 const layer=layers.slice(mesh,z,{spacing:pitch,angle})
 if(pitch===base||!layer.hatch.length)return layer
 const {dx,dy,sample}=field(mesh,stress,peak)
 const theta=(angle%180)*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta)
 const [x0,y0]=layer.hatch[0][0],hatch=[]
 let budget=1000000
 for(const [a,b] of layer.hatch){
  const row=Math.round(((a[1]-y0)*c-(a[0]-x0)*s)/pitch)
  const cut=threshold(row)
  if(cut<pitch/base){hatch.push([a,b]);continue}
  // Only shorten already clipped chords, never bridge holes or islands.
  const u=b[0]-a[0],v=b[1]-a[1]
  const n=Math.max(1,Math.ceil(Math.abs(u)/dx+Math.abs(v)/dy))
  if(!Number.isFinite(n)||(budget-=n)<0)throw RangeError('Adaptive hatch sampling limit exceeded.')
  const point=i=>i===0?a:i===n?b:[a[0]+u*(i/n),a[1]+v*(i/n)]
  let start=null
  for(let i=0;i<=n;i++){
   const t=(i+.5)/n
   if(i<n&&cut<(pitch/base)*(1+sample(a[0]+u*t,a[1]+v*t))){
    start??=point(i)
   }else if(start){
    hatch.push([start,point(i)])
    start=null
   }
  }
  if(hatch.length>50000)throw RangeError('Adaptive hatch segment limit exceeded.')
 }
 if(hatch.length>50000)throw RangeError('Adaptive hatch segment limit exceeded.')
 return {...layer,hatch}
}
globalThis.PrintAdaptive={slice}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintAdaptive
})()
