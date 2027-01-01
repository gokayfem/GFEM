'use strict'
const assert=require('node:assert/strict'),kernel=require('../../src/mechanics/interfaces')
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' vs '+b)
const origin=[0,0,0],ground=(law,k=12)=>kernel('Ground1',[origin],{k,interface:law})
const gap={kind:'gap',clearance:1},cable={kind:'cable'},bond={kind:'cohesive',onset:1,failure:3}
// All changes of slope are included, so trapezoidal work must be exact.
function path(law,points){
 const local=ground(law)
 let old=null,work=0,previous=0,force=0,loss=0
 for(const [x,F,t,D=0] of points){
  const state=local.response([x,4,-7],old)
  work+=(force+F)*(x-previous)/2
  const {energy,dissipation,resultants}=state.output
  near(state.force[0],F)
  near(state.force[1],0)
  near(state.force[2],0)
  near(resultants[0].extension,x)
  near(resultants[0].force,F)
  near(state.k[0],t)
  near(dissipation,D)
  near(energy+dissipation,work)
  assert(dissipation>=loss)
  previous=x;force=F;loss=dissipation
  old=Object.freeze(state.history)
 }
 return old
}
path(gap,[[2,0,0],[-1,0,12],[-3,-24,12],[-1,0,12],[0,0,0]])
path(cable,[[-2,0,0],[0,0,12],[2,24,12],[0,0,12],[-1,0,0]])
assert.deepEqual(path(bond,[[1,12,12],[2,6,-6,9],[1,3,3,9],[0,0,12,9],[-1,-12,12,9],
 [0,0,12,9],[2,6,3,9],[3,0,0,18],[4,0,0,18],[0,0,12,18],[-2,-24,12,18],
 [0,0,12,18],[1,0,0,18]]),[4])
const pair=kernel('Spring2',[origin,[3,4,0]],{k:12,interface:bond})
const u=[1,2,3,3,3,99],old=Object.freeze([1])
pair.response([0,0,0,8,8,0],old) // rejected trial must not damage subsequent steps
const s=pair.response(u,old)
near(s.output.resultants[0].damage,.75)
near(s.force[0],-3.6)
near(s.force[1],-4.8)
for(let i=0;i<3;i++)near(s.force[i]+s.force[i+3],0)
for(let j=0;j<6;j++){
 const shifted=h=>pair.response(u.map((v,i)=>i===j?v+h:v),old).force
 const plus=shifted(1e-5),minus=shifted(-1e-5)
 for(let i=0;i<6;i++)near(s.k[6*i+j],(plus[i]-minus[i])/2e-5)
}
const coincident=kernel('Spring2',[origin,origin],{dir:[0,-2,0],k:12,interface:cable})
near(coincident.response([0,1,0,0,0,0]).force[1],12)
for(const law of [null,{},[],{kind:'friction'},{kind:'gap'},{...gap,clearance:-1},
 {...gap,clearance:Infinity},{...cable,dir:[1,0,0]},{...bond,onset:0},{...bond,failure:1},
 {...bond,failure:NaN},{...bond,onset:'1'}])assert.throws(()=>ground(law),/Interface/)
for(const k of [null,0,-1,Infinity,'12'])assert.throws(()=>ground(cable,k),/k must/)
assert.throws(()=>kernel('Truss2',[origin,[1,0,0]],{k:12,interface:cable}),/Spring2/)
assert.throws(()=>ground(bond).response(origin,[-1]),/history/)
console.log('Interfaces passed: gap, cable, cohesive work, reversals, reclosure, tangent and validation.')
// Parallel elastic support stabilizes the descending branch under force control.
const rt=require('../../src/models/model').getGFEM()
function run(steps){
 return require('../../src/mechanics/elements').solve({nodes:[origin,[1,0,0]],
  elements:[{type:'Spring2',nodes:[0,1],props:{k:12,interface:bond}},
   {type:'Ground1',nodes:[1],props:{k:12}}],
  supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
  loads:[{kind:'nodal',nodes:[1],vector:[1]}],steps},rt)
}
const first=run({factors:[30]})
near(first.U[1][0],2)
near(first.R[0][0],-6)
const resumed=run({factors:[15,36,-24,12],restart:JSON.parse(JSON.stringify(first.steps.checkpoint))})
resumed.steps.frames.forEach((frame,i)=>near(frame.U[1][0],[1,3,-1,1][i]))
near(resumed.results[0].dissipation,18)
near(resumed.results[0].energy,0)
console.log('Interface continuation and restart passed.')
