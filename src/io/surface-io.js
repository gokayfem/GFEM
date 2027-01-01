// Wavefront surface geometry. OBJ indices are one-based, mesh indices zero-based.
;(()=>{
'use strict'
const defaultLimit={count:30000,label:'30,000'},geometryLimit={count:120000,label:'120,000'}
// Grouping and display records carry no geometry.
const objMetadata=new Set(['','o','g','s','mg','mtllib','usemtl','usemap','maplib','bevel','c_interp','d_interp','lod','shadow_obj','trace_obj','ctech','stech'])
const vertexLimit=options=>options?.geometry===true?geometryLimit:defaultLimit
function check(ok,message){if(!ok)throw Error(message)}
function validate({vertices,faces},limit){
 check(Array.isArray(vertices)&&vertices.length>0&&vertices.length<=limit.count,'Expected 1 to '+limit.label+' vertices.')
 check(Array.isArray(faces)&&faces.length,'Expected triangle or quad faces.')
 for(const v of vertices)check(Array.isArray(v)&&v.length===3&&v.every(Number.isFinite),'Expected finite XYZ coordinates.')
 for(const f of faces){
  check(Array.isArray(f)&&(f.length===3||f.length===4),'Only triangles and quads are supported.')
  check(new Set(f).size===f.length&&f.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length),'Repeated or invalid face index.')
 }
}
function readOBJ(source,options){
 const limit=vertexLimit(options)
 const vertices=[],faces=[]
 const skipped=new Map()
 let textures=0,normals=0,line=0
 for(const raw of source.split(/\r\n?|\n/)){
  line++
  const [kind,...args]=raw.split('#',1)[0].trim().split(/\s+/)
  const at='OBJ line '+line+' — '
  if(kind==='v'||kind==='vt'||kind==='vn'){
   const values=args.map(Number)
   check(values.every(Number.isFinite)&&args.every(s=>/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)),at+'expected finite coordinates.')
   if(kind==='v'){
    check(values.length>=3,at+'expected XYZ coordinates.')
    check(vertices.length<limit.count,at+'maximum '+limit.label+' vertices.')
    vertices.push(values.slice(0,3))
   }else if(kind==='vt'){
    check(values.length>=1&&values.length<=3,at+'invalid texture coordinate.')
    textures++
   }else{
    check(values.length===3,at+'invalid normal.')
    normals++
   }
  }else if(kind==='f'){
   check(args.length===3||args.length===4,at+'only triangles and quads are supported.')
   function index(token,count){
    const n=Number(token),i=n<0?count+n:n-1
    check(/^[+-]?\d+$/.test(token)&&i>=0&&i<count,at+'invalid index '+token)
    return i
   }
   const face=args.map(s=>{
    const fields=s.split('/')
    check(fields.length<=3&&fields.at(-1)!=='',at+'invalid face reference.')
    if(fields[1])index(fields[1],textures)
    if(fields[2])index(fields[2],normals)
    return index(fields[0],vertices.length)
   })
   check(new Set(face).size===face.length,at+'repeated face index.')
   faces.push(face)
  }else if(!objMetadata.has(kind)){
   const name=skipped.size<8||skipped.has(kind)?kind.slice(0,24):'other'
   skipped.set(name,(skipped.get(name)||0)+1)
  }
 }
 const mesh={vertices,faces}
 validate(mesh,limit)
 if(skipped.size)mesh.warnings=['Skipped unsupported OBJ records: '+[...skipped].map(([k,c])=>k+' ×'+c).join(', ')+'. Only faces were imported.']
 return mesh
}
function writeOBJ(mesh,options){
 validate(mesh,vertexLimit(options))
 const lines=['# GFEM surface']
 for(const v of mesh.vertices)lines.push('v '+v.join(' '))
 for(const f of mesh.faces)lines.push('f '+f.map(i=>i+1).join(' '))
 return lines.join('\n')+'\n'
}
const sub=(a,b)=>a.map((x,i)=>x-b[i])
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const norm=a=>Math.hypot(...a)
// Test the same reference plane and corner Jacobians as structural.js.
function splitFace(f,nodes,line){
 const p=f.map(i=>nodes[i]),edges=p.map((v,i)=>sub(p[(i+1)%p.length],v))
 const size=Math.max(...p.map(v=>norm(sub(v,p[0]))))
 const corners=edges.map((e,i)=>cross(e,edges[(i+1)%p.length]))
 const n=corners.at(-1),length=norm(n)
 const threshold=size*size*1e-12
 check(length>threshold,'Degenerate surface face '+line)
 if(f.length===3)return [f]
 if(Math.abs(dot(sub(p[2],p[0]),n))<=length*size*1e-10&&
    corners.every(c=>dot(c,n)>4*length*threshold))return [f]
 // corners[0] and corners[2] bound the 0-2 diagonal used for display,
 // area and sampled deviation. Keep it whenever the triangles are valid.
 const score=i=>dot(corners[i],corners[i+2])>0?Math.min(norm(corners[i]),norm(corners[i+2])):0
 const a=score(0),b=score(1)
 check(Math.max(a,b)>threshold,'Crossed or degenerate surface face '+line)
 const [i,j,k,l]=f
 return a>threshold?[[i,j,k],[i,k,l]]:[[i,j,l],[j,k,l]]
}
function asShell(mesh,options){
 validate(mesh,vertexLimit(options))
 const used=new Set(mesh.faces.flat()),nodes=[],map=[]
 mesh.vertices.forEach((v,i)=>{if(used.has(i)){map[i]=nodes.length;nodes.push(v.slice())}})
 const elements=[]
 mesh.faces.forEach((face,i)=>{
  for(const f of splitFace(face.map(j=>map[j]),nodes,i+1))
   elements.push({type:'Shell'+f.length,nodes:f})
 })
 if(vertexLimit(options)===defaultLimit)check(nodes.length<=12000&&elements.length<=10000,'Shell model exceeds 12,000 nodes or 10,000 elements. Use a larger target edge length.')
 const split=elements.length-mesh.faces.length
 return {name:'Surface shell',mode:'stress',nodes,elements,groups:{Surface:elements.map(e=>e.nodes.slice())},
  props:{E:210000,nu:.3,thickness:1},loads:[],supports:[],
  notes:'Coordinates assumed in mm. Verify placeholder elastic properties and 1 mm thickness. Check face orientation and add supports and loads before solving.'+
   (split?' Quads split into triangles for shell compatibility: '+split+'.':'')+(mesh.warnings?.length?' '+mesh.warnings.join(' '):'')}
}
const api={readOBJ,writeOBJ,asShell}
globalThis.surfaceIO=api
if(typeof module!=='undefined')module.exports=api
})()
