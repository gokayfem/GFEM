;(()=>{
'use strict'
let runtime,ready,failed=false
function surface(vertices,faces){
 runtime??=makeGFEM(gfemBytes)
 const x=new Float64Array(3*vertices.length),ids=new Uint32Array(3*faces.length)
 vertices.forEach((p,i)=>x.set(p,i*3))
 faces.forEach((f,i)=>ids.set(f,i*3))
 const metrics=new Float64Array(faces.length*5)
 runtime.call('gfem_surface',x,ids,metrics)
 return metrics
}
async function init(){
 const adapter=await navigator.gpu.requestAdapter()
 if(!adapter)return null
 const device=await adapter.requestDevice()
 device.lost.then(()=>{ready=null})
 const module=device.createShaderModule({code:studioNormalShader})
 const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'shade'}})
 return {device,pipeline}
}
async function smooth(corners,groups,current){
 if(!navigator.gpu||failed)return null
 const context=await (ready??=init())
 if(!context||!current())return null
 const {device,pipeline}=context
 const count=corners.length/4,ids=new Uint32Array(count),ranges=new Uint32Array(2*count)
 let first=0
 for(const group of groups.values()){
  ids.set(group,first)
  for(const i of group){ranges[2*i]=first;ranges[2*i+1]=group.length}
  first+=group.length
 }
 const buffers=[]
 function make(size,usage){
  const b=device.createBuffer({size,usage})
  buffers.push(b)
  return b
 }
 const {STORAGE,COPY_SRC,COPY_DST,MAP_READ}=GPUBufferUsage
 try{
  const inputs=[corners,ranges,ids].map(data=>{
   const b=make(data.byteLength,STORAGE|COPY_DST)
   device.queue.writeBuffer(b,0,data)
   return b
  })
  const out=make(corners.byteLength,STORAGE|COPY_SRC),read=make(corners.byteLength,MAP_READ|COPY_DST)
  const entries=[...inputs,out].map((buffer,binding)=>({binding,resource:{buffer}}))
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass()
  pass.setPipeline(pipeline)
  pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries}))
  pass.dispatchWorkgroups(Math.ceil(count/64))
  pass.end()
  encoder.copyBufferToBuffer(out,0,read,0,corners.byteLength)
  device.queue.submit([encoder.finish()])
  await read.mapAsync(GPUMapMode.READ)
  if(!current())return null
  const result=new Float32Array(read.getMappedRange()).slice()
  read.unmap()
  if(result[3]!==1||result.at(-1)!==1||!result.every(Number.isFinite))throw Error('Invalid normal buffer')
  return result
 }finally{for(const buffer of buffers)buffer.destroy()}
}
globalThis.GFEMStudioCompute={
 surface,
 available:()=>!!navigator.gpu&&!failed,
 smooth(...args){return smooth(...args).catch(e=>{
  failed=true
  console.warn('WebGPU smoothing unavailable. Using CPU normals.',e.message)
  return null
 })}
}
})()
