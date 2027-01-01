// STL carries no units. The print workspace interprets coordinates as millimetres.
;(()=>{
'use strict'
const maxBytes=32*1024*1024,maxFaces=200000,maxVertices=100000
function check(ok,message){if(!ok)throw Error('STL: '+message)}
function coordinate(n){
 check(Number.isFinite(n)&&Number.isFinite(Math.fround(n)),'expected finite float32-range coordinates.')
 return n
}

function read(bytes){
 check(bytes instanceof Uint8Array,'expected a Uint8Array.')
 check(bytes.length<=maxBytes,'file exceeds 32 MiB.')
 const vertices=[],faces=[],indices=new Map()
 function weld(point){
  const key=point.join(',')
  if(indices.has(key))return indices.get(key)
  check(vertices.length<maxVertices,'more than 100,000 unique vertices.')
  indices.set(key,vertices.length)
  return vertices.push(point)-1
 }
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const count=bytes.length>=84?view.getUint32(80,true):0
 let name=''
 // Binary headers can also start with "solid". Check the exact record size first.
 if(bytes.length===84+50*count){
  check(count<=maxFaces,'more than 200,000 triangles.')
  const header=new TextDecoder().decode(bytes.subarray(0,80)).split('\0')[0]
  if(/^[ -~]*$/.test(header))name=header.trim()
  function point(offset){
   return weld([0,4,8].map(i=>coordinate(view.getFloat32(offset+i,true))))
  }
  for(let i=0;i<count;i++){
   const start=96+50*i
   faces.push([point(start),point(start+12),point(start+24)])
  }
 }else{
  const source=new TextDecoder().decode(bytes)
  check(!/[^\t\r\n -~]/.test(source),'invalid text or incorrect binary triangle count.')
  const token=/\S+/y,space=/\s*/y
  let pos=0
  function skip(){
   space.lastIndex=pos
   space.exec(source)
   pos=space.lastIndex
  }
  function next(){
   skip()
   token.lastIndex=pos
   const match=token.exec(source)
   check(match&&match[0].length<=128,'missing or oversized token at '+pos+'.')
   pos=token.lastIndex
   return match[0].toLowerCase()
  }
  function expect(word){check(next()===word,'expected '+word+' near '+pos+'.')}
  function label(){
   const start=pos
   while(pos<source.length&&source[pos]!=='\n'&&source[pos]!=='\r')pos++
   check(pos-start<=1024,'solid name too long.')
   return source.slice(start,pos).trim()
  }
  function number(){
   const s=next()
   check(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/.test(s),'invalid number near '+pos+'.')
   return coordinate(Number(s))
  }
  function triple(){return [number(),number(),number()]}
  do{
   expect('solid')
   const title=label()
   if(!name)name=title
   for(;;){
    const word=next()
    if(word==='endsolid'){label();break}
    check(word==='facet','expected facet or endsolid near '+pos+'.')
    check(faces.length<maxFaces,'more than 200,000 triangles.')
    expect('normal')
    triple()
    expect('outer')
    expect('loop')
    const face=[]
    for(let j=0;j<3;j++){
     expect('vertex')
     face.push(weld(triple()))
    }
    expect('endloop')
    expect('endfacet')
    faces.push(face)
   }
   skip()
  }while(pos<source.length)
 }
 check(faces.length,'no triangles.')
 return {name:name||'STL',vertices,faces}
}

function write(mesh){
 const {vertices,faces,name}=mesh||{}
 check(Array.isArray(vertices)&&vertices.length>0&&vertices.length<=maxVertices,'expected 1 to 100,000 vertices.')
 check(Array.isArray(faces)&&faces.length>0&&faces.length<=maxFaces,'expected 1 to 200,000 triangles.')
 const bytes=new Uint8Array(84+50*faces.length),view=new DataView(bytes.buffer)
 const title=typeof name==='string'?name.slice(0,80).replace(/[^ -~]/g,'_'):'GFEM'
 bytes.set(new TextEncoder().encode(title))
 view.setUint32(80,faces.length,true)
 function point(i){
  check(Number.isInteger(i)&&i>=0&&i<vertices.length,'invalid vertex index.')
  const v=vertices[i]
  check(Array.isArray(v)&&v.length===3,'expected XYZ coordinates.')
  return [0,1,2].map(k=>Math.fround(coordinate(v[k])))
 }
 let offset=84
 function put(v){
  for(const n of v){
   view.setFloat32(offset,n,true)
   offset+=4
  }
 }
 for(const f of faces){
  check(Array.isArray(f)&&f.length===3,'expected triangle faces.')
  const a=point(f[0]),b=point(f[1]),c=point(f[2])
  const [x,y,z]=b.map((n,i)=>n-a[i]),[u,v,w]=c.map((n,i)=>n-a[i])
  const normal=[y*w-z*v,z*u-x*w,x*v-y*u]
  const length=Math.hypot(...normal)
  put(length?normal.map(n=>n/length):[0,0,0])
  put(a)
  put(b)
  put(c)
  offset+=2 // zero attribute byte count
 }
 return bytes
}
globalThis.PrintSTL={read,write}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintSTL
})()
