// Reference only. mm, N, MPa. No dependencies. Browser or Node.
"use strict";
const A=(n,f)=>Array.from({length:n},(_,i)=>f(i)), V=()=>[0,0,0],
add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>add(a,mul(b,-1)),
dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>A(3,i=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]),
norm=a=>Math.hypot(...a),sum=a=>a.reduce(add,V()),
mat=n=>A(n,()=>new Float64Array(n)),
need=(condition,msg)=>{if(!condition)throw Error(msg)}
const label=['Root','Tip','Front','Rear','Bottom','Top']
function linear(K,b){
 const n=b.length,L=mat(n),x=b.slice()
 const diag=Math.max(...A(n,i=>K[i][i]))
 for(let i=0;i<n;i++){
  for(let j=0;j<=i;j++){
   let s=K[i][j]
   for(let k=0;k<j;k++)s-=L[i][k]*L[j][k]
   if(i===j){need(s>diag*1e-13,'Singular or ill-conditioned system. Check supports and material.');L[i][j]=Math.sqrt(s)}
   else L[i][j]=s/L[j][j]
  }
  for(let j=0;j<i;j++)x[i]-=L[i][j]*x[j]
  x[i]/=L[i][i]
 }
 for(let i=n-1;i>=0;i--){
  for(let j=i+1;j<n;j++)x[i]-=L[j][i]*x[j]
  x[i]/=L[i][i]
 }
 return x
}
const gauss=[.5-.5/Math.sqrt(3),.5+.5/Math.sqrt(3)]
function mesh(arch,n){
 let X=[],H=[],Q=[]
 const id=(i,j,k)=>9*i+3*j+k
 for(let i=0;i<=n;i++)for(let j=0;j<3;j++)for(let k=0;k<3;k++)
  X.push([120*i/n,20*(j-1),12*(k-1)+(arch?14*Math.sin(Math.PI*i/n):0)])
 for(let i=0;i<n;i++)for(let j=0;j<2;j++)for(let k=0;k<2;k++){
  let h=A(8,q=>id(i+(q&1),j+((q>>1)&1),k+(q>>2)))
  let ids=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3],[0,2,3,1],[4,5,7,6]]
  ;[!i,i==n-1,!j,j==1,!k,k==1].forEach((yes,b)=>{
   if(!yes)return
   let nodes=ids[b].map(t=>h[t]),[a,l,,d]=nodes.map(t=>X[t])
   let areaVec=cross(sub(l,a),sub(d,a))
   Q.push({nodes,side:b,elem:H.length,areaVec,area:norm(areaVec)})
  })
  H.push(h)
 }
 return {X,H,Q}
}
const axis=i=>A(3,j=>+(i===j))
function wrench(X,f){return [sum(f),sum(f.map((a,i)=>cross(X[i],a)))]}
function load(m,l){
 let {X}=m,P=m.Q.filter(q=>q.side===l.side),f=X.map(V),w=X.map(()=>0)
 let area=P.reduce((s,q)=>s+q.area,0)
 for(let q of P)for(let i of q.nodes){
  w[i]+=q.area/(4*area)
  if(l.type==='pressure')f[i]=sub(f[i],mul(q.areaVec,l.val/4))
 }
 let center=sum(X.map((x,i)=>mul(x,w[i])))
 let F=V(),T=V()
 if(l.type==='pressure'){
  for(let q of P){
   const R=mul(q.areaVec,-l.val),x=mul(sum(q.nodes.map(i=>X[i])),.25)
   F=add(F,R);T=add(T,cross(x,R))
  }
 }else{
  if(l.type!=='couple')F=mul(axis(l.dir),l.val*(l.type==='traction'?area:1))
  let torque=l.type==='couple'?mul(axis(l.dir),l.val*1000):l.type==='remote'?cross(l.offset,F):V()
  T=add(cross(center,F),torque)
  let r=X.map(x=>sub(x,center)),I=mat(3)
  r.forEach((q,i)=>{for(let a=0;a<3;a++)for(let b=0;b<3;b++)
   I[a][b]+=w[i]*((a==b?dot(q,q):0)-q[a]*q[b])})
  let omega=linear(I,torque)
  f=X.map((_,i)=>mul(add(F,cross(omega,r[i])),w[i]))
 }
 let actual=wrench(X,f)
 need(norm(sub(actual[0],F))<1e-8*Math.max(1,norm(F),norm(T)/120) &&
      norm(sub(actual[1],T))<1e-8*Math.max(1,norm(T),120*norm(F)), 'Load distribution check failed')
 return {area,center,F,T,f,actual}
}
function freeModes(X,fix){
 // Rows are restrictions of translation + rotation x (X / 120).
 // Reduce the six columns to identify a basis for admissible rigid motions.
 let rows=[]
 X.forEach((x,i)=>{for(let d=0;d<3;d++)if(fix[i*3+d])
  rows.push([...axis(d),...cross(mul(x,1/120),axis(d))])
 })
 let piv=[]
 for(let j=0;j<6;j++){
  let a=piv.length,k=a
  for(let i=a+1;i<rows.length;i++)if(Math.abs(rows[i][j])>Math.abs(rows[k][j]))k=i
  if(k>=rows.length||Math.abs(rows[k][j])<1e-10)continue
  ;[rows[a],rows[k]]=[rows[k],rows[a]]
  rows[a]=mul(rows[a],1/rows[a][j])
  rows=rows.map((r,i)=>i===a?r:sub(r,mul(rows[a],r[j])))
  piv.push(j)
 }
 return A(6,j=>j).filter(j=>!piv.includes(j)).map(j=>{
   let v=A(6,i=>+(i===j))
   piv.forEach((k,i)=>v[k]=-rows[i][j])
   return v
 })
}
function validate(p){
 let real=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b
 need(p.version===1&&[4,8,12].includes(p.n)&&typeof p.arch==='boolean','Unsupported case format or geometry.')
 need(real(p.E,.001,1000)&&real(p.nu,-.99,.49),'Enter E from 0.001 to 1000 GPa and ν from −0.99 to 0.49. Nearly incompressible behavior needs a different formulation.')
 need(real(p.rho,1,1e5)&&real(p.alpha,-1000,1000)&&real(p.temp,-1000,1000)&&typeof p.weight==='boolean','Check density, expansion and temperature inputs.')
 need(['clamp','slide','stroke','roller','free','custom'].includes(p.bc)&&[0,1].includes(p.base)&&real(p.stroke,-10,10),'Invalid support or prescribed displacement.')
 if(p.custom!==undefined||p.bc==='custom')need(Array.isArray(p.custom)&&p.custom.length===6&&p.custom.every(a=>a===null||real(a,-10,10)),'Choose Free or enter a motion between −10 and 10 mm.')
 need(Array.isArray(p.loads)&&p.loads.length<=8,'Maximum of eight surface loads.')
 for(let l of p.loads)need(['pressure','total','traction','couple','remote'].includes(l.type)&&Number.isInteger(l.side)&&real(l.side,0,5)&&[0,1,2].includes(l.dir)&&real(l.val,-1e6,1e6)&&Array.isArray(l.offset)&&l.offset.length===3&&l.offset.every(x=>real(x,-1000,1000)),'Check the load type, face, direction, magnitude and offset.')
}
function solve(p){
 validate(p)
 const m=mesh(p.arch,p.n),{X,H}=m,nd=3*X.length,E=p.E*1000,mu=E/(2*(1+p.nu)),la=2*mu*p.nu/(1-2*p.nu),
 eigen=p.temp*p.alpha*1e-6,thermal=(2*mu+3*la)*eigen
 const K=mat(nd),B=new Float64Array(nd),u=new Float64Array(nd),fix=new Uint8Array(nd),data=[]
 const applied=p.loads.map(l=>load(m,l))
 let f=X.map((x,i)=>sum(applied.map(a=>a.f[i]))),body=X.map(V)
 let volume=0
 // Each generated cell is an affine parallelepiped.
 for(let h of H){
  const J=[1,2,4].map(a=>sub(X[h[a]],X[h[0]])),det=dot(J[0],cross(J[1],J[2])),dv=det/8
  need(det>0,'Inverted cell.');volume+=det
  let inv=A(3,i=>mul(cross(J[(i+1)%3],J[(i+2)%3]),1/det))
  if(p.weight)for(let i of h)body[i][2]-=dv*1e-9*p.rho*9.80665
  for(let x of gauss)for(let y of gauss)for(let z of gauss){
   let g=A(8,k=>{
    let sign=A(3,d=>(k>>d)&1?1:-1),r=[x,y,z].map((a,d)=>sign[d]>0?a:1-a)
    return sum(inv.map((v,d)=>mul(v,sign[d]*r[(d+1)%3]*r[(d+2)%3])))
   })
   data.push({h,g,dv})
   for(let i=0;i<8;i++)for(let a=0;a<3;a++){
    let I=h[i]*3+a
    B[I]+=thermal*g[i][a]*dv
    for(let j=0;j<8;j++)for(let b=0;b<3;b++)
     K[I][3*h[j]+b]+=dv*(la*g[i][a]*g[j][b]+mu*(g[i][b]*g[j][a]+(a===b?dot(g[i],g[j]):0)))
   }
  }
 }
 f=f.map((v,i)=>add(v,body[i]))
 let start=p.base*9*p.n,end=(1-p.base)*9*p.n
 function lock(d,t=0){fix[d]=1;u[d]=t}
 for(let i=0;i<9;i++){
  if(p.bc==='custom'){
   p.custom.forEach((a,d)=>{if(a!==null)lock((i+(d>=3?9*p.n:0))*3+d%3,a)})
   continue
  }
  if(p.bc!=='free')lock(3*(start+i))
  if(p.bc==='clamp'){lock(3*(start+i)+1);lock(3*(start+i)+2)}
  if(p.bc==='stroke')lock(3*(end+i),p.stroke)
 }
 if(['slide','stroke'].includes(p.bc)){
  lock(3*(start+4)+1);lock(3*(start+4)+2);lock(3*(start+7)+2)
 }
 let force=wrench(X,f),shared=A(nd,i=>i).filter(i=>fix[i]&&Math.abs(f[Math.floor(i/3)][i%3])>1e-9)
 let info={m,f,fix,body,force,applied,volume,shared}
 let modes=freeModes(X,fix)
 if(modes.length)return {...info,blocked:true,modes}
 let free=A(nd,i=>i).filter(i=>!fix[i]),flat=f.flat()
 let rhs=free.map(i=>B[i]+flat[i]-dot(K[i],u))
 linear(free.map(i=>free.map(j=>K[i][j])),rhs).forEach((v,j)=>u[free[j]]=v)
 let U=X.map((_,i)=>Array.from(u.slice(3*i,3*i+3)))
 // Recover internal forces and reactions from integrated stress.
 let R=f.map(v=>mul(v,-1)),vm=[],sxx=[],maxGrad=0
 for(let {h,g,dv} of data){
  let grad=mat(3)
  for(let i=0;i<8;i++)for(let a=0;a<3;a++)for(let b=0;b<3;b++)
   grad[a][b]+=U[h[i]][a]*g[i][b]
  maxGrad=Math.max(maxGrad,Math.hypot(...grad.map(norm)))
  let tr=grad[0][0]+grad[1][1]+grad[2][2]
  let stress=A(3,a=>A(3,b=>mu*(grad[a][b]+grad[b][a])+(a===b?la*tr-thermal:0)))
  let mean=(stress[0][0]+stress[1][1]+stress[2][2])/3
  sxx.push(stress[0][0])
  vm.push(Math.sqrt(1.5*stress.reduce((s,row,i)=>s+norm(sub(row,mul(axis(i),mean)))**2,0)))
  for(let i=0;i<8;i++)R[h[i]]=add(R[h[i]],stress.map(row=>dv*dot(row,g[i])))
 }
 let res=norm(free.map(i=>R[Math.floor(i/3)][i%3]))
 R=R.map((v,i)=>v.map((a,d)=>fix[i*3+d]?a:0))
 let reaction=wrench(X,R),defect=force.map((v,i)=>norm(add(v,reaction[i])))
 const scale=Math.max(1,...[f,R].map(v=>v.reduce((s,r)=>s+norm(r),0)))
 need(Math.max(res,defect[0],defect[1]/120)<1e-7*scale,'Residual or reaction balance failed.')
 return {...info,U,R,vm,sxx,maxGrad,res,reaction,defect}
}
function cycle(E,Y,H,a,b){
 let ep=0,q=0,points=[]
 // b is the fraction of the hardening modulus assigned to kinematic hardening.
 for(let [x,y] of [[0,a],[a,-a],[-a,a],[a,0]]){
  for(let j=0;j<=100;j++){
   let strain=x+(y-x)*j/100
   let r=E*(strain-ep)-b*H*ep
   let dq=Math.max(0,(Math.abs(r)-Y-(1-b)*H*q)/(E+H))
   ep+=Math.sign(r)*dq;q+=dq
   points.push([strain,E*(strain-ep),ep,q])
  }
 }
 return points
}
const entry=(type,side,val,dir=0,offset=[0,0,0])=>({type,side,val,dir,offset})
function preset(k){
 let p={version:1,n:8,arch:false,E:70,nu:.3,rho:2700,alpha:23,temp:0,weight:false,bc:'slide',base:0,stroke:0,loads:[]}
 if(k==0)Object.assign(p,{arch:true,bc:'clamp',loads:[entry('pressure',5,.5)]})
 if(k==1)p.loads=[entry('total',1,9600)]
 if(k==2)Object.assign(p,{bc:'clamp',loads:[entry('remote',1,-500,2,[0,30,0])]})
 if(k==3)Object.assign(p,{bc:'stroke',temp:40})
 if(k==4)Object.assign(p,{bc:'roller',loads:[entry('total',1,9600)]})
 return p
}
if(typeof module!=='undefined')module.exports={solve,preset,cycle,entry,wrench}

