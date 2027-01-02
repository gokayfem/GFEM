;(()=>{
'use strict'
const node=typeof module!=='undefined'
function normalize(r){
 if(r?.kind==='scene')return r
 return {kind:'scene',active:0,objects:[{recipe:r}]}
}
function vector(v,fallback,positive=false){
 if(v===undefined)return fallback
 if(!Array.isArray(v)||v.length!==3||!v.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e9&&(!positive||x>0)))throw Error('Invalid XYZ transform. Scale must be positive.')
 return v
}
function transform(scene,index){
 const chain=[],seen=new Set()
 while(index!=null){
  if(!Number.isInteger(index)||!scene.objects[index]||seen.has(index))throw Error('Choose an existing parent outside this object’s descendants.')
  seen.add(index)
  const obj=scene.objects[index]
  const shift=vector(obj.position,[0,0,0]),scale=vector(obj.scale,[1,1,1],true)
  const angles=vector(obj.rotation,[0,0,0]).map(x=>x*Math.PI/180)
  const c=angles.map(Math.cos),s=angles.map(Math.sin)
  chain.push({shift,scale,c,s,hidden:obj.hidden})
  index=obj.parent
 }
 function move(point,inverse,normal=false){
  const p=point.slice()
  for(let t=0;t<chain.length;t++){
   const {shift,scale,c,s}=chain[inverse?chain.length-1-t:t]
   for(let j=0;j<3;j++)p[j]=inverse?p[j]-shift[j]:normal?p[j]/scale[j]:p[j]*scale[j]
   for(let j=0;j<3;j++){
    const axis=inverse?2-j:j,i=(axis+1)%3,k=(axis+2)%3,x=p[i],y=p[k],sn=inverse?-s[axis]:s[axis]
    p[i]=c[axis]*x-sn*y;p[k]=sn*x+c[axis]*y
   }
   for(let j=0;j<3;j++)p[j]=inverse?p[j]/scale[j]:normal?p[j]:p[j]+shift[j]
  }
  return p
 }
 return {move,hidden:chain.some(x=>x.hidden)}
}
function material(m={}){
 const {color='#398db5',roughness=.38,metallic=.1}=m
 if(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||![roughness,metallic].every(n=>Number.isFinite(n)&&n>=0&&n<=1))
  throw Error('Choose a hex color and roughness and metallic values between 0 and 1.')
 return {color,roughness,metallic}
}
function modify(base,mods=[]){
 if(!Array.isArray(mods)||mods.length>16)throw Error('Use up to 16 modifiers per object.')
 if(base.lines&&mods.length)throw Error('Sweep the path into a surface before adding modifiers.')
 let mesh=base
 const warnings=[...(base.warnings||[])]
 for(const m of mods){
  if(!m||typeof m!=='object')throw Error('Invalid modifier.')
  if(m.enabled===false)continue
  const before=mesh
  if(['decimate','bevel','remesh'].includes(m.type)){
   const extra=node?require('./mesh-ops'):globalThis.GFEMMeshOps
   mesh=extra.apply(mesh,m)
  }else{
   const basic=node?require('./modifiers'):globalThis.GFEMModifiers
   mesh=basic.apply(mesh,[m])
  }
  if(mesh.vertices.length>120000||mesh.triangles.length>120000)throw Error('Reduce the modifier count or mesh density.')
  if(mesh!==before&&mesh.warnings)warnings.push(...mesh.warnings)
 }
 return mesh!==base&&warnings.length?{...mesh,warnings}:mesh
}
function build(scene){
 const {objects,active=0}=scene
 if(scene.name!=null&&(typeof scene.name!=='string'||scene.name.length>120))throw Error('Use a scene name up to 120 characters.')
 if(!Array.isArray(objects)||!objects.length||objects.length>32||!Number.isInteger(active)||!objects[active])throw Error('Use 1–32 objects and a valid active index.')
 const engine=node?require('./engine'):globalThis.GFEMGeometry
 const vertices=[],triangles=[],gradients=[],cornerNormals=[],faceStyles=[],faceObjects=[],ranges=[],warnings=[]
 let lines,total=0
 for(const [i,obj] of objects.entries()){
  if(!obj?.recipe||obj.recipe.kind==='scene')throw Error('Each object needs one non-scene geometry recipe.')
  if(obj.hidden!==undefined&&typeof obj.hidden!=='boolean')throw Error('Use true or false for visibility.')
  const xform=transform(scene,i),style=material(obj.material)
  let base
  try{base=engine.build(obj.recipe)}
  catch(e){throw Error('objects['+i+'].recipe · '+e.message)}
  if(base.lines&&objects.length>1)throw Error('Turn the curve into a sweep before combining it with other objects.')
  const local=modify(base,obj.modifiers)
  total+=local.vertices.length+local.triangles.length
  if(total>240000)throw Error('Reduce scene complexity or remove unused objects.')
  if(xform.hidden){ranges.push(null);continue}
  if(local.warnings)warnings.push(...local.warnings)
  const start=vertices.length
  ranges.push({start,count:local.vertices.length,faceStart:triangles.length,faceCount:local.triangles.length})
  for(const p of local.vertices)vertices.push(xform.move(p,false))
  if(local===base&&base.gradients)base.gradients.forEach((n,i)=>{gradients[start+i]=xform.move(n,false,true)})
  if(local===base&&base.cornerNormals){const first=triangles.length;base.cornerNormals.forEach((c,i)=>{cornerNormals[first+i]=c.map(n=>xform.move(n,false,true))})}
  for(const f of local.triangles){
   triangles.push(f.map(v=>v+start));faceStyles.push(style);faceObjects.push(i)
  }
  if(local.lines)lines=local.lines
 }
 if(!vertices.length)throw Error('Keep at least one object visible.')
 const combined=engine.measure({vertices,triangles,lines,warnings})
 return {...combined,gradients,cornerNormals,faceStyles,faceObjects,ranges}
}
const api={build,normalize,modify,toLocal:(s,i,p)=>transform(s,i).move(p,true),toWorld:(s,i,p)=>transform(s,i).move(p,false)}
if(node)module.exports=api
else globalThis.GFEMScene=api
})()
