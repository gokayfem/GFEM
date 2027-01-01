'use strict'
const assert=require('node:assert/strict')
const reduce=require('../../src/solver/equations')
const rt=require('../../src/models/model').getGFEM()
const solve=m=>require('../../src/mechanics/elements').solve(m,rt)
function close(a,b){assert(Math.abs(a-b)<1e-9*Math.max(1,Math.abs(b)),a+' != '+b)}
const arm={kind:'rigid',master:1,slave:2}
const frame={
 nodes:[[0,0,0],[10,0,0],[14,0,0]],
 elements:[[0,1],[1,2]].map(nodes=>({type:'Frame2',nodes})),
 props:{E:3000,width:2,height:2},
 supports:[{nodes:[0],values:[0,0,null,null,null,0]}],
 equations:[arm],loads:[{kind:'nodal',nodes:[2],vector:[0,6]}]
}
// A rigid extension transfers tip shear and a moment of F * 4.
// The second beam undergoes rigid motion, with zero strain energy.
const r=solve(frame)
close(r.R[0][1],-6);close(r.R[0][5],-84)
close(r.R[1][5],24);close(r.R[2][1],-6)
close(r.U[1][5],(6*50+24*10)/4000)
close(r.U[2][1],r.U[1][1]+4*r.U[1][5])
close(r.results[1].energy,0)
const c=Math.SQRT1_2,B=[[c,c,0],[-c,c,0],[0,0,1]]
const spring={nodes:[[0,0,0]],elements:[[1,0,0],[0,1,0]].map(dir=>({type:'Ground1',nodes:[0],props:{dir,k:10}})),
 supports:[{nodes:[0],values:[2*c,null,0],basis:B}],loads:[{kind:'nodal',nodes:[0],vector:[4]}]}
const s=solve(spring)
close(s.U[0][0],1.2);close(s.U[0][1],.8)
close(s.R[0][0],8);close(s.R[0][1],8)
assert.deepEqual(s.fixed[0],[1,1,1,0,0,0])
for(const basis of [[B[0],B[0],B[2]],[B[0],B[1],[0,0,2]],null])
 assert.throws(()=>solve({...spring,supports:[{...spring.supports[0],basis}]}),/basis/)
const linear=(terms,value)=>({kind:'linear',terms,value})
const ctx={X:frame.nodes,n:18,index:[0,6,12].map(i=>Array.from({length:6},(_,j)=>i+j)),
 fixed:new Uint32Array(18),d:new Float64Array(18),cells:[]}
ctx.fixed[0]=1;ctx.d[0]=3
const run=equations=>reduce({...ctx,m:{equations}})
const tie=(master,slave)=>({kind:'tie',master,slave})
const loop=[tie(1,2),tie(0,1),tie(2,0)]
const t=run([...loop,linear([[0,1,2],[1,2,-1]],4),linear([[2,1,-4],[0,2,2]],-8)])
assert.equal(t.count,4)
const expand=(T,i)=>T.rows[i].reduce((a,[j,b])=>a+(j+2)*b,T.offset[i])
for(const h of [0,6,12]){
 close(expand(t,h),3)
 close(2*expand(t,h+1)-expand(t,h+2),4)
}
assert.throws(()=>run([...loop,linear([[2,0,1]],4)]),/conflict/)
assert.throws(()=>run([linear([[0,1,1],[0,1,-1]],0)]),/nonzero/)
assert.throws(()=>run([{...arm,extra:1}]),/unsupported/)
assert.throws(()=>run([linear([[1,6,1]],0)]),/component/)
assert.throws(()=>solve({...frame,equations:[linear([[1,2,1]],0)]}),/inactive/)
assert.throws(()=>run([tie(1,1)]),/distinct/)
assert.throws(()=>run([linear([[0,0,NaN]],0)]),/finite/)
// All three components of theta cross r for a skew arm.
const skew=reduce({...ctx,X:[[0,0,0],[1,2,3],[3,5,8]],m:{equations:[arm]}})
const u=Array.from({length:18},(_,i)=>expand(skew,i))
const [x,y,z]=u.slice(9)
;[5*y-3*z,2*z-5*x,3*x-2*y].forEach((v,i)=>close(u[12+i]-u[6+i],v))
console.log('PASS rigid moment transfer, rotated supports, affine equations, cycles, validation')
for(const m of [frame,spring,require('../../src/models/advanced-examples').arm,require('../../src/models/advanced-examples').ortho]){
 const p=solve({...m,solver:'multiplier'}),r=solve(m)
 for(const key of ['U','R'])p[key].flat().forEach((v,i)=>close(v,r[key].flat()[i]))
 close(p.energy,r.energy)
 close(p.solver.constraintWork,r.U.flat().reduce((s,v,i)=>s+v*r.R.flat()[i],0))
}
assert.throws(()=>solve({...frame,solver:'multiplier',supports:[]}),/ingular/)
console.log('Pivoted constraint solve matches elimination including reaction work.')
