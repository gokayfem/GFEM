// Small independently assembled static tests of structural element matrices.
'use strict'
const S=require('../../src/solver/structural')
const assert=require('node:assert/strict')
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const close=(a,b,tol=1e-7)=>assert(Math.abs(a-b)<=tol*Math.max(1,Math.abs(b)),a+' != '+b)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const zero=[0,0,0],props={E:70000,nu:.3,width:6,height:10,area:60,thickness:2}
const positions=[[3,2,5],[8,1,6],[10,4,3],[2,7,0]]
const rt=require('../../src/models/model').getGFEM()
for(const [key,f] of Object.entries(S)){
 const X=key==='Frame2'?[[3,2,5],[8,1,5]]:positions.slice(0,f.nodes)
 if(key==='Truss3')X[2]=X[0].map((v,j)=>(v+X[1][j])/2)
 if(key.startsWith('Mem')&&f.nodes>4){
  for(const [i,j,mid] of f.edges)X[mid]=X[i].map((a,k)=>(a+X[j][k])/2)
  if(f.nodes===9)X[8]=list(3,j=>positions.reduce((s,p)=>s+p[j],0)/4)
 }
 const {k,b,sample}=f.make(X,props,rt),n=b.length
 assert.equal(n,f.nodes*f.dofs.length)
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)close(k[n*i+j],k[n*j+i],0)
 if(key==='Ground1')continue
 // All rigid modes in global axes, including a tilted shell in y+z=7.
 for(const mode of (key==='Frame2'?[0,1,5]:[0,1,2,3,4,5])){
  const rot=list(3,i=>+(i+3===mode))
  const u=X.flatMap(x=>{
   const v=[...cross(rot,x).map((value,i)=>value+(i===mode)),...rot]
   return f.dofs.map(d=>v[d])
  })
  for(let i=0;i<n;i++)close(u.reduce((s,v,j)=>s+k[n*i+j]*v,0),0)
  for(const t of sample(u))for(const x of t)close(x,0)
 }
 // A stress-free homogeneous extension must also match the assembled load.
 if(key!=='Spring2'&&key!=='Bushing2'){
  const eigen=.003,e=f.make(X,{...props,eigen},rt)
  const u=X.flatMap(x=>f.dofs.map(d=>d<3?x[d]*eigen:0))
  for(let i=0;i<n;i++)close(u.reduce((s,v,j)=>s+e.k[n*i+j]*v,0),e.b[i])
  for(const t of e.sample(u))close(t[6],0)
  close(e.energy(u),0)
  assert(e.energy(u.map(()=>0))>0)
 }
}

// Closed-form straight quadratic stiffness for end, end, midpoint.
{
 const L=120,X=[[0,0,0],[L,0,0],[L/2,0,0]]
 const cell=S.Truss3.make(X,props),factor=props.E*props.area/(3*L)
 const exact=[[7,1,-8],[1,7,-8],[-8,-8,16]]
 for(let i=0;i<9;i++)for(let j=0;j<9;j++)
  close(cell.k[9*i+j],i%3||j%3?0:factor*exact[i/3][j/3])
 const u=[0,0,0,0,0,0,.03,0,0]
 close(cell.energy(u),8*factor*.03**2)
 close(cell.resultants(u)[0].force,4200)
 close(cell.resultants(u)[1].force,-4200)
 for(const p of [[59,0,0],[60,0,1]])
  assert.throws(()=>S.Truss3.make([X[0],X[1],p],props),/midpoint/)
}

// Dense elimination limited to free DOFs. A bad pivot exposes unconstrained
// element modes, including potential shell hourglass modes.
function solve(X,cells,fixed,loads){
 const m=X.length*6,A=list(m,()=>new Float64Array(m)),rhs=new Float64Array(m)
 const active=new Set(),seq=[]
 for(const [type,ids,p] of cells){
  const f=S[type],e=f.make(ids.map(i=>X[i]),p)
  const map=ids.flatMap(i=>f.dofs.map(d=>6*i+d))
  seq.push([e,map])
  map.forEach((a,i)=>{
   active.add(a)
   rhs[a]+=e.b[i]
   map.forEach((b,j)=>A[a][b]+=e.k[map.length*i+j])
  })
 }
 for(const [id,d,x] of loads)rhs[6*id+d]+=x
 const free=[...active].filter(j=>!fixed(Math.floor(j/6),j%6))
 for(let i=0;i<free.length;i++){
  const a=free[i],pivot=A[a][a]
  assert(pivot>0)
  for(let j=i+1;j<free.length;j++){
   const b=free[j],q=A[b][a]/pivot
   rhs[b]-=q*rhs[a]
   for(let k=i+1;k<free.length;k++)A[b][free[k]]-=q*A[a][free[k]]
  }
 }
 const u=new Float64Array(m)
 for(let i=free.length-1;i>=0;i--){
  const a=free[i]
  let f=rhs[a]
  for(let j=i+1;j<free.length;j++)f-=A[a][free[j]]*u[free[j]]
  u[a]=f/A[a][a]
 }
 const r=seq.map(([e,map])=>e.resultants(map.map(d=>u[d])))
 const s=seq.map(([e,map])=>e.sample(map.map(d=>u[d])))
 return {u,r,s}
}
// A grounded spring, truss and axial spring in series.
{
 const X=[zero,[60,0,0],[75,0,0]]
 const cells=[['Ground1',[0],{k:10}],['Truss2',[0,1],props],['Spring2',[1,2],{k:50}]]
 const {u,r,s}=solve(X,cells,(_,j)=>j!==0,[[2,0,5]])
 close(u[12],5*(1/10+60/(props.E*60)+1/50))
 close(s[1][0][0],5/60)
 for(const a of r)close(a[0].force,5)
 assert.deepEqual(s[0],[])
}

