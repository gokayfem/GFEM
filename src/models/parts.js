;(()=>{
'use strict'
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const sub=(a,b)=>a.map((v,i)=>v-b[i]), add=(a,b)=>a.map((v,i)=>v+b[i])
const mul=(v,s)=>v.map(x=>x*s)
const norm=v=>Math.hypot(...v)
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const sum=vs=>vs.reduce(add,[0,0,0])
const wrench=(X,f)=>[sum(f),sum(X.map((x,i)=>cross(x,f[i])))]
const check=(ok,why)=>{if(!ok)throw Error(why)}
// Consistent body force: integrate shape functions multiplied by det(J).
// Xe layers are vertical and symmetric, but the neck thickness varies.
function weights(m,system){
 if(system.weights)return system.weights
 const g=system.g.read(),w=new Float64Array(m.X.length)
 const a=.5-.5/Math.sqrt(3),b=1-a
 let volume=0
 for(let e=0;e<m.H.length;e++)for(let q=0;q<8;q++){
  const dv=g[e*200+q*25+24]
  volume+=dv
  for(let k=0;k<8;k++){
   const Ni=((q>>2)===(k&1)?b:a)*((q&2)===(k&2)?b:a)*((q&1)===(k>>2)?b:a)
   w[m.H[e][k]]-=9806.65*m.material[e][3]*dv*Ni
  }
 }
 return system.weights={w,volume}
}

let cached,level
function solvePart(p,runtime,mobility,prepare){
 const kind=p.shaft?'shaft':p.flange?'flange':'link',tag=JSON.stringify([kind,p.n,p.eye,p.shaft,p.flange])
 if(level!==tag){
  const api=typeof module!=='undefined'?require('./'+kind):globalThis
  cached=p.link?api.linkMesh(p.n,p.eye):api[kind+'Mesh'](p)
  level=tag
 }
 const m={...cached},{X,H,Q}=m,n=X.length*3,x=new Float64Array(X.flat())
 const vectors=a=>list(n/3,i=>[a[3*i],a[3*i+1],a[3*i+2]])
 const surfaces=list(6,k=>Q.filter(q=>k===q.side).flatMap(q=>q.nodes))
 const ends=surfaces.slice(0,2).map(q=>[...new Set(q)])
 const holes=p.flange?list(4,()=>[]):null
 if(holes){
  for(const i of ends[0]){
   const [,y,z]=X[i]
   const h=Math.abs(y)>Math.abs(z)?(y>0?0:2):(z>0?1:3)
   holes[h].push(i)
  }
  ends[0]=holes.flatMap((a,i)=>p.holes?.[i]===false?[]:a)
 }
 m.material=H.map((h,i)=>{
  const r=p.tip&&i>=(m.split??H.length/2)?p.tip:p
  return [r.E*1000,r.nu,r.alpha*p.temp*1e-6,r.rho*1e-12]
 })
 const prescribed=new Float64Array(n),fix=new Uint32Array(n)
 ends.forEach((nodes,k)=>{
  for(let j=0;j<3;j++){
   const held=k===p.base&&(p.bc==='clamp'||p.bc==='pin'||p.bc==='roller'&&j===0)
   const val=p.bc==='custom'?p.custom[k*3+j]:held?0:null
   if(val!==null)for(let i of nodes){fix[3*i+j]=1;prescribed[3*i+j]=val}
  }
 })
 const modes=p.bc==='bushing'&&ends[p.base].length?[]:mobility(X,fix)
 // Get geometry and mass even for a blocked preview. Identity constraints
 // prepare only scratch data in that case. No displacement solve is attempted.
 const c=prepare(runtime,p,m,x,modes.length?new Uint32Array(n).fill(1):fix)
 const {volume,w}=weights(m,c)
 const body=X.map((_,i)=>[0,0,p.weight?w[i]:0])
 const flat=new Float64Array(body.flat())
 const applied=p.loads.map(l=>{
  if(l.type==='bearing'){
   const phi=(l.angle??0)*Math.PI/180
   const faces=Q.filter(q=>q.side===l.side),D=new Float64Array(n+4+faces.length)
   const values=new Float64Array([l.val*Math.cos(phi),l.val*Math.sin(phi)])
   runtime.call('gfem_bearing',x,new Uint32Array(surfaces[l.side]),values,D)
   const f=vectors(D.subarray(4)),actual=wrench(X,f),center=[24+l.side*(p.eye?.spacing??79),0,0]
   const pressure=new Map(faces.map((q,i)=>[q,D[n+4+i]]))
   for(let i=0;i<n;i++)flat[i]+=D[i+4]
   return {f,actual,center,pressure,area:D[2],activeArea:D[0],peak:D[1],F:actual[0],T:actual[1]}
  }
  const mode=['pressure','traction','total','remote','couple'].indexOf(l.type)
  const v=[0,0,0];v[mode===0?0:l.dir]=l.val*(mode===4?1000:1)
  const y=new Float64Array(n+4)
  runtime.call('gfem_load',x,new Uint32Array(surfaces[l.side]),new Float64Array([mode,...v,...l.offset]),y)
  const center=Array.from(y.slice(1,4)),area=y[0],f=vectors(y.subarray(4)),actual=wrench(X,f)
  if(mode>0){
   const force=mode===4?[0,0,0]:mul(v,mode===1?area:1)
   const torque=mode===4?v:cross(mode===3?add(center,l.offset):center,force)
   const scale=Math.max(1,norm(force),norm(torque)/120)
   check(Math.max(norm(sub(actual[0],force)),norm(sub(actual[1],torque))/120)<1e-7*scale,'Load distribution failed.')
  }
  for(let i=0;i<n;i++)flat[i]+=y[4+i]
  return {f,area,center,actual,F:actual[0],T:actual[1]}
 })
 const f=vectors(flat),force=wrench(X,f)
 const shared=list(n,i=>i).filter(i=>fix[i]&&Math.abs(flat[i])>1e-9)
 const massKg=-w.reduce((a,b)=>a+b,0)/9.80665
 const info={m,f,fix,prescribed,applied,body,force,volume,shared,ends,holes,massKg}
 if(modes.length)return {...info,blocked:true,modes}
 const u=new Float64Array(n),internal=new Float64Array(n),samples=new Float64Array(64*H.length+1)
 let joint,ground=new Float64Array(n+3),penetration=0,pressure=new Float64Array(X.length),areas=new Float64Array(X.length)
 const pin=p.bc==='pin'
 if(pin||p.bc==='bushing'){
  joint=new Float64Array(7*X.length)
  const side=pin?1-p.base:p.base
  // Consistent nodal areas from the Quad4 unit-traction integrator.
  const a=new Float64Array(n+4)
  runtime.call('gfem_load',x,new Uint32Array(surfaces[side]),new Float64Array([1,1,0,0,0,0,0]),a)
  for(const i of ends[side]){
   const area=areas[i]=a[4+3*i]
   let r=p.link?sub(X[i],[24+side*(p.eye?.spacing??79),0,X[i][2]]):[1,0,0]
   const [c,s]=mul(r,1/norm(r))
   const terms=pin?[p.pin.stiff*area,0,0,p.pin.dx*c+p.pin.dy*s-p.pin.gap]:[...mul(p.mount,area),0]
   joint.set([pin?2:1,c,s,...terms],7*i)
  }
  runtime.call('gfem_joint',c.k,c.fixed,c.b,flat,joint,c.fac,new Float64Array(n),u,ground)
  if(pin)for(const i of ends[side]){
   const depth=Math.max(0,joint[7*i+6]-u[3*i]*joint[7*i+1]-u[3*i+1]*joint[7*i+2])
   pressure[i]=depth*p.pin.stiff
   penetration=Math.max(penetration,depth)
  }
 }else runtime.call('gfem_rhs',c.k,c.fac,c.fixed,c.b,flat,prescribed,u)
 runtime.call(p.hexI?'gfem_sample_i':'gfem_sample',c.h,c.props,c.g,u,internal,samples)
 let r2=0,maxGrad=0
 const U=vectors(u),R=vectors(internal.map((a,i)=>{
  const v=a-flat[i]
  if(fix[i])return v
  r2+=(v-ground[i])**2
  return ground[i]
 })),vm=[],sxx=[]
 for(let i=0;i<samples.length-1;i+=8){
  vm.push(samples[i+6]);sxx.push(samples[i]);maxGrad=Math.max(maxGrad,samples[i+7])
 }
 const res=Math.sqrt(r2),reaction=wrench(X,R),defect=force.map((v,i)=>norm(add(v,reaction[i])))
 if(p.shaft){
  // Least-squares infinitesimal rotation about X on each symmetric end.
  const twist=ids=>{
   let moment=0,polar=0
   for(const i of ids){
    const [,y,z]=X[i]
    moment+=y*U[i][2]-z*U[i][1]
    polar+=y*y+z*z
   }
   return moment/polar
  }
  info.twist=twist(ends[1])-twist(ends[0])
 }
 const scale=1+R.reduce((s,r,i)=>s+norm(r)+norm(f[i]),0)
 check(Math.max(res,defect[0],defect[1]/120)<1e-7*scale,'Residual or reaction balance failed.')
 return {...info,hexI:p.hexI,joint,jointEnergy:ground[n],iterations:ground[n+1],active:ground[n+2],pressure,areas,penetration,U,R,vm,sxx,maxGrad,res,reaction,defect,samples,energy:samples.at(-1)}
}
if(typeof module!=='undefined')module.exports={solvePart}
else Object.assign(globalThis,{solvePart})
})()

