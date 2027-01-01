// Static Hex8 analysis through the Blood WebAssembly module. mm, N, MPa.
"use strict";
const A=(n,f)=>Array.from({length:n},(_,i)=>f(i)), V=()=>[0,0,0],
add=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,s)=>a.map(v=>v*s),sub=(a,b)=>add(a,mul(b,-1)),
dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>A(3,i=>a[(i+1)%3]*b[(i+2)%3]-a[(i+2)%3]*b[(i+1)%3]),
norm=a=>Math.hypot(...a),sum=a=>a.reduce(add,V()),
need=(condition,msg)=>{if(!condition)throw Error(msg)}
const label=['Root','Tip','Front','Rear','Bottom','Top']

// One active model per instance. Reuse the matrix and factor for new load cases.
let gfemRuntime, gfemCache
function getGFEM(){
 if(!gfemRuntime){
  gfemRuntime=typeof module!=='undefined' && module.exports
   ? require('./bridge.js')(require('node:fs').readFileSync(__dirname+'/gfem.wasm'))
   : globalThis.makeGFEM(globalThis.gfemBytes)
 }
 return gfemRuntime
}
function prepareSystem(runtime,p,m,x,fix){
 const key=JSON.stringify([p.hexI,p.link===true,p.eye,p.shaft,p.flange,p.arch,p.n,p.E,p.nu,p.alpha,p.temp,p.rho,p.tip])
 const mask=fix.join('')
 if(gfemCache?.key!==key){
  gfemCache?.dispose()
  gfemCache=null
  const blocks=[]
  function keep(a){const h=runtime.alloc(a);blocks.push(h);return h}
  function dispose(){for(const h of blocks)h.dispose()}
  try {
   const n=x.length, ne=m.H.length
   const width=3*(1+Math.max(...m.H.map(cell=>Math.max(...cell)-Math.min(...cell))))
   const h=keep(new Uint32Array(m.H.flat()))
   const props=keep(new Float64Array(m.material.flat()))
   const k=keep(new Float64Array(n*width)), b=keep(new Float64Array(n)), g=keep(new Float64Array(ne*(p.hexI?425:200)))
   runtime.call(p.hexI?'gfem_build_i':'gfem_build',x,h,props,k,new Float64Array(0),b,g)
   gfemCache={key,h,props,k,b,g,fac:keep(new Float64Array(n*width)),fixed:keep(fix),dispose}
  }catch(error){dispose();throw error}
 }
 const c=gfemCache
 if(p.bc==='pin'||p.bc==='bushing'){
  c.mask=null;c.fixed.write(fix)
 }else if(c.mask!==mask){
  c.mask=null
  c.fixed.write(fix)
  runtime.call('gfem_prepare',c.k,c.fixed,c.fac)
  c.mask=mask
 }
 return c
}
function vectors(a){return A(a.length/3,i=>[a[i*3],a[i*3+1],a[i*3+2]])}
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
function load(m,l,x=new Float64Array(m.X.flat())){
 const {X}=m,P=m.Q.filter(q=>q.side===l.side)
 const mode=['pressure','traction','total','remote','couple'].indexOf(l.type)
 const vector=mul(axis(mode===0?0:l.dir),l.val*(mode===4?1000:1))
 const params=new Float64Array([mode,...vector,...l.offset]),out=new Float64Array(x.length+4)
 getGFEM().call('gfem_load',x,new Uint32Array(P.flatMap(q=>q.nodes)),params,out)
 const area=out[0],center=Array.from(out.subarray(1,4)),f=vectors(out.subarray(4))
 // Independently check the area and resultant wrench on these planar parallelograms.
 const expectedArea=P.reduce((s,q)=>s+q.area,0)
 const expectedCenter=sum(P.map(q=>mul(sum(q.nodes.map(i=>X[i])),q.area/(4*expectedArea))))
 need(Math.abs(area-expectedArea)<1e-9*expectedArea&&norm(sub(center,expectedCenter))<1e-8,'Surface geometry check failed')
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
// Studio JSON is a separate dialect from Elements. Reject misspelled fields
// before computing an apparently balanced solution to a different load case.
function studioFields(obj,path,keys){
 need(obj&&typeof obj==='object'&&!Array.isArray(obj),path+' must be an object.')
 const allowed=keys.split(' ')
 for(const key of Object.keys(obj))need(allowed.includes(key),path+'.'+key+' is unsupported by Static Structural.')
}
function validate(p){
 studioFields(p,'case','version name notes n arch link eye shaft flange holes hexI E nu rho alpha catalog tip temp weight bc base stroke custom mount pin loads')
 if(p.tip!==undefined)studioFields(p.tip,'tip','E nu rho alpha catalog')
 if(p.pin!==undefined)studioFields(p.pin,'pin','dx dy gap stiff')
 if(p.eye!==undefined)studioFields(p.eye,'eye','spacing large small thickness')
 if(p.shaft!==undefined)studioFields(p.shaft,'shaft','length outer inner seat')
 if(p.flange!==undefined)studioFields(p.flange,'flange','outer bore bolt thick length')
 need(p.hexI===undefined||typeof p.hexI==='boolean','Invalid brick formulation.')
 need(p.link===undefined||typeof p.link==='boolean','Invalid link geometry.')
 const part=p.link||p.shaft||p.flange
 need(!p.eye||p.link,'Bore dimensions require the link geometry.')
 if(p.holes!==undefined)need(p.flange&&Array.isArray(p.holes)&&p.holes.length===4&&p.holes.every(v=>typeof v==='boolean'),'Invalid flange support mask.')
 need([p.link,p.arch,p.shaft,p.flange].filter(Boolean).length<=1,'Choose a single geometry.')
 if(part)need([4,8,12].includes(p.n)&&!['slide','stroke'].includes(p.bc),'Unsupported mesh or restraint for this part.')
 if(p.bc==='pin'){
  const a=p.pin
  need(p.link&&a&&real(a.dx,-1,1)&&real(a.dy,-1,1)&&real(a.gap,0,1)&&real(a.stiff,1,1e7),'Pin requires a link, X and Y travel within ±1 mm, clearance from 0 to 1 mm and stiffness from 1 to 10⁷ N/mm³.')
 }
 if(p.bc==='bushing')need(part&&Array.isArray(p.mount)&&p.mount.length===3&&p.mount.every(a=>real(a,1,1e7)),'Elastic support requires three positive stiffnesses from 1 to 10⁷ N/mm³.')
 function real(x,a,b){return Number.isFinite(x)&&x>=a&&x<=b}
 need(p.version===1&&[4,8,12,24,48,96].includes(p.n)&&typeof p.arch==='boolean','Unsupported case format or geometry.')
 need(real(p.E,.001,1000)&&real(p.nu,-.99,.49),'Enter E from 0.001 to 1000 GPa and ν from −0.99 to 0.49. Nearly incompressible behavior needs a different formulation.')
 need(!p.temp||!(p.catalog?.missingExpansion||p.tip?.catalog?.missingExpansion),'Enter an expansion coefficient for the selected material before applying a temperature load.')
 need(real(p.rho,1,1e5)&&real(p.alpha,-1000,1000)&&real(p.temp,-1000,1000)&&typeof p.weight==='boolean','Check density, expansion and temperature inputs.')
 need(['pin','bushing','clamp','slide','stroke','roller','free','custom'].includes(p.bc)&&[0,1].includes(p.base)&&real(p.stroke,-10,10),'Invalid support or prescribed displacement.')
 if(p.custom!==undefined||p.bc==='custom')need(Array.isArray(p.custom)&&p.custom.length===6&&p.custom.every(a=>a===null||real(a,-10,10)),'Choose Free or enter a motion between −10 and 10 mm.')
 if(p.bc==='custom'&&p.holes?.every(on=>!on))
  need(!p.custom.slice(0,3).some(v=>v!==null&&v!==0),'Prescribed hole motion requires at least one supported flange hole.')
 need(Array.isArray(p.loads)&&p.loads.length<=8,'Maximum of eight surface loads.')
 for(const [i,l] of p.loads.entries()){
  const path='loads['+i+']'
  studioFields(l,path,'type side val dir offset angle')
  // Changing kind in the editor keeps the old angle but clears offsets.
  if(l.type==='bearing')need(p.link&&l.side<2&&real(l.angle===undefined?0:l.angle,-360,360),'Bearing force requires a link bore and an angle within ±360 degrees.')
  need(['bearing','pressure','total','traction','couple','remote'].includes(l.type)&&Number.isInteger(l.side)&&real(l.side,0,5)&&[0,1,2].includes(l.dir)&&real(l.val,-1e6,1e6)&&Array.isArray(l.offset)&&l.offset.length===3&&l.offset.every(x=>real(x,-1000,1000)),'Check the load type, face, direction, magnitude and offset.')
  need(l.type==='remote'||l.offset.every(x=>x===0),path+'.offset must be zero unless the load type is remote.')
 }
}
function solve(p){
 if(p.tip!==undefined)validate({...p,E:p.tip?.E,nu:p.tip?.nu,alpha:p.tip?.alpha,rho:p.tip?.rho})

 validate(p)
 if(p.link||p.shaft||p.flange)return (typeof module!=='undefined'?require('./parts').solvePart:globalThis.solvePart)(p,getGFEM(),freeModes,prepareSystem)
 const runtime=getGFEM(),m=mesh(p.arch,p.n),{X,H}=m,nd=3*X.length
 const x=new Float64Array(X.flat()),prescribed=new Float64Array(nd),fix=new Uint32Array(nd)
 const applied=p.loads.map(l=>load(m,l,x))
 let f=X.map((_,i)=>sum(applied.map(a=>a.f[i]))),body=X.map(V)
 // The arch is a vertical shear of each rectangular cell. Cell volumes are unchanged.
 const volume=120*40*24
 m.material=H.map((cell,i)=>{
  let r=p.tip && i>=H.length/2 ? p.tip:p
  if(p.weight)for(let j of cell)body[j][2]-=volume/H.length/8*1e-9*r.rho*9.80665
  return [r.E*1000,r.nu,r.alpha*p.temp*1e-6,r.rho*1e-12]
 })
 f=f.map((v,i)=>add(v,body[i]))
 let start=p.base*9*p.n,end=(1-p.base)*9*p.n
 function lock(d,t=0){fix[d]=1;prescribed[d]=t}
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
 let info={m,f,fix,prescribed,body,force,applied,volume,shared}
 let modes=freeModes(X,fix)
 if(modes.length)return {...info,blocked:true,modes}
 const c=prepareSystem(runtime,p,m,x,fix)
 const flat=new Float64Array(f.flat()),u=new Float64Array(nd)
 runtime.call('gfem_rhs',c.k,c.fac,c.fixed,c.b,flat,prescribed,u)
 const internal=new Float64Array(nd),samples=new Float64Array(64*H.length+1)
 runtime.call(p.hexI?'gfem_sample_i':'gfem_sample',c.h,c.props,c.g,u,internal,samples)
 const U=vectors(u),free=A(nd,i=>i).filter(i=>!fix[i])
 let R=vectors(internal.map((v,i)=>v-flat[i])),vm=[],sxx=[],maxGrad=0
 for(let i=0;i<samples.length-1;i+=8){
  sxx.push(samples[i]);vm.push(samples[i+6]);maxGrad=Math.max(maxGrad,samples[i+7])
 }
 let res=norm(free.map(i=>R[Math.floor(i/3)][i%3]))
 R=R.map((v,i)=>v.map((a,d)=>fix[i*3+d]?a:0))
 let reaction=wrench(X,R),defect=force.map((v,i)=>norm(add(v,reaction[i])))
 const scale=Math.max(1,...[f,R].map(v=>v.reduce((s,r)=>s+norm(r),0)))
 need(Math.max(res,defect[0],defect[1]/120)<1e-7*scale,'Residual or reaction balance failed.')
 return {...info,hexI:p.hexI,U,R,vm,sxx,maxGrad,res,reaction,defect,samples,energy:samples.at(-1)}
}
function cycle(E,Y,H,a,b){
 const strain=[]
 for(let [x,y] of [[0,a],[a,-a],[-a,a],[a,0]]){
  for(let j=0;j<=100;j++)strain.push(x+(y-x)*j/100)
 }
 const result=new Float64Array(3*strain.length)
 getGFEM().call("gfem_cycle",new Float64Array([E,Y,H,b]),new Float64Array(strain),result)
 return strain.map((e,j)=>[e,...result.subarray(j*3,j*3+3)])
}
const entry=(type,side,val,dir=0,offset=[0,0,0])=>({type,side,val,dir,offset})
function preset(k){
 if(k===7)return {...preset(6),loads:[{...entry('bearing',1,9600),angle:0}]}
 if(k===8)return {...preset(6),bc:'pin',pin:{dx:.1,dy:0,gap:.02,stiff:50000},loads:[]}
 if(k===9)return {...preset(1),bc:'clamp',E:210,alpha:12,rho:7850,shaft:{length:140,outer:44,inner:20,seat:32},loads:[entry('couple',1,200)]}
 if(k===10)return {...preset(1),bc:'clamp',E:210,alpha:12,rho:7850,flange:{outer:120,bore:40,bolt:12,thick:12,length:54},loads:[entry('total',1,15000),entry('couple',1,150,2)]}
 if(k===11)return {...preset(7),bc:'bushing',mount:[1500,500,500]}
 if(k==6)return {...preset(1),bc:'clamp',link:true}
 let p={version:1,n:8,arch:false,E:70,nu:.3,rho:2700,alpha:23,temp:0,weight:false,bc:'slide',base:0,stroke:0,loads:[]}
 if(k==0)Object.assign(p,{arch:true,bc:'clamp',loads:[entry('pressure',5,.5)]})
 if(k==1)p.loads=[entry('total',1,9600)]
 if(k==2)Object.assign(p,{bc:'clamp',loads:[entry('remote',1,-500,2,[0,30,0])]})
 if(k==3)Object.assign(p,{bc:'stroke',temp:40})
 if(k==4)Object.assign(p,{bc:'roller',loads:[entry('total',1,9600)]})
 return p
}
if(typeof module!=='undefined')module.exports={getGFEM,solve,preset,cycle,entry,wrench}






