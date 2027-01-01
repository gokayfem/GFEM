'use strict'
// node tests/unit/test-ml-abi.js [build-dir] [--native]
const assert=require('node:assert/strict')
const {join}=require('node:path')
const args=process.argv.slice(2)
const base=args.find(v=>!v.startsWith('--'))||join(__dirname,'../../native')
const U=Uint32Array,F=Float64Array

// SPD tridiagonal. Generate the reference load independently of either
// matrix format, and cross both the 144-DOF and 96-DOF setup thresholds.
function fixture(n,build){
 const row=[0],columns=[],val=[],ptr=[0],col=[],a=[]
 const x=F.from({length:n},(_,i)=>i%11-5)
 const b=x.map((v,i)=>3*v-(x[i-1]??0)-(x[i+1]??0))
 for(let i=0;i<n;i++){
  for(let j=Math.max(i-1,0);j<=Math.min(i+1,n-1);j++){
   columns.push(j);val.push(i===j?3:-1)
   if(j>=i){col.push(j);a.push(i===j?3:-1)}
  }
  row.push(columns.length);ptr.push(col.length)
 }
 const ids=U.from(x,(_,i)=>3*i)
 const {h,d,size}=build({n,row:U.from(row),col:U.from(columns),val:F.from(val),ids}).pack()
 const dirty=m=>new F(m).fill(NaN)
 return {x,slices:[U.from(ptr),U.from(col),F.from(a),b,h,d,dirty(n+2),dirty(n),dirty(n),dirty(n),dirty(size)]}
}

function checkSolve(rt,slices,x){
 // Temporary Wasm outputs skip upload. Persistent handles actually seed
 // the kernel's memory with NaNs, as do the native borrowed arrays.
 const buffers=rt.alloc?slices.map(a=>rt.alloc(a)):slices
 const read=i=>rt.alloc?buffers[i].read():buffers[i]
 const inputs=slices.slice(0,6).map(a=>a.slice())
 try{
  assert.equal(rt.call('gfem_pcgm',...buffers),1)
  inputs.forEach((a,i)=>assert.deepEqual(read(i),a))
  const out=read(6),n=x.length
  if(!x.some(Boolean))return assert.deepEqual(out,new F(n+2))
  for(let i=0;i<n;i++)assert.ok(Math.abs(out[i]-x[i])<1e-8)
  assert.ok(Number.isInteger(out[n])&&out[n]>0&&out[n]<=5000)
  const residual=x.map((_,i)=>inputs[3][i]-3*out[i]+(out[i-1]??0)+(i+1<n?out[i+1]:0))
  const relative=Math.hypot(...residual)/Math.hypot(...inputs[3])
  assert.ok(out[n+1]>=0&&out[n+1]<=1e-10&&Math.abs(out[n+1]-relative)<1e-14)
 }finally{
  if(rt.alloc)buffers.forEach(a=>a.dispose())
 }
}

function test(rt,backend){
 for(const build of [require('../../src/solver/mg'),require('../../src/solver/schwarz')]){
  const small=fixture(8,build)
  checkSolve(rt,small.slices,small.x)
  const n=192,{x,slices}=fixture(n,build)
  const h=slices[4],d=slices[5]
  const zero=slices.map(a=>a.slice())
  zero[3].fill(0)
  checkSolve(rt,zero,new F(n))
  checkSolve(rt,slices,x)
  // Only native slices and persistent Wasm handles share actual storage.
  const shared=rt.alloc?rt.alloc(slices[3]):slices[3]
  try{
   const alias=slices.slice()
   alias[3]=alias[7]=shared
   assert.throws(()=>rt.call('gfem_pcgm',...alias),/distinct storage|disjoint output storage/)
  }finally{
   if(rt.alloc)shared.dispose()
  }
  function reject(slot,array,code=0){
   const bad=slices.slice()
   bad[slot]=array
   assert.throws(()=>rt.call('gfem_pcgm',...bad),{message:'gfem_pcgm failed ('+code+')'})
  }
  for(const [slot,a] of slices.entries())reject(slot,a.slice(0,-1))
  reject(0,slices[0].with(1,0xffffffff))
  reject(1,slices[1].with(1,n))
  reject(2,slices[2].with(0,0),-4)
  reject(2,slices[2].with(1,Infinity))
  reject(3,slices[3].with(0,NaN))
  reject(4,new U(0))
  reject(4,h.with(0,99))
  reject(4,h.with(1,0xffffffff))
  reject(5,d.with(0,0))
  reject(5,d.with(-1,-1))
  reject(5,d.with(1,NaN))
  if(h[0]===1){
   assert.equal(h[1],2)
   const row=h[4],col=row+n+1,aggregate=col+h[3]
   for(const slot of [2,3,4,5,6,7,11,row+1,col,aggregate])
    reject(4,h.with(slot,0xffffffff))
   reject(4,h.with(col,0)) // stored diagonal
   reject(4,h.with(col+2,h[col+1])) // repeated column
  }else{
   const block=3+n,first=block+2
   assert.ok(h[1]>1&&h[2]>0&&h[block+1]>h[block])
   for(const slot of [2,3,block,block+1,first,h.length-1])
    reject(4,h.with(slot,0xffffffff))
   reject(4,h.with(first+1,h[first])) // repeated core
   reject(4,h.with(first+h[block],h[first])) // repeated halo
  }
  // Invalid requests must leave the runtime usable.
  checkSolve(rt,slices,x)
 }
 console.log(backend+' passed gfem_pcgm solves, dirty scratch, zero load and invalid inputs.')
}
test(require('../../src/solver/bridge')(require('node:fs').readFileSync(join(base,'gfem.wasm'))),'Wasm')
if(process.env.KOFFI_MODULE||args.includes('--native')){
 const native=require('../../src/solver/native-elements').makeNative(join(base,require('../../src/solver/native-elements').library))
 try{test(native,'Windows DLL')}finally{native.close()}
}
