'use strict'
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict')
const read=n=>fs.readFileSync(path.join(__dirname,'../..',n))
const C=require('../../src/materials/catalog-core'),cs=C.load(read),gfem=require('../../src/solver/bridge')(read('native/gfem.wasm'))
function close(m,n,t=1e-8){a(Math.abs(m-n)<=Math.max(Math.abs(n),1e-15)*t,m+' vs '+n)}
let solids=0,liquids=0,thermal=0,others=0
const D=Float64Array
for(const c of cs){
 const url=new URL(c.source)
 a(url.protocol==='https:'&&url.hostname)
 const {E,nu,ortho,rho,k,cp,visc,mu,uts}=c.props,type=C.kind(c)
 if(uts&&c.props.yield)a(c.props.yield<=uts)
 if(c.origin==='FreeCAD'){
  a(c.author&&c.license)
  a(read('materials/freecad-source/'+decodeURIComponent(url.pathname.split('/Resources/Materials/')[1])).length)
 }
 if(type==='Liquid'){
  liquids++
  close(visc*rho*1e12,mu)
  a(c.phase==='liquid'&&c.note.includes('101325'))
 }else if(['Thermoelastic','Elastic','Orthotropic'].includes(type)){
  solids++
  if(type==='Thermoelastic'){thermal++;a(k>0&&cp>0)}
  const G=E/(2*(1+nu))
  const props=ortho||[E,E,E,nu,nu,nu,G,G,G]
  for(const t of [0,0.7]){
   const co=Math.cos(t),si=Math.sin(t),out=new D(42)
   gfem.call('gfem_ortho',new D([...props,co,-si,0,si,co,0,0,0,1]),D.of(.001,0,0,0,0,0),out)
   a(out.every(Number.isFinite)&&out[0]>0,c.name)
   if(!ortho)close(out[0],.001*E*(1-nu)/(1+nu)/(1-2*nu))
  }
 }else others++
}
const find=(name,origin)=>cs.find(c=>c.name===name&&c.origin===origin)
const al=find('Aluminum 6061-T6','FreeCAD')
close(al.props.E,68900)
close(al.props.rho*1e12,2700)
close(al.props.alpha,23.6)
a.equal(C.kind(find('Wood','FreeCAD')),'Reference')
const water=find('Water · 20 °C','CoolProp')
close(water.props.rho*1e12,998.2,1e-4)
close(water.props.visc,1.003e-6,.002)
const crystal=cs.find(c=>c.name.endsWith('mp-134'))
close(crystal.props.rho*1e12,2721.22,1e-5)
a(C.searchable(al).includes(C.compact('Aluminium 6061 T6')))
a.throws(()=>C.check({...al,props:{...al.props,nu:.5}}))
a.throws(()=>C.check({...al,props:{ortho:[1,1,1,1,1,1,1,1,1]}}))
a.equal(solids+liquids+others,cs.length)
console.log('Passed',cs.length,'records,',solids,'solid cards through Blood at two rotations, including',thermal,'thermal sets,',liquids,'liquid states and',others,'read-only records.')
