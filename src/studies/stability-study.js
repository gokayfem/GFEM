// Displacement-controlled trusses and linearized stress stiffness for planar frames.
;(()=>{
'use strict'
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const zeros=n=>new Float64Array(n)
const matrix=n=>arr(n,()=>zeros(n))
const check=(ok,msg)=>{if(!ok)throw Error('Stability: '+msg)}
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const multiply=(A,x)=>A.map(row=>dot(row,x))
const transpose=A=>A.map((_,i)=>A.map(row=>row[i]))
const norm=x=>Math.hypot(...x)
function factor(A){
 const L=matrix(A.length)
 for(let i=0;i<L.length;i++)for(let j=0;j<=i;j++){
  let a=A[i][j]
  for(let k=0;k<j;k++)a-=L[i][k]*L[j][k]
  if(i===j){
   check(Number.isFinite(a)&&a>1e-13*Math.abs(A[i][i]),'Singular or indefinite stiffness on free coordinates. Check restraints or control direction.')
   L[i][j]=Math.sqrt(a)
  }else L[i][j]=a/L[j][j]
 }
 return L
}
function forward(L,b){
 const x=zeros(L.length)
 for(let i=0;i<x.length;i++)x[i]=(b[i]-dot(L[i],x))/L[i][i]
 return x
}
function backward(L,b){
 const x=zeros(L.length)
 for(let i=x.length-1;i>=0;i--){
  let r=b[i]
  for(let j=i+1;j<x.length;j++)r-=L[j][i]*x[j]
  x[i]=r/L[i][i]
 }
 return x
}
// Orthogonal plane rotations for the symmetric inverse buckling problem.
// G can be singular or indefinite, so only K is factored.
function symmetric(A){
 const n=A.length,V=matrix(n)
 V.forEach((row,i)=>row[i]=1)
 const scale=Math.max(...A.map(norm))
 check(Number.isFinite(scale)&&scale>0,'No geometric stiffness from the reference load.')
 for(let sweep=0;sweep<64;sweep++){
  let changed=false
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
   const v=A[i][j]
   if(Math.abs(v)<=scale*1e-15)continue
   changed=true
   const tau=(A[j][j]-A[i][i])/(2*v)
   const t=(tau<0?-1:1)/(Math.abs(tau)+Math.hypot(1,tau))
   const c=1/Math.hypot(1,t),s=c*t
   A[i][i]-=t*v;A[j][j]+=t*v;A[i][j]=A[j][i]=0
   for(let k=0;k<n;k++){
    if(k!==i&&k!==j){
     const a=A[k][i],b=A[k][j]
     A[k][i]=A[i][k]=c*a-s*b
     A[k][j]=A[j][k]=s*a+c*b
    }
    const a=V[i][k],b=V[j][k]
    V[i][k]=c*a-s*b;V[j][k]=s*a+c*b
   }
  }
  if(!changed)return A.map((row,i)=>({value:row[i],vector:V[i]}))
   .filter(e=>e.value>1e-12*scale).sort((a,b)=>b.value-a.value)
 }
 throw Error('Buckling eigensolver did not converge.')
}
function buckling(lib,ctx,o){
 const {m,X,rt,cells,count:n,rows,expand}=ctx
 check(Number.isInteger(o.modes)&&o.modes>=1&&o.modes<=12,'Request 1–12 modes.')
 check(n>0&&n<=120,'Buckling requires 1–120 free coordinates.')
 check(m.loads?.length&&m.loads.every(l=>l.kind==='nodal'),'Specify a nodal reference load pattern.')
 const state=lib.solve(m,rt),K=matrix(n),G=matrix(n)
 for(const {id,ns,h,local} of cells){
  const L=norm(X[ns[1]].map((x,i)=>x-X[ns[0]][i]))
  const P=-state.results[id].resultants[0].N
  // Integral of the product of cubic Hermite shape function derivatives.
  const B=[[36,3*L,-36,3*L],[3*L,4*L*L,-3*L,-L*L],
   [-36,-3*L,36,-3*L],[3*L,-L*L,-3*L,4*L*L]]
  const [x,y]=local.axes[1],coeff=[x,y,1,x,y,1],slot=[0,0,1,2,2,3]
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)
   for(const [a,u] of rows[h[i]])for(const [b,v] of rows[h[j]]){
    K[a][b]+=u*v*local.k[6*i+j]
    G[a][b]+=u*v*P/(30*L)*coeff[i]*coeff[j]*B[slot[i]][slot[j]]
   }
 }
 const L=factor(K)
 const left=transpose(transpose(G).map(row=>forward(L,row)))
 const A=left.map(row=>forward(L,row))
 const pairs=symmetric(A)
 check(pairs.length>=o.modes,'Insufficient positive buckling factors. Check compression, mesh or requested mode count.')
 const modes=pairs.slice(0,o.modes).map(({value,vector})=>{
  const q=backward(L,vector),multiplier=1/value
  const a=multiply(K,q),b=multiply(G,q).map(x=>x*multiplier)
  const residual=norm(a.map((x,i)=>x-b[i]))/(norm(a)+norm(b))
  check(Number.isFinite(multiplier)&&residual<1e-7,'Buckling residual too large. Check scaling or refine the model.')
  const U=expand(rows.map(row=>row.reduce((acc,[i,s])=>acc+q[i]*s,0)))
  const span=Math.max(...U.map(v=>Math.hypot(v[0],v[1])))||Math.max(...U.map(v=>Math.abs(v[5])))
  check(Number.isFinite(span)&&span>0,'Degenerate buckling mode.')
  return {multiplier,residual,U:U.map(v=>v.map(x=>x/span))}
 })
 return {summary:{'First load multiplier':modes[0].multiplier,'Modes':modes.length,'Max relative residual':Math.max(...modes.map(e=>e.residual))},
  curves:{'Load multiplier':modes.map((e,i)=>[i+1,e.multiplier])},abscissa:'Mode',U:modes[0].U,modes}
}
function path(ctx,o,sampleField){
 const {m,X,cells,index,fixed,n,expand}=ctx
 check(!m.loads?.length,'Remove applied loads. Travel controls the reaction.')
 check(Number.isInteger(o.node)&&o.node>=0&&o.node<X.length,'Specify a zero-based control node.')
 check(Number.isFinite(o.travel)&&o.travel>0,'Enter positive downward travel in mm.')
 check(Number.isInteger(o.steps)&&o.steps>=2&&o.steps<=500,'Use 2–500 increments.')
 check(index.every((row,i)=>fixed[row[2]]&&X[i][2]===X[0][2]),'Use coplanar XY trusses and fix Z at every node.')
 const control=index[o.node][1]
 check(!fixed[control],'Release Y at the control node.')
 const free=arr(n,i=>i).filter(i=>i!==control&&!fixed[i])
 check(free.length<=60,'At most 60 free coordinates besides the control.')
 const map=new Map([...free,control].map((i,j)=>[i,j]))
 const bars=cells.map(({ns:[a,b],h,pr})=>{
  const d=X[b].slice(0,2).map((v,i)=>v-X[a][i]),L=norm(d),EA=pr.E*pr.area
  check(L>0&&Number.isFinite(EA)&&EA>0,'Every bar needs positive E, area and length.')
  return {d,L,EA,h:[h[0],h[1],h[3],h[4]]}
 })
 function evaluate(u){
  const r=zeros(free.length+1),K=matrix(r.length)
  let energy=0
  for(const {d,L,EA,h} of bars){
   const dx=d.map((v,i)=>v+u[h[i+2]]-u[h[i]]),l=norm(dx)
   check(l>1e-10*L,'Collapsed truss member.')
   const N=EA*(l-L)/L,t=dx.map(x=>x/l)
   energy+=.5*N*(l-L)
   for(let i=0;i<4;i++){
    const a=map.get(h[i])
    if(a===undefined)continue
    const p=i%2,sign=i<2?-1:1
    r[a]+=sign*N*t[p]
    for(let j=0;j<4;j++){
     const b=map.get(h[j])
     if(b===undefined)continue
     const q=j%2
     K[a][b]+=sign*(j<2?-1:1)*((EA/L-N/l)*t[p]*t[q]+(p===q?N/l:0))
    }
   }
  }
  check(Number.isFinite(energy)&&r.every(Number.isFinite),'Nonfinite path state.')
  return {K,r,energy}
 }
 const forces=[],slopes=[],energies=[]
 let u=zeros(n),maxResidual=0
 for(let step=0;step<=o.steps;step++){
  const x=step/o.steps*o.travel
  u[control]=-x
  for(let iter=0;;iter++){
   check(iter<32,'No equilibrium at increment '+step+'. Reduce the step size.')
   const {K,r,energy}=evaluate(u),last=free.length
   const L=factor(K.slice(0,last).map(row=>row.slice(0,last)))
   const error=norm(r.slice(0,last))
   if(error<=1e-9*Math.max(1,Math.abs(r[last]))){
    const coupling=forward(L,K[last]),slope=K[last][last]-dot(coupling,coupling)
    check(Number.isFinite(slope),'Nonfinite path tangent.')
    maxResidual=Math.max(maxResidual,error)
    sampleField?.(x,o.travel,()=>({U:expand(u)}))
    forces.push([x,-r[last]]);slopes.push([x,slope]);energies.push([x,energy])
    break
   }
   const delta=backward(L,forward(L,r))
   let accepted=false
   for(let alpha=1;alpha>=1/1024;alpha/=2){
    const trial=u.slice()
    free.forEach((i,j)=>trial[i]-=alpha*delta[j])
    if(norm(evaluate(trial).r.slice(0,last))<error){u=trial;accepted=true;break}
   }
   check(accepted,'Path correction stalled. Reduce the step size or check restraints.')
  }
 }
 const limits=[]
 for(let i=1;i<slopes.length;i++){
  const [x,a]=slopes[i-1],[y,b]=slopes[i]
  if(a*b<0||a===0)limits.push(x+(y-x)*a/(a-b||1))
 }
 const peak=forces.reduce((p,q)=>q[1]>p[1]?q:p)
 return {summary:{...(limits.length?{'First tangent zero · mm':limits[0]}:{}),'Peak sampled force · N':peak[1],'Motion at peak · mm':peak[0],'Minimum force · N':Math.min(...forces.map(p=>p[1])),
  'Minimum tangent · N/mm':Math.min(...slopes.map(p=>p[1])),'Max free residual · N':maxResidual},
  curves:{'Downward force · N':forces,'Tangent · N/mm':slopes,'Strain energy · N·mm':energies},abscissa:'Downward motion · mm',U:expand(u)}
}
function run(m,options,rt,sampleField){
 const lib=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
 const method=options?.method
 check(['buckling','path'].includes(method),'Choose buckling or path.')
 const frame=method==='buckling'
 for(const key of Object.keys(options))check((frame?['method','modes']:['method','node','travel','steps']).includes(key),'Unknown option '+key)
 check(m?.elements?.length<=256&&m?.nodes?.length<=256,'Maximum 256 members and 256 nodes.')
 for(const k of ['steps','modal','transient','contact','obstacles','gravity','inertia','equations'])check(!(k in m),'Unsupported study field '+k)
 check(m.elements.every(e=>e?.type===(frame?'Frame2':'Truss2')),frame?'Use Frame2 members only.':'Use Truss2 members only.')
 check(!m.supports?.some(a=>a.basis),'Use global restraints only.')
 const ctx=lib.prepare(m,rt)
 check(!ctx.d.some(x=>x!==0)&&!ctx.cells.some(c=>c.pr.eigen),'Use homogeneous supports and zero eigenstrain.')
 return frame?buckling(lib,ctx,options):path(ctx,options,sampleField)
}
function example(){
 return {model:{name:'Shallow two-bar arch',nodes:[[-100,0,0],[0,10,0],[100,0,0]],
  elements:[[0,1],[1,2]].map(nodes=>({type:'Truss2',nodes})),props:{E:70000,area:10,nu:.3},
  supports:[{nodes:[0,2],values:[0,0,0]},{nodes:[1],values:[null,null,0]}],loads:[],groups:{}},
  options:{method:'path',node:1,travel:21,steps:210}}
}
function column(){
 const n=12
 return {model:{name:'Pinned Euler column · 1000 N reference',nodes:arr(n+1,i=>[1000*i/n,0,0]),
  elements:arr(n,i=>({type:'Frame2',nodes:[i,i+1]})),props:{E:210000,nu:.3,width:10,height:20},
  supports:[{nodes:[0],values:[0,0]},{nodes:[n],values:[null,0]}],groups:{},
  loads:[{nodes:[n],kind:'nodal',vector:[-1000,0]}]},options:{method:'buckling',modes:3}}
}
const api={run,example,column}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMStability=api
})()


