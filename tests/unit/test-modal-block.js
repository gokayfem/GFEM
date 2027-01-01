'use strict'
const assert=require('node:assert/strict')
const rt=require('../../src/models/model').getGFEM()
const {run,enhanced}=require('../../src/studies/sparse-modes')
const {model,options}=enhanced()
const widths=[]
// Compare every block column against the original single-RHS kernel.
const result=run(model,options,{call(name,...args){
 if(name!=='gfem_sparse_multi')return rt.call(name,...args)
 const [ptr,col,L,Y]=args,n=ptr.length-1,width=Y.length/n
 widths.push(width)
 const before=Y.slice(),x=new Float64Array(n)
 rt.call(name,...args)
 for(let j=0;j<width;j++){
  for(let i=0;i<n;i++)x[i]=before[i*width+j]
  rt.call('gfem_sparse_solve',ptr,col,L,x)
  for(let i=0;i<n;i++)assert.equal(Y[i*width+j],x[i])
 }
}})
assert.deepEqual(widths,Array.from({length:result.summary.Iterations},()=>[32,16]).flat())
assert.ok(result.summary['Mass orthogonality error']<1e-10)
assert.ok(result.modes.every(m=>m.residual<=options.tolerance))
assert.ok(Math.abs(result.modes[5].frequency-9448.428)<.001)
console.log('Enhanced modal blocks passed scalar solve, orthogonality and residual checks.')
