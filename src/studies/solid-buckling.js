// Small-displacement initial-stress buckling with dead reference loads.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const zeros=n=>new Float64Array(n)
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
function check(ok,message){if(!ok)throw Error('Solid buckling: '+message)}

function example(){
 const nodes=[],elements=[],nx=16
 for(let i=0;i<=nx;i++){
  for(const z of [-5,5])for(const y of [-8,8])nodes.push([120*i/nx,y,z])
  if(i<nx)elements.push({type:'Hex8',nodes:[0,4,5,1,2,6,7,3].map(j=>j+4*i)})
 }
 return {model:{name:'Clamped column · solid buckling',nodes,elements,props:{E:210000,nu:.3},
  groups:{Tip:[[0,1,3,2].map(j=>4*nx+j)]},
  supports:[{nodes:[0,1,2,3],values:[0,0,0]}],loads:[{kind:'force',group:'Tip',vector:[-1000,0,0]}]},
  options:{modes:3}}
}

// Share the eight Quad8 nodes at each interface. Use the library's
// reference node ordering so the loaded face includes all midsides.
function quadratic(){
 const t=(node?require('../mesh/shapes'):globalThis.Shapes).Hex20
 const nodes=[],elements=[],ids=new Map(),nx=6
 for(let i=0;i<nx;i++){
  const connectivity=t.nodes.map(([r,s,z])=>{
   const point=[60*(2*i+r+1)/nx,8*s,5*z],key=point.join(',')
   if(!ids.has(key))ids.set(key,nodes.push(point)-1)
   return ids.get(key)
  })
  elements.push({type:'Hex20',nodes:connectivity})
 }
 const face=x=>nodes.flatMap(([a],i)=>a===x?[i]:[])
 return {model:{name:'Clamped column · quadratic solid buckling',nodes,elements,props:{E:210000,nu:.3},
  groups:{Tip:[face(120)]},supports:[{nodes:face(0),values:[0,0,0]}],
  loads:[{kind:'force',group:'Tip',vector:[-1000,0,0]}]},options:{modes:3}}
}

// Return the scalar block of -KG. The three displacement components
// have identical blocks and no cross-component terms.
function geometric({local,h,t,ns},X,u){
 const x=ns.map(i=>X[i]),size=ns.length,g=zeros(size*size)
 const {samples}=local.recover(new Float64Array(h.map(i=>u[i])))
 t.quad.forEach(([r,s,z,w],p)=>{
  const N=t.eval(r,s,z)
  const tangent=d=>[0,1,2].map(j=>N.reduce((v,a,i)=>v+a[d]*(x[i][j]-x[0][j]),0))
  const a=tangent(1),b=tangent(2),c=tangent(3)
  const A=cross(b,c),B=cross(c,a),C=cross(a,b),det=dot(a,A)
  check(det>0&&Number.isFinite(det),'Invalid Jacobian.')
  const grad=N.map(([,l,m,n])=>A.map((v,j)=>(l*v+m*B[j]+n*C[j])/det))
  const [xx,yy,zz,xy,yz,xz]=samples[p]
  for(let i=0;i<size;i++){
   const [l,m,n]=grad[i]
   const v=[xx*l+xy*m+xz*n,xy*l+yy*m+yz*n,xz*l+yz*m+zz*n]
   for(let j=0;j<=i;j++)g[size*j+i]=g[size*i+j]-=w*det*dot(v,grad[j])
  }
 })
 return g
}

