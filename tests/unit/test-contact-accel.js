// Two nearly dependent normals embedded in 128 hard contact stations.
// Construct g0 = gap - W lambda from known complementarity solutions.
'use strict'
const assert=require('node:assert/strict')
const rt=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const n=128,W=new Float64Array(n*n)
for(let i=0;i<n;i++)W[(n+1)*i]=1
W[1]=W[n]=.999999
for(const opening of [false,true]){
 const rhs=new Float64Array(n).fill(1),force=new Float64Array(n),stats=new Float64Array(2)
 const a=opening?0:1.5,b=2
 rhs[0]=-a-W[1]*b+(opening?1e-7:0)
 rhs[1]=-a*W[1]-b
 rt.call('gfem_contact_qp',W,rhs,Float64Array.of(1e-12,1024),force,stats)
 assert(stats[0]>=512&&stats[0]<=1024&&stats[1]<=1e-12)
 assert(Math.abs(force[0]-a)<1e-6&&Math.abs(force[1]-b)<1e-6)
 if(opening)assert.equal(force[0],0)
 assert(force.subarray(2).every(x=>x===0))
}
console.log('Accelerated contact recovered known forces and bound release in a nearly singular system.')
