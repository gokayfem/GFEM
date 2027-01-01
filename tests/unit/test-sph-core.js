'use strict'
const assert=require('node:assert/strict')
const {call}=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const F=Float64Array,U=Uint32Array,axes=[0,1,2]
function compare(label,actual,expected){
 assert.equal(actual.length,expected.length)
 expected.forEach((y,k)=>assert(Math.abs(actual[k]-y)<=2e-10*Math.max(1,Math.abs(y)),
   `${label}[${k}] got ${actual[k]}, expected ${y}`))
}
function balanced(a){
 for(const k of axes){
  const terms=a.filter((_,i)=>i%3===k)
  const total=terms.reduce((s,x)=>s+x,0),scale=terms.reduce((s,x)=>s+Math.abs(x),0)
  assert(Math.abs(total)<=1e-12*Math.max(1,scale),'net internal force on axis '+k)
 }
}
function check(points,h,velocities){
 const n=points.length,x=F.from(points.flat()),v=F.from(velocities.flat())
 const rest=997,mass=rest*h**3/4,c=7,nu=0.035,params=F.of(h,mass,rest,c)
 // All unordered pairs, independent of the spatial hash and traversal order.
 const rows=points.map(()=>[]),pairs=[]
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
  const d=axes.map(k=>points[i][k]-points[j][k]),r=Math.hypot(...d)
  if(r>=h)continue
  rows[i].push(j);rows[j].push(i);pairs.push({i,j,d,r})
 }
 const csr=new U(n+1),ids=new U(2*pairs.length),scratch=new U(6*n)
 const neighbors=(s,out)=>call('gfem_sph_neighbors',x,params,s,csr,out)
 if(ids.length)assert.throws(()=>neighbors(scratch,new U(ids.length-1)),/failed \(-10\)/)
 assert.throws(()=>neighbors(scratch.subarray(1),ids),/failed \(0\)/)
 neighbors(scratch,ids)
 assert.equal(csr[0],0)
 rows.forEach((row,i)=>assert.deepEqual([...ids.slice(csr[i],csr[i+1]).sort()],row))
 assert.equal(csr[n],ids.length)

 // Cubic spline written as truncated powers with length scale h/2.
 const norm=1/(Math.PI*(h/2)**3),rhoRef=new F(n).fill(mass*norm)
 for(const {i,j,r} of pairs){
  const q=2*r/h
  const w=norm*((2-q)**3/4-Math.max(0,1-q)**3)
  rhoRef[i]+=mass*w;rhoRef[j]+=mass*w
 }
 const pRef=rhoRef.map(y=>rest*c**2/7*Math.max(0,(y/rest)**7-1))
 const pressureRef=new F(x.length),viscRef=new F(x.length)
 for(const {i,j,d,r} of pairs){
  if(r<=1e-6)continue
  const q=2*r/h
  const derivative=norm*6/h*(Math.max(0,1-q)**2-(2-q)**2/4)
  const pressure=-mass*(pRef[i]/rhoRef[i]**2+pRef[j]/rhoRef[j]**2)
  const dot=d.reduce((sum,z,k)=>sum+z*(v[3*i+k]-v[3*j+k]),0)
  const visc=5*nu*mass*(1/rhoRef[i]+1/rhoRef[j])*dot/(r*r+(h/10)**2)
  for(const k of axes){
   const grad=derivative*d[k]/r
   pressureRef[3*i+k]+=pressure*grad;pressureRef[3*j+k]-=pressure*grad
   viscRef[3*i+k]+=visc*grad;viscRef[3*j+k]-=visc*grad
  }
 }
 const rho=new F(n),p=new F(n),acc=new F(x.length)
 call('gfem_sph_density',x,csr,ids,params,rho)
 compare('density',rho,rhoRef)
 call('gfem_sph_pressure',x,csr,ids,params,rho,p,acc)
 compare('pressure',p,pRef);compare('pressure acceleration',acc,pressureRef);balanced(acc)
 const visc=new F(x.length)
 const apply=(out,rate)=>call('gfem_sph_viscosity',x,v,csr,ids,F.of(...params,n,rate),rho,out)
 apply(visc,nu)
 compare('viscosity',visc,viscRef);balanced(visc)
 const power=mass*v.reduce((sum,z,k)=>sum+z*visc[k],0)
 assert(power<=0)
 const before=acc.slice()
 apply(acc,0);assert.deepEqual(acc,before)
 apply(acc,nu);compare('combined acceleration',acc,pressureRef.map((a,k)=>a+viscRef[k]))
 return {rho,p,acc:before,visc,power}
}

// The fused step constructs its own rows. Public kernels must still
// validate caller-provided CSR before entering the shared inner loops.
{
 const x=F.of(0,0,0,.5,0,0),v=new F(6),params=F.of(1,1,1,1)
 const rho=F.of(2,2),p=new F(2),acc=new F(6)
 const rows=U.of(0,1,2),ids=U.of(1,0)
 for(const run of [
  (r,j)=>call('gfem_sph_density',x,r,j,params,rho),
  (r,j)=>call('gfem_sph_pressure',x,r,j,params,rho,p,acc),
  (r,j)=>call('gfem_sph_project',x,r,j,F.of(...params,2),rho,p,acc),
  (r,j)=>call('gfem_sph_viscosity',x,v,r,j,F.of(...params,2,.01),rho,acc)
 ]){
  assert.throws(()=>run(U.of(0,3,2),ids),/failed \(0\)/)
  assert.throws(()=>run(rows,U.of(0,0)),/failed \(0\)/)
  assert.throws(()=>run(rows,U.of(2,0)),/failed \(0\)/)
  assert.throws(()=>run(rows,ids.subarray(1)),/failed \(0\)/)
  assert.equal(run(rows,ids),1)
 }
}

// Compact cell spans use counting sort. A remote particle forces the
// hash fallback without changing any nearby neighbor or its row order.
function neighborRows(points){
 const n=points.length,csr=new U(n+1),ids=new U(n*n)
 call('gfem_sph_neighbors',F.from(points.flat()),F.of(1),new U(6*n),csr,ids)
 return Array.from({length:n},(_,i)=>ids.slice(csr[i],csr[i+1]))
}
const compact=Array.from({length:96},(_,i)=>axes.map(k=>((i>>(2*k))%3)-.75+(i%7)/24))
assert.deepEqual(neighborRows(compact),neighborRows([...compact,[1e6,1e6,1e6]]).slice(0,-1))
const stationary=[0,0,0]
assert.equal(check([stationary],1,[stationary]).p[0],0)
const pair=check([stationary,[0.25,0,0]],1,[[1,0,0],[-1,0,0]])
assert(pair.p[0]>0 && pair.p[0]===pair.p[1])
assert(pair.acc[0]<0 && pair.acc[0]===-pair.acc[3])
assert(pair.visc[0]<0 && pair.visc[0]===-pair.visc[3])
assert(pair.power<0)
const edge=[-1,-0.5,0,0,1e-6,0.5,1,1.000001,4].map(t=>[t,0,0])
const slide=check(edge,1,edge.map((_,i)=>[0,i,0]))
assert(slide.visc.every(z=>z===0))
let seed=219
function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32-0.5}
const cloud=Array.from({length:160},()=>axes.map(()=>random()))
assert(check(cloud,0.225,cloud.map(()=>axes.map(random))).power<0)
console.log('SPH neighbors, capacity, density, pressure, viscosity and conservation checks passed')
