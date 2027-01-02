// Bundled with the Manifold module and GFEM's checks. No network requests.
self.onmessage=async({data:{inputs=[],operation,fill,stl,binary,task,params}})=>{
 try{
  for(const {vertices,triangles,name} of inputs){
   const check=PrintAudit.check({vertices,faces:triangles})
   if(!check.ok)throw Error(name+' · '+check.errors.join(' '))
  }
  const kernel=await Module({locateFile:name=>name,wasmBinary:Uint8Array.from(atob(binary),x=>x.charCodeAt(0))})
  kernel.setup()
  if(task==='web'){
   const solved=WebOptimize.optimize(params,progress=>self.postMessage({progress}))
   const profile=WebProfile.reconstruct(kernel,solved)
   self.postMessage({value:{...profile,history:solved.history,results:solved.results}})
   return
  }
  const recipe=combineSolids(kernel,inputs,operation,fill)
  function validate(vertices){
   const surface={vertices,faces:recipe.triangles}
   const audit=PrintAudit.check(surface)
   if(!audit.ok)throw Error(audit.errors.join(' ')+(audit.reversedComponents?' Try Fill enclosed cavities if the voids are unwanted.':''))
   const check=PrintIntersections.check(surface)
   if(!check.complete||check.pairs)throw Error(check.warning||'Result still has '+check.pairs+' intersecting triangle pairs.')
  }
  validate(recipe.vertices)
  let deviation
  if(stl){
   const rounded=prepareFloatSolid(recipe.vertices,recipe.triangles,PrintIntersections)
   validate(rounded.vertices)
   recipe.vertices=rounded.vertices
   deviation=rounded.deviation
  }
  self.postMessage({recipe,deviation})
 }catch(e){self.postMessage({error:e.message||'Could not combine these surfaces.'})}
}