// Four-member cantilever with two transverse loads plus axial and torsional
// load. Timoshenko displacement includes the additional end shear deflection.
for(const type of ['Beam2','BeamT2','Frame2']){
 const L=48,E=props.E,G=E/(2*(1+props.nu))
 const X=list(5,j=>[L*j/4,0,0]),cells=list(4,j=>[type,[j,j+1],props])
 const planar=type==='Frame2',Fz=planar?0:15,T=planar?0:130
 const {u,r,s}=solve(X,cells,i=>i===0,[[4,0,8],[4,1,12],[4,2,Fz],[4,3,T]])
 const {J}=S[type].make(X.slice(0,2),props).section
 const Iy=500,Iz=180
 const add=type==='BeamT2'?L/(5/6*G*60):0
 close(u[24],8*L/(E*60))
 close(u[25],12*(L**3/(3*E*Iz)+add))
 close(u[26],Fz*(L**3/(3*E*Iy)+add))
 close(u[27],T*L/(G*J))
 close(u[28],-Fz*L**2/(2*E*Iy))
 close(u[29],12*L**2/(2*E*Iz))
 close(r[0][0].My,-L*Fz)
 close(r[0][0].Mz,L*12)
 close(s[0][0][0],8/60+L*Fz*5/Iy+L*12*3/Iz)
}
close(S.Beam2.make([zero,[1,0,0]],{E:1,width:1,height:1}).section.J,.1405770)

// Two rows of shell facets. Pure end moment and axial load give exact
// constant membrane strain and curvature without parasitic transverse shear.
for(const type of ['Shell3','Shell4'])for(const t of [4,1]){
 const X=list(15,j=>[Math.floor(j/3)*30,j%3*20,0]),cells=[]
 const p={...props,nu:0,thickness:t},kappa=2*.1/120**2,strain=1e-5
 for(let i=0;i<12;i++)if(i%3<2){
  const rings=type==='Shell3'?[[i,i+3,i+4],[i+4,i+1,i]]:[[i,i+3,i+4,i+1]]
  for(const ring of rings)cells.push([type,ring,p])
 }
 const loads=[10,20,10].flatMap((w,i)=>[
  [12+i,4,-p.E*w*t**3*kappa/12],[12+i,0,p.E*w*t*strain]])
 const {u,r,s}=solve(X,cells,i=>i<3,loads)
 for(let i=0;i<X.length;i++){
  const x=X[i][0]
  close(u[6*i],strain*x)
  close(u[6*i+2],kappa*x*x/2)
  close(u[6*i+4],-kappa*x)
 }
 for(const gp of r.flat()){
  close(gp.N[0],p.E*strain*t)
  close(gp.M[0],-p.E*kappa*t**3/12)
  if(gp.Q)close(Math.hypot(...gp.Q),0)
 }
 for(const ends of s)ends.forEach((a,i)=>close(a[0],p.E*(strain+(i%2?-1:1)*kappa*t/2)))
}
// Tilted triangle and distorted quadrilateral in constant twist. Quadratic
// w=k*x*y has engineering curvature -2*k, zero membrane and zero shear.
for(const t of ['Shell3','Shell4']){
 const X=positions.slice(0,S[t].nodes),e=S[t].make(X,props),a=e.axes
 const k=.0001,G=props.E/(2*(1+props.nu)),thick=props.thickness
 const rotate=(x,y,z)=>list(3,j=>x*a[0][j]+y*a[1][j]+z*a[2][j])
 const coord=(p,j)=>p.reduce((v,t,i)=>v+a[j][i]*(t-X[0][i]),0)
 const field=X.flatMap(p=>{
  const x=coord(p,0),y=coord(p,1)
  return [...rotate(0,0,k*x*y),...rotate(k*x,-k*y,0)]
 })
 for(const {N,M,Q} of e.resultants(field)){
  close(Math.hypot(...N),0);close(M[0],0);close(M[1],0)
  close(M[2],-2*k*G*thick**3/12)
  if(Q)close(Math.hypot(...Q),0)
 }
 if(t==='Shell4'){
  // Hold the normal fixed while applying a linear transverse displacement.
  const shear=X.flatMap(p=>[...rotate(0,0,k*coord(p,1)),0,0,0])
  for(const {Q} of e.resultants(shear)){
   close(Q[0],0)
   close(Q[1],k*(5/6)*G*thick)
  }
 }
}
assert.throws(()=>S.Shell4.make([zero,[1,0,0],[1,1,1],[0,1,0]],props),/flat/)
assert.throws(()=>S.Shell4.make([zero,[1,0,0],[0,1,0],[1,1,0]],props),/crossed/)
assert.throws(()=>S.Mem4.make([zero,[1,0,0],[1,1,1],[0,1,0]],props,rt),/flat/)
assert.throws(()=>S.Beam2.make([zero,zero],props),/length/)
assert.throws(()=>S.Frame2.make(positions.slice(0,2),props),/equal z/)
console.log('Structural element checks passed')
