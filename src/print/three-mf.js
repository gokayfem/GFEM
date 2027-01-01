// Geometry-only, single model part. All coordinates at the API boundary are mm.
;(()=>{
'use strict'
const zip=typeof module!=='undefined'&&module.exports?require('./zip'):globalThis.PrintZip
const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02'
const rels='http://schemas.openxmlformats.org/package/2006/relationships'
const modelRel='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel'
const unitScale=new Map(Object.entries({micron:.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000}))
const maxVertices=100000,maxFaces=200000,maxXML=32*1024*1024
function check(ok,message){if(!ok)throw Error('3MF: '+message)}
function validate(vertices,faces){
 check(Array.isArray(vertices)&&vertices.length&&vertices.length<=maxVertices,'invalid vertex count')
 check(Array.isArray(faces)&&faces.length&&faces.length<=maxFaces,'invalid triangle count')
 for(const v of vertices)check(Array.isArray(v)&&v.length===3&&[...v].every(Number.isFinite),'invalid coordinates')
 for(const f of faces)check(Array.isArray(f)&&f.length===3&&new Set(f).size===3&&[...f].every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length),'invalid triangle indices')
}
function write({name='Model',vertices,faces}){
 validate(vertices,faces)
 const escaped=String(name).slice(0,512).replace(/[\x00-\x1f\ufffe\uffff]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
 const encode=s=>new TextEncoder().encode('<?xml version="1.0" encoding="UTF-8"?>\n'+s)
 const model=encode(`<model unit="millimeter" xml:lang="en-US" xmlns="${core}">
<resources><object id="1" type="model" name="${escaped}"><mesh>
<vertices>${vertices.map(([x,y,z])=>`<vertex x="${x}" y="${y}" z="${z}"/>`).join('')}</vertices>
<triangles>${faces.map(([a,b,c])=>`<triangle v1="${a}" v2="${b}" v3="${c}"/>`).join('')}</triangles>
</mesh></object></resources><build><item objectid="1"/></build></model>`)
 check(model.length<=maxXML,'model too large')
 return zip.pack({
  '[Content_Types].xml':encode(`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
  '_rels/.rels':encode(`<Relationships xmlns="${rels}"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="${modelRel}"/></Relationships>`),
  '3D/3dmodel.model':model
 })
}
function parse(bytes,namespace,tag,maxBytes,maxTags){
 check(bytes&&bytes.length<=maxBytes,'missing or oversized '+tag)
 const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes)
 check(!/<!DOCTYPE|<!ENTITY/i.test(xml),'DTD and entity declarations are unsupported')
 let count=0
 for(let i=xml.indexOf('<');i!==-1;i=xml.indexOf('<',i+1))check(++count<=maxTags,'too many XML tags')
 check(typeof DOMParser!=='undefined','import requires browser DOMParser')
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 const root=doc.documentElement
 check(root?.namespaceURI===namespace&&root.localName===tag&&!doc.getElementsByTagNameNS('*','parsererror').length,'invalid '+tag+' XML')
 return root
}
function children(node,tag){
 const result=[]
 for(let el=node.firstElementChild;el;el=el.nextElementSibling)
  if(el.namespaceURI===core&&el.localName===tag)result.push(el)
 return result
}
function one(node,tag){
 const found=children(node,tag)
 check(found.length===1,'expected one '+tag)
 return found[0]
}
function number(s){
 check(s!=null&&s.length<=64&&/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s.trim())&&Number.isFinite(+s),'invalid number')
 return +s
}
function id(node,key){
 const s=node.getAttribute(key)
 check(s!=null&&/^\d+$/.test(s.trim())&&Number.isSafeInteger(+s)&&+s>0,'invalid '+key)
 return +s
}
// 3MF stores a row-vector affine matrix with translation in its last row.
function reference(node){
 for(const attr of node.attributes)check(attr.localName!=='path','external object references are unsupported')
 const raw=node.getAttribute('transform')
 if(raw===null)return {id:id(node,'objectid')}
 check(raw.length<=1024,'invalid transform')
 const m=raw.trim().split(/\s+/).map(number)
 check(m.length===12,'expected 12 transform values')
 const [a,b,c,d,e,f,g,h,i]=m
 const det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g)
 check(Number.isFinite(det)&&det!==0,'singular transform')
 return {id:id(node,'objectid'),m,mirror:det<0}
}
function object(node){
 const type=node.getAttribute('type')??'model'
 check(type==='model'||type==='solidsupport','unsupported object type '+type)
 const name=node.getAttribute('name')
 const meshes=children(node,'mesh'),groups=children(node,'components')
 check(meshes.length+groups.length===1,'expected a mesh or components')
 if(groups.length){
  const refs=children(groups[0],'component').map(reference)
  check(refs.length,'empty component list')
  return {name,refs}
 }
 const vertices=children(one(meshes[0],'vertices'),'vertex').map(v=>['x','y','z'].map(k=>number(v.getAttribute(k))))
 const faces=children(one(meshes[0],'triangles'),'triangle').map(f=>['v1','v2','v3'].map(k=>number(f.getAttribute(k))))
 validate(vertices,faces)
 return {name,vertices,faces}
}
async function read(bytes){
 const files=await zip.unpack(bytes)
 const rel=parse(files['_rels/.rels'],rels,'Relationships',256*1024,4096)
 const links=Array.from(rel.getElementsByTagNameNS(rels,'Relationship')).filter(r=>r.getAttribute('Type')===modelRel)
 check(links.length===1&&(links[0].getAttribute('TargetMode')??'Internal')==='Internal','expected one internal model relationship')
 const path=(links[0].getAttribute('Target')||'').replace(/^\//,'')
 check(path&&!path.split('/').some(p=>!p||p==='.'||p==='..')&&Object.hasOwn(files,path),'missing model part')
 const root=parse(files[path],core,'model',maxXML,650000)
 check(!root.getAttribute('requiredextensions')?.trim(),'required extensions are unsupported')
 const scale=unitScale.get(root.getAttribute('unit')??'millimeter')
 check(scale,'unsupported unit')
 const objects=new Map()
 for(const node of children(one(root,'resources'),'object')){
  const key=id(node,'id')
  check(!objects.has(key),'duplicate object id')
  objects.set(key,object(node))
 }
 const vertices=[],faces=[],stack=[],active=new Set()
 let visits=0
 function add(ref,flip=false){
  const o=objects.get(ref.id)
  check(o,'missing referenced object')
  check(!active.has(ref.id),'cyclic component reference')
  check(active.size<32&&++visits<=100000,'component expansion limit exceeded')
  if(ref.m)stack.push(ref.m)
  if(ref.mirror)flip=!flip
  if(o.refs){
   active.add(ref.id)
   for(const child of o.refs)add(child,flip)
   active.delete(ref.id)
  }else{
   const base=vertices.length
   check(base+o.vertices.length<=maxVertices&&faces.length+o.faces.length<=maxFaces,'expanded mesh too large')
   for(let [x,y,z] of o.vertices){
    for(let j=stack.length-1;j>=0;j--){
     const m=stack[j]
     ;[x,y,z]=[x*m[0]+y*m[3]+z*m[6]+m[9],x*m[1]+y*m[4]+z*m[7]+m[10],x*m[2]+y*m[5]+z*m[8]+m[11]]
    }
    vertices.push([x*scale,y*scale,z*scale])
   }
   for(const [a,b,c] of o.faces)faces.push(flip?[base+a,base+c,base+b]:[base+a,base+b,base+c])
  }
  if(ref.m)stack.pop()
 }
 const items=children(one(root,'build'),'item')
 let name
 for(const item of items){
  const ref=reference(item)
  add(ref)
  if(items.length===1)name=objects.get(ref.id).name
 }
 validate(vertices,faces)
 return {name:name||'3MF model',vertices,faces}
}
const api={read,write}
globalThis.Print3MF=api
if(typeof module!=='undefined'&&module.exports)module.exports=api
})()