// (G + shift K) q = (1/multiplier + shift) K q. Find a positive
// definite left side for the Blood symmetric generalized eigensolver.
function spectrum(K,G,n,rt){
 const values=zeros(n),V=zeros(n*n)
 let shift=0
 for(let i=0;i<n;i++)shift=Math.max(shift,Math.abs(G[i*n+i]/K[i*n+i]))
 if(!shift)for(let i=0;i<G.length;i++)shift=Math.max(shift,Math.abs(G[i])/K[0])
 check(shift>0&&Number.isFinite(shift),'No geometric stiffness from the reference load.')
 for(let attempt=0;attempt<24;attempt++,shift*=4){
  try{
   rt.call('gfem_modes',G.map((v,i)=>v+shift*K[i]),K.slice(),V,values)
  }catch(e){
   if(e.message.includes('(-4)'))continue
   throw e
  }
  const cutoff=Math.max(shift,...values)*1e-10
  return Array.from(values,(v,i)=>({mu:v-shift,q:V.subarray(i*n,(i+1)*n)}))
   .filter(e=>e.mu>cutoff).sort((a,b)=>b.mu-a.mu)
 }
 throw Error('Solid buckling: unable to shift the stress stiffness. Check restraints and scaling.')
}
function run(m,o={},rt){
 const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
 check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>k==='modes'),'Only the modes option is supported.')
 const count=o.modes??1
 check(Number.isInteger(count)&&count>=1&&count<=12,'Request 1–12 modes.')
 check(Array.isArray(m?.nodes)&&m.nodes.length<=1000&&Array.isArray(m.elements)&&m.elements.length<=512&&
  m.elements.every(e=>['Hex8','Hex20'].includes(e?.type)),'Use up to 1000 nodes and 512 Hex8 or Hex20 elements.')
 check(!('mode' in m)||m.mode==='solid','Use solid mode.')
 for(const k of ['steps','modal','transient','gravity','inertia','equations','contact','obstacles'])
  check(!(k in m),'Unsupported field '+k)
 check(Array.isArray(m.supports)&&m.supports.every(s=>!s?.basis&&Array.isArray(s?.values)&&s.values.every(v=>v===0||v===null)),'Use homogeneous Cartesian supports.')
 check(Array.isArray(m.loads)&&m.loads.length&&m.loads.every(l=>['nodal','force','traction','pressure'].includes(l?.kind)),'Supply nodal or distributed dead loads.')
 const ctx=lib.prepare(m,rt)
 const {cells,X,rows,count:n,f,d,expand}=ctx
 check(n>=count&&n<=256,'Use at most 256 free coordinates and at least one per mode.')
 check(cells.every(({pr})=>!pr.eigen&&!pr.bbar&&!pr.orthotropic&&!pr.hyperelastic&&!pr.plastic),'Use fully integrated isotropic linear elasticity without eigenstrain.')
 const u=ctx.build(cells.map(c=>c.local.k)).solve(f,d)
 const K=zeros(n*n),G=zeros(n*n)
 for(const cell of cells){
  const g=geometric(cell,X,u),{h,local}=cell
  for(let i=0;i<h.length;i++)for(let j=0;j<h.length;j++){
   for(const [a] of rows[h[i]])for(const [b] of rows[h[j]]){
    K[a*n+b]+=local.k[h.length*i+j]
    if(i%3===j%3)G[a*n+b]+=g[cell.ns.length*Math.floor(i/3)+Math.floor(j/3)]
   }
  }
 }
 const pairs=spectrum(K,G,n,ctx.rt)
 check(pairs.length>=count,'Insufficient positive load multipliers. Check compression or reduce modes.')
 const modes=pairs.slice(0,count).map(({mu,q})=>{
  const multiplier=1/mu,a=zeros(n),b=zeros(n)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   a[i]+=K[i*n+j]*q[j]
   b[i]+=multiplier*G[i*n+j]*q[j]
  }
  const residual=Math.hypot(...a.map((x,i)=>x-b[i]))/(Math.hypot(...a)+Math.hypot(...b))
  check(residual<1e-7&&Number.isFinite(multiplier),'Excessive eigenpair residual. Check scaling and supports.')
  const U=expand(rows.map(row=>row.length?q[row[0][0]]:0))
  const scale=Math.max(...U.map(v=>Math.hypot(...v)))
  check(scale>0&&Number.isFinite(scale),'Degenerate mode.')
  return {multiplier,residual,U:U.map(v=>v.map(x=>x/scale))}
 })
 return {summary:{'First load multiplier':modes[0].multiplier,'Modes':count,'Free coordinates':n,
  'Max relative residual':Math.max(...modes.map(e=>e.residual))},
  curves:{'Load multiplier':modes.map((e,i)=>[i+1,e.multiplier])},abscissa:'Mode',modes,U:modes[0].U}
}
const api={example,quadratic,run}
if(node)module.exports=api
else globalThis.GFEMSolidBuckling=api
})()
