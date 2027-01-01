'use strict'
// Run with Koffi and the Windows DLL. Compare every exported number.
const P=require('../../src/project/project'),a=require('node:assert/strict')
const rt=require('../../src/solver/native-elements')()
let worst=0
function same(x,y,key){
 if(typeof x==='number'){
  const diff=Math.abs(x-y)/Math.max(1,Math.abs(x),Math.abs(y))
  worst=Math.max(worst,diff)
  a(diff<1e-7,'Disagreement at '+key+' of '+diff)
 }else if(x&&typeof x==='object'){
  a.deepEqual(Object.keys(x),Object.keys(y))
  for(const k of Object.keys(x))same(x[k],y[k],key+'.'+k)
 }else a.equal(x,y)
}
try{
 const jobs=Object.keys(P.types).map(k=>[k,P.example(k)])
 jobs.push(['structural',{model:{...require('../../src/mesh/stress-refine').example(),solver:'pcg-mg'},options:{}}])
 for(const [type,fn] of [['impact','mixed'],['buckling','quadratic'],['impact','multi'],['modes','enhanced'],['thermal','nonmatching'],['convergence','spatial'],['visco','creep'],['stability','column'],['calibration','tabulated']])
  jobs.push([type,P.engine(type)[fn]()])
 jobs.push(['structural',{model:require('../../examples/rotor.gfem.json'),options:{}}])
 jobs.push(['structural',require('../../src/mesh/mesh-tools').loadedBore()],['structural',require('../../src/project/pressure-map').example()])
 for(const [kind,{model,options}] of jobs){
  const p=P.empty(),id=P.addModel(p,model,kind,options)
  same(P.execute(p,id),P.execute(p,id,rt),kind)
 }
 const p=P.empty(),x=P.engine('calibration').linkedExample(),cal=P.addModel(p,x.model,'calibration',x.options)
 const part=p.parts[0].id,heat=P.addStudy(p,part,'thermal','Temperature',x.thermal)
 const id=P.addStudy(p,part,'structural','Expansion')
 Object.assign(p.studies.at(-1),{material:cal,temperature:heat})
 same(P.execute(p,id),P.execute(p,id,rt),'softening')
 const bracket=P.empty(),k=require('../../src/studies/bracket-study')(bracket)
 same(P.execute(bracket,k),P.execute(bracket,k,rt),'bracket')
 console.log(jobs.length+2,'project examples matched using Windows and Wasm kernels. Max scaled difference',worst)
}finally{rt.close()}
