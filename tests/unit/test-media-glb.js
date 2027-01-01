'use strict'
const assert=require('node:assert/strict')
require('../../web/media/media-glb.js')
const options={seconds:3.2,palette:['#000','#f00','#ff0','#0ff','#00f','#fff']}
const pose={shape:.5}
const triangles=new Float32Array([
 1000,2000,3000,0,0,200,0,0,
 2000,2000,3000,0,0,200,.1,0,
 1000,3000,3000,0,0,200,1,0
])
const source={title:'Test \u00b5m',field:'Displacement',unit:'mm',lo:0,hi:20,factor:10,frames:1,
 get:()=>({triangles,lines:triangles.slice(0,16),points:new Float32Array([0,0,0,0,0,0,-1,10])})}

async function decode(blob){
 assert.equal(blob.type,'model/gltf-binary')
 const bytes=await blob.arrayBuffer(),view=new DataView(bytes)
 const word=i=>view.getUint32(i,true)
 assert.equal(word(0),0x46546c67)
 assert.equal(word(4),2)
 assert.equal(word(8),blob.size)
 assert.equal(word(16),0x4e4f534a)
 const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,word(12))))
 const start=28+word(12)
 assert.equal(start%4,0)
 assert.equal(word(start-4),0x004e4942)
 assert.equal(word(start-8),doc.buffers[0].byteLength)
 assert.equal(start+word(start-8),blob.size)
 const read=i=>{
  const a=doc.accessors[i],v=doc.bufferViews[a.bufferView]
  assert.equal(a.componentType,5126)
  assert.equal(v.byteOffset%4,0)
  assert.equal(v.byteLength,a.count*(a.type==='VEC3'?12:4))
  return Array.from(new Float32Array(bytes,start+v.byteOffset,v.byteLength/4))
 }
 return {doc,read,mesh:doc.meshes[0],extras:doc.scenes[0].extras}
}
async function run(){
 const {doc,read,mesh,extras}=await decode(gfemMediaGLB(source,0,pose,options))
 assert.equal(doc.asset.version,'2.0')
 assert(doc.materials[0].doubleSided)
 assert.equal(extras.metersPerUnit,.001)
 assert.deepEqual(extras.range,[0,20])
 assert.equal(extras.displayedMagnification,5)
 assert.deepEqual(mesh.primitives.map(q=>q.mode),[4,1,0])
 assert.deepEqual(mesh.weights,[.5])
 for(const p of mesh.primitives)assert.equal(p.targets.length,1)
 const [surface,,points]=mesh.primitives
 assert.deepEqual(read(surface.attributes.POSITION),[1,3,-2,2,3,-2,1,3,-3])
 assert.deepEqual(doc.accessors[surface.attributes.POSITION].min,[1,3,-3])
 assert.deepEqual(doc.accessors[surface.attributes.POSITION].max,[2,3,-2])
 assert.deepEqual(read(surface.targets[0].POSITION).slice(0,3),[0,Math.fround(.2),-0])
 const rgb=read(surface.attributes.COLOR_0)
 assert(Math.abs(rgb[3]-.214041)<1e-6)
 assert.deepEqual(rgb.slice(6),[1,1,1])
 assert.equal(read(points.attributes._RADIUS)[0],Math.fround(.01))
 const animation=doc.animations[0]
 assert.deepEqual(animation.channels[0].target,{node:0,path:'weights'})
 assert.deepEqual(read(animation.samplers[0].input),[0,1.6,3.2].map(Math.fround))
 assert.deepEqual(read(animation.samplers[0].output),[0,.5,0])
 const history={...source,frames:3,worldUnit:'m',get:i=>({triangles,time:i+' s'})}
 const frame=await decode(gfemMediaGLB(history,2,pose,options))
 assert.equal(frame.doc.animations,undefined)
 assert.equal(frame.extras.time,'2 s')
 assert.equal(frame.extras.frameIndex,2)
 assert.equal(frame.read(frame.mesh.primitives[0].attributes.POSITION)[0],1000)
 assert.equal(frame.mesh.weights[0],.5)
 const fixed=await decode(gfemMediaGLB({...source,get:()=>({points:source.get().points})},0,pose,options))
 assert.equal(fixed.mesh.weights,undefined)
 assert.equal(fixed.doc.animations,undefined)
 assert.throws(()=>gfemMediaGLB(source,1,pose,options),/frame/)
 assert.throws(()=>gfemMediaGLB({...source,worldUnit:'foo'},0,pose,options),/unit/)
 assert.throws(()=>gfemMediaGLB({...source,get:()=>({})},0,pose,options),/geometry/)
 assert.throws(()=>gfemMediaGLB({...source,get:()=>({triangles:triangles.slice(1)})},0,pose,options),/vertex/)
 assert.throws(()=>gfemMediaGLB({...source,get:()=>({points:new Float32Array(8).fill(NaN)})},0,pose,options),/nonfinite/)
 console.log('GLB structure, units, morph playback, selected frame and validation passed')
}
run().catch(e=>{console.error(e);process.exitCode=1})
