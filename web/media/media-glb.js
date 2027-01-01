;(() => {
 'use strict'
 // GLB uses a right-handed Y-up basis in metres. A -90 degree rotation
 // about X preserves triangle winding and applies equally to morph deltas.
 function vectors(a,start,scale){
  const out=new Float32Array(a.length/8*3)
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=start,j=0;i<a.length;i+=8,j+=3){
   out[j]=a[i]*scale
   out[j+1]=a[i+2]*scale
   out[j+2]=-a[i+1]*scale
   for(let k=0;k<3;k++){
    min[k]=Math.min(min[k],out[j+k])
    max[k]=Math.max(max[k],out[j+k])
   }
  }
  return {out,min,max}
 }
 function rgb(hex){
  if(/^#[0-9a-f]{3}$/i.test(hex))hex='#'+[...hex.slice(1)].map(v=>v+v).join('')
  if(!/^#[0-9a-f]{6}$/i.test(hex))throw Error('Expected a hex palette color.')
  return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
 }
 function linear(c){return c<=.04045?c/12.92:((c+.055)/1.055)**2.4}
 function colors(a,palette){
  const out=new Float32Array(a.length/8*3)
  for(let i=6,j=0;i<a.length;i+=8,j+=3){
   const t=Math.max(0,Math.min(1,a[i]))*5,k=Math.min(4,Math.floor(t)),s=t-k
   for(let c=0;c<3;c++)out[j+c]=linear(a[i]<0?.43:(1-s)*palette[k][c]+s*palette[k+1][c])
  }
  return out
 }
 function encode(doc,parts){
  const json=new TextEncoder().encode(JSON.stringify(doc))
  const padded=Math.ceil(json.length/4)*4,bytes=doc.buffers[0].byteLength
  const head=new ArrayBuffer(20),bin=new ArrayBuffer(8)
  const h=new DataView(head),b=new DataView(bin)
  h.setUint32(0,0x46546c67,true)
  h.setUint32(4,2,true)
  h.setUint32(8,28+padded+bytes,true)
  h.setUint32(12,padded,true)
  h.setUint32(16,0x4e4f534a,true)
  b.setUint32(0,bytes,true)
  b.setUint32(4,0x004e4942,true)
  return new Blob([head,json,new Uint8Array(padded-json.length).fill(32),bin,...parts],{type:'model/gltf-binary'})
 }
 globalThis.gfemMediaGLB=function(source,index,pose,options){
  const {title,field,unit,lo,hi,worldUnit='mm',factor,frames}=source
  const {shape}=pose
  if(!['mm','m'].includes(worldUnit))throw Error('Unknown model length unit.')
  if(!Number.isInteger(index)||index<0||index>=frames)throw RangeError('Invalid export frame.')
  if(![lo,hi,factor,shape].every(Number.isFinite)||shape<0||shape>1)throw Error('Invalid field range or deformation.')
  if(options.palette?.length!==6)throw Error('Expected six palette colors.')
  const palette=options.palette.map(rgb),scale=worldUnit==='m'?1:.001
  const sample=source.get(index)
  const groups=[['triangles',4,3],['lines',1,2],['points',0,1]].filter(([name])=>sample[name]?.length)
  if(!groups.length)throw Error('No geometry to export.')
  let count=0,morph=false
  for(const [name,,arity] of groups){
   const a=sample[name]
   if(!(a instanceof Float32Array)||a.length%(8*arity))throw Error('Invalid '+name+' vertex data.')
   count+=a.length/8
   if(count>1500000)throw Error('GLB exceeds 1.5 million vertices. Use a smaller mesh.')
   if(!a.every(Number.isFinite))throw Error('Cannot export nonfinite geometry or field values.')
   for(let i=3;i<a.length&&!morph;i+=8)morph=!!(a[i]||a[i+1]||a[i+2])
  }
  const play=morph&&frames===1&&shape>0
  const extras={field,unit,range:[lo,hi],frameIndex:index,frameCount:frames,time:sample.time,
   worldUnit,metersPerUnit:scale,axisMapping:'X,Z,-Y',deformationMagnification:factor,
   shape,displayedMagnification:shape*factor,note:source.note,palette:options.palette,
   animation:play?'Display interpolation, not physical time':null}
  const primitives=[],mesh={name:title,primitives},parts=[]
  const doc={asset:{version:'2.0',generator:'GFEM Media'},scene:0,scenes:[{name:title,nodes:[0],extras}],
   nodes:[{mesh:0,name:title}],meshes:[mesh],accessors:[],bufferViews:[],buffers:[{byteLength:0}],
   materials:[{doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.72}}]}
  // Each typed array starts on a 4-byte boundary. Keep them as Blob parts
  // to avoid an extra concatenation buffer for large expanded meshes.
  function add(data,type,bounds={},vertex=true){
   const buffer=doc.buffers[0]
   const bufferView=doc.bufferViews.push({buffer:0,byteOffset:buffer.byteLength,byteLength:data.byteLength,
    target:vertex?34962:undefined})-1
   buffer.byteLength+=data.byteLength
   parts.push(data)
   return doc.accessors.push({bufferView,type,componentType:5126,count:data.length/(type==='VEC3'?3:1),...bounds})-1
  }
  function position(a,start){
   const {out,min,max}=vectors(a,start,scale)
   return add(out,'VEC3',{min,max})
  }
  for(const [name,mode] of groups){
   const a=sample[name]
   const attributes={POSITION:position(a,0),COLOR_0:add(colors(a,palette),'VEC3')}
   if(mode===0){
    const radius=new Float32Array(a.length/8)
    for(let i=0;i<radius.length;i++)radius[i]=a[i*8+7]*scale
    attributes._RADIUS=add(radius,'SCALAR')
   }
   const primitive={mode,attributes,material:0}
   if(morph)primitive.targets=[{POSITION:position(a,3)}]
   primitives.push(primitive)
  }
  if(morph)mesh.weights=[shape]
  if(play){
   const duration=Math.fround(options.seconds)
   if(!(duration>0&&Number.isFinite(duration)&&Math.fround(duration/2)>0))throw Error('Invalid animation duration.')
   const input=add(new Float32Array([0,duration/2,duration]),'SCALAR',{min:[0],max:[duration]},false)
   const output=add(new Float32Array([0,shape,0]),'SCALAR',{},false)
   doc.animations=[{name:'Deformation preview',samplers:[{input,output,interpolation:'LINEAR'}],
    channels:[{sampler:0,target:{node:0,path:'weights'}}]}]
  }
  return encode(doc,parts)
 }
})()
