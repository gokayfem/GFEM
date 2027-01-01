// Exact dimensions at the port between SI inputs and mm/N/tonne mechanics.
;(()=>{
'use strict'
function checkSection(s){
 if(s.kind!=='circle'||Object.keys(s).some(k=>!['kind','diameter','inner'].includes(k))||
   !Number.isFinite(s.diameter)||s.diameter<=0||('inner' in s&&
   (!Number.isFinite(s.inner)||s.inner<0||s.inner>=s.diameter)))
  throw Error('SI conversion requires a circle section with positive diameter and optional smaller nonnegative inner diameter.')
}
function checkDimensions({e:{type},pr,t,mode},gravity){
 const truss=['Truss2','Truss3'].includes(type),beam=['Beam2','BeamT2','Frame2'].includes(type)
 const sheet=['Shell3','Shell4','Mem3','Mem4','Mem6','Mem8','Mem9'].includes(type)
 if(!t.dim&&!truss&&!beam&&!sheet)throw Error('SI converter excludes '+type+'.')
 const required=['E']
 if(!truss&&type!=='Frame2')required.push('nu')
 if(gravity)required.push('rho')
 if(sheet||t.dim===2&&mode!==3)required.push('thickness')
 if(truss)required.push('area')
 if(pr.section){
  if(!beam||'width' in pr||'height' in pr)throw Error('A circle section requires a beam or frame without width or height.')
 }else if(beam)required.push('width','height')
 for(const k of required)if(!Number.isFinite(pr[k]))throw Error('SI conversion requires explicit '+k+' for '+type+'.')
}
function convert(input,direction){
 if(!['fromSI','toSI'].includes(direction))throw Error('Choose fromSI or toSI.')
 const L=direction==='fromSI'?1000:.001,P=1/(L*L),D=P*P
 const m=structuredClone(input)
 const lib=typeof module==='undefined'?ElementLibrary:require('../mechanics/elements')
 const top=lib.topology(m)
 for(const k of ['steps','inertia','equations','transient','contact','obstacles','modal'])
  if(k in m)throw Error('SI converter excludes '+k+'.')
 for(const cell of top.cells)checkDimensions(cell,m.gravity)
 const properties=new Set([m.props,...Object.values(m.materials||{}),...m.elements.map(e=>e.props)].filter(Boolean))
 for(const p of properties){
  for(const k of Object.keys(p)){
   if(!['E','rho','thickness','nu','eigen','bbar','catalog','area','width','height','section','ref','shear','drill'].includes(k))
    throw Error('SI converter excludes property '+k+'.')
  }
  if('E' in p)p.E*=P
  if('rho' in p)p.rho*=D
  for(const k of ['thickness','width','height'])if(k in p)p[k]*=L
  if('area' in p)p.area*=L*L
  // Beam kernels derive A, Iy, Iz and J from geometry in the target units.
  if(p.section){
   checkSection(p.section)
   p.section={...p.section,diameter:p.section.diameter*L}
   if('inner' in p.section)p.section.inner*=L
   checkSection(p.section)
  }
  if(p.catalog)p.catalog.values=[p.E,p.nu,p.rho]
 }
 const scaled=(v,k)=>v.map(x=>x*k)
 m.nodes=m.nodes.map(v=>scaled(v,L))
 if(m.gravity)m.gravity=scaled(m.gravity,L)
 for(const s of new Set(m.supports))s.values=s.values.map((v,i)=>v==null||i>2?v:v*L)
 for(const a of new Set(m.loads)){
  if(a.kind==='traction')a.vector=scaled(a.vector,P)
  if(a.kind==='pressure')a.value*=P
  if(a.kind==='nodal')a.vector=a.vector.map((x,i)=>i<3?x:x*L)
  if(a.moment)a.moment=scaled(a.moment,L)
  if(a.point)a.point=scaled(a.point,L)
  if(a.linear)a.linear=a.linear.map((x,i)=>i?x/L:x)
 }
 lib.topology(m)
 return m
}
if(typeof module!=='undefined')module.exports=convert
else globalThis.GFEMUnits=convert
})()
