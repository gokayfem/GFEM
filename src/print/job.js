// Print jobs run in a dedicated worker. Reuse topology checks across poses and slices.
;(()=>{
'use strict'
let source,mesh,audit,crossings,wall,limit,ready
function inspect(data){
 const {options}=data
 if(data.source){
  source=data.source
  audit=crossings=wall=null
 }
 ready=false
 const rank=PrintPose.rank(source,options)
 const up=options.auto?rank[0].up:options.up
 mesh=PrintPose.place(source,up,options.bed)
 const pose=PrintPose.analyze(mesh,options)
 audit??=PrintAudit.check(source)
 crossings??=PrintIntersections.check(source)
 if(!wall||limit!==options.wall){
  wall=PrintThickness.check(source,options.wall)
  limit=options.wall
 }
 ready=audit.ok&&crossings.complete&&!crossings.pairs&&pose.fits
 return {mesh,audit,crossings,wall,rank,pose,up,ready}
}
function run(data){
 switch(data.task){
  case 'inspect':return inspect(data)
  case 'topology':{
   const result=PrintTopology.optimize(data.params)
   const surface=PrintVoxel.surface(result,data.params.threshold,data.params.cell,data.params.smooth!==false)
   return {surface,history:result.history}
  }
  case 'lattice':return {surface:PrintLattice.make(data.params)}
  case 'repair':return PrintRepair.repair(data.source)
  case 'paths':return PrintGCode.read(data.text)
  case 'slice':return data.adaptive?PrintAdaptive.slice(mesh,data.z,{...data,stress:source.stress}):PrintLayers.slice(mesh,data.z,data)
  case 'export':{
   if(!ready)throw Error('Check the part before export.')
   if(data.format==='3mf')return Print3MF.write(mesh)
   // Float32 encoding and STL's lack of indices can merge distinct vertices.
   const bytes=PrintSTL.write(mesh),roundTrip=PrintSTL.read(bytes)
   const check=PrintAudit.check(roundTrip),pairs=PrintIntersections.check(roundTrip)
   if(!check.ok||!pairs.complete||pairs.pairs||mesh.vertices.length!==roundTrip.vertices.length)
    throw Error('STL precision could change this mesh. Use 3MF.')
   return bytes
  }
  default:throw Error('Unknown print operation.')
 }
}
globalThis.PrintJob={run}
})()
