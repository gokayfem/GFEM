;(()=>{
'use strict'
const node=typeof module!=='undefined'
const F=Float64Array,U=Uint32Array
function check(ok,field){if(!ok)throw Error('Invalid fluid case · '+field)}
function sphRun(scene,engine){
 const {x,v,box,spacing:d,rho0:r,soundSpeed:c,nu,gravity:g,scheme,dt,iterations,fluid:b}=scene
 const n=x?.length/3,it=scheme==='PBF'?iterations:scheme==='DFSPH'?-iterations:0
 const vec=(a,k)=>Array.isArray(a)&&a.length===k&&Array.from(a).every(Number.isFinite)
 check(['WCSPH','PBF','DFSPH'].includes(scheme)&&Number.isInteger(iterations)&&iterations>=1&&iterations<=20,'method or iteration count')
 check(Number.isInteger(n)&&Number.isInteger(b)&&b>0&&n>=b&&n<=30000&&b<=12000,'particle count')
 check(vec(x,3*n)&&vec(v,3*n)&&vec(g,3),'positions, velocities or gravity')
 check([c,r,d,dt].every(y=>Number.isFinite(y)&&y>0)&&Number.isFinite(nu)&&nu>=0&&d>=1e-5&&dt<=1,'material, spacing or time step')
 check(Array.isArray(box)&&box.length===2&&vec(box[0],3)&&vec(box[1],3)&&box[0].every((y,j)=>box[1][j]-y>d),'tank dimensions')
 if(scene.catalog!==undefined)check(scene.catalog&&['name','origin','source','note'].every(k=>typeof scene.catalog[k]==='string'&&scene.catalog[k].length<=4000),'catalog metadata')
 check(Object.keys(scene).every(k=>'x v box spacing rho0 soundSpeed nu gravity scheme dt iterations fluid time catalog'.split(' ').includes(k)),'unknown field')
 const lo=box[0].map(x=>x+d/2),hi=box[1].map(x=>x-d/2),mass=r*d**3
 check(v.slice(b*3).every(y=>y===0),'wall velocity')
 check(x.slice(0,b*3).every((y,i)=>y>=lo[i%3]-1e-12*d&&y<=hi[i%3]+1e-12*d),'particle outside tank')
 let time=scene.time??0,steps=0,lastDt=0,closed=false
 check(Number.isFinite(time)&&time>=0,'time')
 const cfg=F.of(2*d,mass,r,c,b,nu,...g,dt,it,...lo,...hi)
 const rt=engine??(node?require('./bridge')(require('fs').readFileSync(__dirname+'/gfem.wasm')):makeGFEM(gfemBytes))
 const storage=[]
 function alloc(a){
  const p=rt.alloc?rt.alloc(a):a
  storage.push(p);return p
 }
 function close(){closed=true;for(const h of storage)h.dispose?.()}
 const read=a=>a.read?a.read():a.slice()
 const info=structuredClone(scene)
 try{
  const X=alloc(F.from(x)),V=alloc(F.from(v)),rho=alloc(new F(n)),press=alloc(new F(n)),
    grid=alloc(new U(6*n)),row=alloc(new U(n+1)),ids=alloc(new U(100*b)),
    acc=alloc(new F(3*n)),prev=alloc(new F(3*n)),actual=new F(1)
  function advance(step){
   if(closed)throw Error('Fluid session closed.')
   cfg[9]=step
   try{rt.call('gfem_sph_step',cfg,X,V,rho,press,grid,row,ids,acc,prev,actual)}
   catch(e){close();throw Error(e.message.includes('(-10)')?'Neighbor limit exceeded. Check particle spacing and compression.':e.message)}
  }
  return {
   get time(){return time},close,
   step(cap=dt){
    if(closed)throw Error('Fluid session closed.')
    check(Number.isFinite(cap)&&cap>0,'substep')
    const requested=cap>dt&&cap<1.3*dt?.5*cap:Math.min(dt,cap)
    const stalled='Step too small to advance fluid time. Check the restart time and step size.'
    if(!(time+requested>time))throw Error(stalled)
    advance(requested)
    const next=time+actual[0]
    // Adaptive limits may shorten a representable request. The kernel has
    // already moved particles, so never expose them with the old timestamp.
    if(!(next>time&&Number.isFinite(next))){close();throw Error(stalled)}
    lastDt=actual[0];time=next;steps++
    return lastDt
   },
   snapshot(){
    advance(0)
    return {x:read(X).slice(0,3*b),v:read(V).slice(0,3*b),rho:read(rho).slice(0,b),
     pressure:it?null:read(press).slice(0,b),time,steps,dt:lastDt,fluid:b,mass}
   },
   save(){
    if(closed)throw Error('Fluid session closed.')
    return {...structuredClone(info),x:Array.from(read(X)),v:Array.from(read(V)),time}
   }
  }
 }catch(e){close();throw e}
}
if(node)module.exports=sphRun
else globalThis.sphRun=sphRun
})()
