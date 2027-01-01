;(()=>{
'use strict'
const node=typeof module!=='undefined'
const analyze=(node?require('./surface-topology'):SurfaceTopology).analyze
const {split,allQuads}=node?require('./surface-refine'):SurfaceRefine
const {extract,score,dist}=node?require('./surface-extract'):SurfaceExtract
const pair=node?require('./surface-pair'):pairQuads
const bvh=node?require('./surface-project'):projectSurface
const smooth=node?require('./surface-smooth'):smoothSurface
const F=Float64Array
function surfaceRemesh(mesh,opts={},engine){
 const {preserveShape=false,...options}=opts
 if(typeof preserveShape!=='boolean')throw Error('Expected a boolean preserveShape option.')
 const {maxDeviation,...setup}=options
 if(preserveShape){
  const limit=maxDeviation===undefined ? 0.05*(setup.length??mesh.length):maxDeviation
  if(!(Number.isFinite(limit)&&limit>0))throw Error('Use a positive sampled deviation limit.')
  // Keep the requested density where it resolves the source surface.
  const target=pass(mesh,setup,engine)
  const conform=target.stats.sampleMax>limit
  const result=conform?pass(mesh,setup,engine,true):target
  if(result.stats.sampleMax>limit)throw Error('Source refinement exceeded the sampled deviation limit.')
  Object.assign(result.stats,{conforming:conform,deviationLimit:limit})
  return result
 }
 if(maxDeviation===undefined)return pass(mesh,setup,engine)
 if(!(Number.isFinite(maxDeviation)&&maxDeviation>0))throw Error('Use a positive sampled deviation limit.')
 let length=setup.length??mesh.length,error=Infinity
 for(let i=0;i<5;i++,length*=.7){
  const result=pass(mesh,{...setup,length},engine)
  error=Math.min(error,result.stats.sampleMax)
  if(result.stats.sampleMax<=maxDeviation){
   Object.assign(result.stats,{passes:i+1,usedTarget:length})
   return result
  }
 }
 throw Error('Sampled deviation limit missed after five meshes. Smallest deviation '+error.toPrecision(5)+' mm.')
}
function pass(mesh,opts,engine,conform=false){
 const {length=mesh.length,crease=45,iterations=16,mode='mixed'}=opts
 if(!(length>0)||!Number.isFinite(length)||!Number.isFinite(crease)||crease<1||crease>180||
    !Number.isInteger(iterations)||iterations<1||iterations>80||!['tri','mixed','quad'].includes(mode)||
    Object.keys(opts).some(k=>!['length','crease','iterations','mode'].includes(k)))
   throw Error('Check the edge length, angle, iterations and output type.')
 if(mesh.vertices.length>30000||mesh.faces.length>60000)throw Error('Surface size limit exceeded.')
 const old=analyze(mesh,crease)
 const rt=engine??(node?require('../solver/wasm-runtime')():makeGFEM(gfemBytes))
 const h=mode==='quad'&&!conform?length*2:length,sym=mode==='tri'?6:4
 const input={vertices:mesh.vertices,faces:mesh.faces.flatMap(f=>f.length===3?[f]:[f.slice(0,3),[f[0],f[2],f[3]]])}
 // On fallback, retain source vertices and restrict flips and quad pairing
 // to effectively coplanar patches. Allow for a square's diagonal when splitting.
 const lock=conform ? 0.001 : crease
 const threshold=conform ? length*(sym===4?Math.SQRT2:1) : .83*h
 const closest=bvh(input),work=split(input,threshold)
 const orient=(T,it)=>rt.call('gfem_orient',T.normals,T.csr,T.ids,T.flags,F.of(sym,it),T.field)
 // split only adds vertices. With no splits or quad diagonals the original
 // analysis already has the identical ordered one-rings and field.
 const T=work.vertices.length===mesh.vertices.length && input.faces.length===mesh.faces.length
   ?old:analyze(work,crease)
 orient(T,iterations)
 let out={...work,field:T.field}
 if(!conform){
  const X=new F(3*work.vertices.length)
  for(let i=0;i<work.vertices.length;i++)X.set(work.vertices[i],3*i)
  const P=X.slice()
  rt.call('gfem_position',X,T.normals,T.field,T.csr,T.ids,T.flags,F.of(sym,iterations,h),P)
  out=extract(work,T,P,h,closest)
 }
 out=(node?require('./surface-flip'):flipSurface)(out,lock)
 const prior=out.field
 if(mode!=='tri')out=pair(out,prior,lock)
 if(mode==='quad'&&(!conform||out.faces.some(f=>f.length!==4))){
  const n=out.vertices.length
  out=conform?allQuads(out):smooth(allQuads(out,true),closest,crease,n)
 }else if(!conform)out=smooth(out,closest,lock)
 const {vertices,faces}=out,B=analyze(out,crease)
 if(old.euler!==B.euler||old.components!==B.components)throw Error('Topology changed. Try a smaller edge length.')
 const {field,normals,edges,area,euler,components}=B
 // Transport the solved orientation onto the remeshed normals.
 for(let i=0;i<prior.length/3;i++)if(!B.flags[i]){
  const n=normals.subarray(3*i,3*i+3),q=prior.slice(3*i,3*i+3)
  const p=q.reduce((s,v,d)=>s+v*n[d],0)
  for(let d=0;d<3;d++)q[d]-=p*n[d]
  const t=Math.hypot(...q)
  if(t>1e-9)field.set(q.map(v=>v/t),3*i)
 }
 orient(B,Math.min(8,iterations))
 const quality=F.from(faces,f=>score(f.map(i=>vertices[i])))
 const meanLength=edges.reduce((s,{a,b})=>s+dist(vertices[a],vertices[b]),0)/edges.length
 const distances=(node?require('./surface-distance'):surfaceDistance)(input,out,closest)
 return {vertices,faces,field,normals,quality,stats:{...distances,inputArea:old.area,area,euler,components,meanLength}}
}
if(node)module.exports=surfaceRemesh
else globalThis.surfaceRemesh=surfaceRemesh
})()
