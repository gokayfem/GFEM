'use strict'
const assert=require('node:assert/strict')
const Shapes=require('../../src/mesh/shapes')
const {solve}=require('../../src/mechanics/elements')
const add=(a,b)=>a.map((x,j)=>x+b[j])
const sub=(a,b)=>a.map((x,j)=>x-b[j])
const mul=(a,k)=>a.map(x=>x*k)
const sum=v=>v.reduce(add,[0,0,0])
const dot=(a,b)=>a.reduce((v,x,j)=>v+x*b[j],0)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const near=(a,b,tol=2e-9)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
const vector=(a,b,tol)=>b.forEach((x,j)=>near(a[j],x,tol))

// Construct a constant stress patch using compliance. The normal Z stress
// enforces zero total Z strain in plane strain, including thermal expansion.
// In axisymmetry X is radial, Y axial, Z circumferential.
const props={E:63000,nu:.27,thickness:2.7,eigen:.00012}
function exact(mode){
 const {E,nu,eigen}=props
 const a=32,b=-11
 const c={solid:45,stress:0,strain:nu*(a+b)-E*eigen,axisym:a}[mode]
 const d=mode==='axisym'?0:5,e=mode==='solid'?-6:0,f=mode==='solid'?9:0
 const stress=[a,b,c,d,e,f]
 const eps=stress.map((x,i)=>i<3?(x-nu*(a+b+c-x))/E:2*(1+nu)*x/E)
 // Norm of the deviatoric tensor, treating off-diagonal entries twice.
 const mean=(a+b+c)/3
 const vm=Math.sqrt(1.5*((a-mean)**2+(b-mean)**2+(c-mean)**2+2*(d*d+e*e+f*f)))
 return {
  samples:[...stress,vm],
  density:dot(stress,eps)/2,
  traction:n=>[[a,d,f],[d,b,e],[f,e,c]].map(row=>dot(row,n)),
  // Assign each engineering shear to a single off-diagonal gradient.
  displacement:([x,y,z])=>[(eps[0]+eigen)*x+eps[3]*y+eps[5]*z,
    (eps[1]+eigen)*y+eps[4]*z,mode==='solid'?(eps[2]+eigen)*z:0]
 }
}

// Analytical face geometry for the affine images of triangles,
// parallelograms and lines. No surface quadrature is used in the reference.
function facet(X,nodes,mode){
 const p=nodes.map(i=>X[i]),edge=sub(p[1],p[0])
 let center=mul(sum(p),1/p.length),av
 if(p.length===2){
  const scale=mode==='axisym'?2*Math.PI*center[0]:props.thickness
  av=mul([edge[1],-edge[0],0],scale)
  // With linearly varying radius along the generating edge, the
  // force-weighted position in the meridian differs from the midpoint.
  if(mode==='axisym')center=add(center,mul(edge,edge[0]/(12*center[0])))
 }else{
  av=mul(cross(edge,sub(p.at(-1),p[0])),p.length===3?.5:1)
 }
 return {center,av,outward:mul(av,1/Math.hypot(...av))}
}

function patch(type,S,mode){
 const kind=type.replace(/[0-9]+$/,'')
 const cellVolume={Tri:.5,Quad:4,Tet:1/6,Hex:8,Wedge:1,Pyramid:4/3}[kind]
 // Skewed reference axes, det J = 3 in both 2D and 3D.
 const nodes=S.nodes.map(([r,s,t])=>[3+1.5*r+.2*s,1+2*s+.3*t,t])
 const idx=nodes.map((_,i)=>i)
 const radius=kind==='Tri'?3+1.7/3:3
 const scale=mode==='solid'?1:mode==='axisym'?2*Math.PI*radius:props.thickness
 const volume=3*scale*cellVolume
 const traces=S.dim===2?S.edges:S.faceNodes
 const corners=S.dim===2?S.edges.map(e=>e.slice(0,2)):S.faces
 const sides=corners.map(q=>facet(nodes,q,mode))
 const ref=exact(mode)
 const m={
  nodes,mode,props,elements:[{type,nodes:idx}],
  groups:Object.fromEntries(traces.map((q,j)=>['B'+j,[q]])),
  supports:traces[0].map(i=>({nodes:[i],values:ref.displacement(nodes[i])})),
  loads:sides.slice(1).map(({outward},j)=>({
   group:'B'+(j+1),kind:'traction',vector:ref.traction(outward)
  }))
 }
 // Only the first side has imposed displacement. The solver must recover
 // the affine field from Neumann data everywhere else.
 const r=solve(m)
 r.U.forEach((u,i)=>vector(u,ref.displacement(nodes[i]),1e-11))
 assert.equal(r.results[0].samples.length,S.quad.length)
 for(const gp of r.results[0].samples)vector(gp,ref.samples)
 near(r.energy,volume*ref.density,1e-11)

 // Independently predict net applied force and first moment of a
 // different inward pressure on each side. For axisymmetry these are
 // generalized meridional quantities, not the global 3D wrench.
 const loads=traces.map((_,j)=>({group:'B'+j,kind:'pressure',value:2+j*j}))
 const applied=sides.map(({av},i)=>mul(av,-loads[i].value))
 const moments=sides.map(({center},i)=>cross(center,applied[i]))
 const q=solve({...m,loads,props:{...props,eigen:0},supports:[{nodes:idx,values:[0,0,0]}]})
 vector(sum(q.f),sum(applied))
 vector(sum(q.f.map((f,i)=>cross(nodes[i],f))),sum(moments))
 vector(sum(q.R),mul(sum(applied),-1))
 assert.throws(()=>solve({...m,loads:[],nodes:nodes.map(([x,y,z])=>[x,-y,z])}),
   /Jacobian|orientation|inverted/i)
}

let cases=0
for(const [type,S] of Object.entries(Shapes)){
 for(const mode of S.dim===2?['stress','strain','axisym']:['solid']){
  try{patch(type,S,mode)}
  catch(error){console.error('Failed',type,mode);throw error}
  cases++
 }
}
assert.equal(cases,26)
console.log('16 continuum elements, 26 stress and energy patches, pressure resultants and inverted-cell checks passed')

// True curved faces from an exactly representable quadratic shear.
// Uniform pressure produces constant isotropic compression in the
// active directions. Only one side has prescribed displacements.
for(const [type,S] of Object.entries(Shapes)){
 if(S.order!==2)continue
 const nodes=S.nodes.map(([r,s,t])=>[r+.11*s*s,s,t])
 const traces=S.dim===2?S.edges:S.faceNodes
 const pressure=23
 const strain=-(1-(S.dim-1)*props.nu)*pressure/props.E
 const r=solve({
  props:{...props,eigen:0},nodes,
  elements:[{type,nodes:nodes.map((_,i)=>i)}],groups:{Skin:traces},
  supports:traces[0].map(i=>({nodes:[i],values:mul(nodes[i],strain)})),
  loads:[{group:'Skin',kind:'pressure',value:pressure}]
 })
 r.U.forEach((u,i)=>vector(u,mul(nodes[i],strain),1e-11))
 for(const gp of r.results[0].samples)
  vector(gp,[-pressure,-pressure,S.dim===3?-pressure:0,0,0,0,S.dim===3?0:pressure])
 vector(sum(r.f),[0,0,0])
 vector(sum(r.f.map((f,i)=>cross(nodes[i],f))),[0,0,0])
}
console.log('All quadratic continuum elements passed curved pressure patches')
