'use strict'
const assert=require('node:assert/strict')
const {join}=require('node:path')
const base=process.argv.slice(2).find(v=>v!=='--native')||join(__dirname,'../../native')
const wasm=require('../../src/solver/bridge')(require('node:fs').readFileSync(join(base,'gfem.wasm')))
const example=require('../../src/models/element-examples')
const {solve}=require('../../src/mechanics/elements')
function compare(a,b){
 const check=(x,y)=>assert.ok(Math.abs(x-y)<=1e-7*Math.max(1,Math.abs(y)),x+' vs '+y)
 for(const name of ['U','R'])a[name].forEach((row,i)=>row.forEach((x,j)=>check(x,b[name][i][j])))
 check(a.energy,b.energy)
 assert.ok(a.solver.relativeResidual<=1e-10)
 assert.equal(a.solver.method,'pcg')
}
function test(rt){
 const rows=Uint32Array.of(0,2,3),col=Uint32Array.of(0,1,1)
 function solve2(a,b){
  const z=()=>new Float64Array(2),out=new Float64Array(4)
  rt.call('gfem_pcg',rows,col,Float64Array.from(a),Float64Array.from(b),out,z(),z(),z())
  return out
 }
 assert.throws(()=>solve2([1,1,1],[1,-1]),/failed \(-4\)/)
 assert.throws(()=>solve2([1,0,-1],[0,0]),/failed \(-4\)/)
 assert.throws(()=>solve2([1,Infinity,1],[0,0]),/failed \(0\)/)
 for(const scale of [1e-190,1,1e190]){
  const [x,y]=solve2([2,1,2],[scale,0])
  assert.ok(Math.abs(x/scale-2/3)<1e-12&&Math.abs(y/scale+1/3)<1e-12)
 }
 for(const type of ['Hex8','Tet4']){
  const m={...example(type),solver:'pcg'}
  const actual=solve(m,rt)
  compare(actual,solve({...m,solver:'sparse'},wasm))
  assert.ok(actual.solver.iterations>0)
  m.supports[0].values[0]=.0001
  compare(solve(m,rt),solve({...m,solver:'sparse'},wasm))
  m.supports[0].values[0]=0;m.loads=[]
  assert.equal(solve(m,rt).solver.iterations,0)
  m.supports=[{nodes:[0],values:[0,0,0]}]
  assert.throws(()=>solve(m,rt),/rigid motion/)
  m.supports=[]
  assert.throws(()=>solve(m,rt),/rigid motion/)
 }
 // A second unsupported part may have identically zero residual.
 const pair={...example('Hex8'),solver:'pcg'},n=pair.nodes.length
 pair.nodes.push(...pair.nodes.map(([x,y,z])=>[x,y+100,z]))
 pair.elements.push(...pair.elements.map(e=>({...e,nodes:e.nodes.map(i=>i+n)})))
 assert.throws(()=>solve(pair,rt),/rigid motion/)
 pair.supports.push({nodes:[n,n+1,n+2],values:[0,0,0]})
 compare(solve(pair,rt),solve({...pair,solver:'sparse'},wasm))
 for(const extras of [{steps:{factors:[1]}},{transient:{dt:.1,factors:[0,1]}},{props:{E:100,bbar:true}}])
  assert.throws(()=>solve({...example('Hex8'),...extras,solver:'pcg'},rt),/PCG/)
 assert.throws(()=>solve({...example('Beam2'),solver:'pcg'},rt),/PCG/)
}
test(wasm)
// Build two operators on one graph and alternate prescribed values.
// The previous operator, its solutions and the caller's RHS must survive.
for(const solver of ['pcg','sparse']){
 const c=require('../../src/mechanics/elements').prepare({...example('Hex8'),solver},wasm)
 const K=c.cells.map(cell=>cell.local.k),A=c.build(K)
 const rhs=c.f.slice(),u=A.solve(rhs,c.d),snapshot=u.slice()
 const B=c.build(K.map(k=>k.map(x=>2*x)))
 const half=B.solve(rhs,c.d)
 half.forEach((x,i)=>assert.ok(Math.abs(x*2-u[i])<1e-12))
 const d=c.d.slice()
 d[c.fixed.indexOf(1)]=.0001
 const shifted=A.solve(rhs,d)
 assert.equal(shifted[c.fixed.indexOf(1)],.0001)
 assert.deepEqual(A.solve(rhs,c.d),snapshot)
 assert.deepEqual(rhs,c.f)
 assert.deepEqual(u,snapshot)
}
console.log('PCG WebAssembly passed sparse parity, scaling, support rank and breakdown checks.')
if(process.env.KOFFI_MODULE||process.argv.includes('--native')){
 const native=require('../../src/solver/native-elements').makeNative(join(base,require('../../src/solver/native-elements').library))
 try{test(native);console.log('PCG Windows DLL passed the same checks.')}finally{native.close()}
}
