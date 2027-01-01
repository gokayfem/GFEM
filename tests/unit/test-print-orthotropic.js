'use strict'
const assert=require('node:assert/strict')
const {card}=require('../../src/print/orthotropic')
const file=process.argv[2]||require('node:path').join(__dirname,'../../native/gfem.wasm')
const gfem=require('../../src/solver/bridge')(require('node:fs').readFileSync(file))
const opts={plane:2000,normal:1000,nu:.25,nuThrough:.2,shear:300,up:'+Z'}
const expected=[
 [1000,2000,2000,.1,.25,.1,300,800,300],
 [2000,1000,2000,.2,.1,.25,300,300,800],
 [2000,2000,1000,.25,.2,.2,800,300,300]
]
for(const [n,axis] of [...'XYZ'].entries()){
 const p=card({...opts,up:'+'+axis})
 assert.deepEqual(p,[...expected[n],1,0,0,0,1,0,0,0,1])
 assert.deepEqual(card({...opts,up:'-'+axis}),p)
 // Recover 1 MPa uniaxial or shear stress from each analytical strain state.
 for(let i=0;i<6;i++){
  const strain=new Float64Array(6),out=new Float64Array(42)
  if(i<3){
   strain[i]=1/p[i]
   for(let j=0;j<3;j++)if(i!==j)strain[j]=(i===n||j===n?-.2:-.25)/2000
  }else strain[i]=1/expected[n][i+3]
  gfem.call('gfem_ortho',new Float64Array(p),strain,out)
  for(let j=0;j<6;j++)assert.ok(Math.abs(out[j]-(i===j?1:0))<1e-12,axis+' component '+i+' -> '+j)
 }
}
for(const patch of [{up:'Z'},{up:'+A'},{normal:0},{plane:-1},{shear:Infinity},
 {nu:NaN},{nuThrough:'0.2'},{nu:-1},{nu:1},{nuThrough:.9},{nuThrough:-.9}]){
 assert.throws(()=>card({...opts,...patch}),/Print orthotropy/)
}
console.log('Print orthotropy passed axis permutations, reciprocal compliance, shear and stability checks.')
