// Mixed static structural assembly. Units mm, N, MPa, rad.
;(()=>{
'use strict'
const node=typeof module!=='undefined',shapes=node?require('../mesh/shapes'):Shapes, members=node?require('../solver/structural'):Structures
const types={...shapes,Hex8I:shapes.Hex8,...members}
const arr=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const D=Float64Array, zeros=n=>new D(n)
function requireTrue(test,message){if(!test)throw Error(message)}
const check=requireTrue
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const norm=a=>Math.hypot(...a)
const key=ns=>ns.slice().sort((a,b)=>a-b).join(',')
const meanAllowed=(name,mode)=>name==='Hex8'||(name==='Quad4'&&(mode===2||mode===3))
const rules=new Map(),empty=zeros(0)
function reference(t){
 const cached=rules.get(t)
 if(cached)return cached
 const pack=([r,s,z,w=0])=>[w,...t.eval(r,s,z).flat()]
 const data=t.quad.flatMap(pack),full=new D(data.concat(t.nodes.flatMap(pack)))
 // gfem_iso clears its output synchronously. Copy samples before reusing it.
 const rule={q:full.subarray(0,data.length),full,s:zeros(7*t.quad.length+1)}
 rules.set(t,rule)
 return rule
}
function stressSamples(s,count,stride){
 const samples=new Array(count)
 for(let j=0,i=0;j<count;j++,i+=stride)
  samples[j]=[s[i],s[i+1],s[i+2],s[i+3],s[i+4],s[i+5],s[i+6]]
 return samples
}
function elementKernel(rt,e,X,pr,mode){
 const name=e.type,t=types[name]
 const advanced=Number(!!pr.orthotropic)+Number(!!pr.hyperelastic)+Number(!!pr.plastic)
 check(advanced<=1,'Select only one advanced material law.')
 check(!advanced||t.dim===3&&name!=='Hex8I'&&!pr.bbar,'Advanced materials require a compatible 3D solid without mean strain.')
 check(!pr.layers||name==='Shell3'||name==='Shell4','Layers require a flat shell.')
 check(!pr.mixed||name==='Hex27'&&!advanced&&!pr.bbar,'Mixed pressure requires an isotropic Hex27.')
 check(!pr.section||['Beam2','BeamT2','Frame2'].includes(name),'Section requires a beam or frame.')
 if(pr.interface){
  check(['Ground1','Spring2'].includes(name),'Interface law requires an axial connector.')
  return (node?require('./interfaces'):interfaceKernel)(name,X,pr)
 }
 if(t.make)return t.make(X,pr,rt)
 const n=t.dim*X.length,x=zeros(3*X.length),{E=pr.orthotropic?.[0],nu=.3,eigen=0,thickness=1}=pr
 check(Number.isFinite(E)&&Number.isFinite(nu)&&Number.isFinite(eigen)&&Number.isFinite(thickness),'Invalid material property.')
 for(let i=0;i<X.length;i++){
  const v=X[i]
  x[3*i]=v[0];x[3*i+1]=v[1];x[3*i+2]=v[2]
 }
 if(name==='Hex8I'){
  const h=new Uint32Array([0,1,3,2,4,5,7,6]),p=new D([E,nu,eigen,0])
  const g=zeros(425),a=zeros(n*n),b=zeros(n),k=zeros(n*n)
  rt.call('gfem_build_i',x,h,p,a,empty,b,g)
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++)k[i*n+j]=k[j*n+i]=a[n*i+i-j]
  return {k,b,recover(u){
   const s=zeros(65);rt.call('gfem_sample_i',h,p,g,u,zeros(n),s)
   return {energy:s[64],samples:stressSamples(s,8,8)}
  }}
 }
 const {q,full,s}=reference(t), a=zeros(n*n+n+1)
 const p=new D([mode+(pr.bbar&&meanAllowed(name,mode)?4:0),E,nu,eigen,thickness])
 rt.call('gfem_iso',x,full,p,empty,a)
 if(pr.mixed)return (node?require('./mixed'):mixedBrick)(rt,t,X,pr)
 if(advanced)return (node?require('./advanced-solids'):advancedSolid)(rt,t,X,pr)
 return {k:a.subarray(0,n*n),b:a.subarray(n*n,n*n+n),volume:a.at(-1),recover(u){
  rt.call('gfem_iso',x,q,p,u,s)
  return {energy:s[s.length-1],samples:stressSamples(s,t.quad.length,7)}
 }}
}
// Each validated index (0..11999) fits in one UTF-16 code unit. Sort
// only the requested prefix in scratch space, preserving the face cycle.
// Public boundary keys still use the comma-separated node list.
function internalKey(ids,n,scratch){
 scratch.length=n
 for(let i=0;i<n;i++){
  const x=ids[i]
  let j=i
  while(j&&scratch[j-1]>x){scratch[j]=scratch[j-1];j--}
  scratch[j]=x
 }
 return String.fromCharCode(...scratch)
}
function boundary(cells){
 const table=new Map(),scratch=[]
 let regions
 for(const e of cells){
  const {t,ns}=e
  const sides=t.dim===3?t.faceNodes:t.dim===2?t.edges:(t.faceNodes??t.faces)
  for(let j=0;j<sides.length;j++){
   const side=sides[j],inds=new Array(side.length),nc=t.dim===2?2:t.faces[j].length
   for(let k=0;k<side.length;k++)inds[k]=ns[side[k]]
   const id=internalKey(inds,nc,scratch),prior=table.get(id)
   check(prior!==null,'More than two cells own a boundary.')
   if(prior){
    // Corner sets already match. Check remaining nodes before validating
    // orientation and each midside node's position in the reversed cycle.
    const other=prior.inds
    check(other.length===inds.length,'Nonconforming higher-order interface.')
    for(let k=nc;k<inds.length;k++)check(other.includes(inds[k],nc),'Nonconforming higher-order interface.')
    regions??=node?require('../project/regions'):GFEMRegions
    regions.checkPair(prior,{e,inds,nc})
    table.set(id,null)
   }else table.set(id,{e,inds,nc})
  }
 }
 const bounds=new Map()
 for(const side of table.values())if(side)bounds.set(key(side.inds),side)
 return bounds
}
function quadFace(nc,n){return shapes[(nc===3?'Tri':'Quad')+n]}
// Small, read-only tables of reference shapes, independent of geometry.
const faceRules=new Map()
function samples(nc,n){
 const id=nc*16+n
 if(!faceRules.has(id))faceRules.set(id,makeFaceRule(nc,n))
 return faceRules.get(id)
}
function makeFaceRule(nc,n){
 if(nc===2){
  return [-Math.sqrt(.6),0,Math.sqrt(.6)].map((r,i)=>[i===1?8/9:5/9,n===2?
   [[(1-r)/2,-.5],[(1+r)/2,.5]]:[[r*(r-1)/2,r-.5],[r*(r+1)/2,r+.5],[1-r*r,-2*r]]])
 }
 const t=quadFace(nc,n)
 return t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)])
}
function loadSurface(X,side,l,forces){
 const {nc,inds,e}=side, pr=e.pr
 let area=0
 for(const [w,sh] of samples(nc,inds.length)){
  const at=k=>arr(3,j=>inds.reduce((v,id,h)=>v+X[id][j]*sh[h][k],0))
  const center=at(0),a=at(1),normal=nc===2?[a[1],-a[0],0]:cross(a,at(2))
  const da=norm(normal)
  check(da>0,'Degenerate loaded region.')
  let scale=1
  if(l.linear)scale=l.linear[0]+center.reduce((v,x,j)=>v+x*l.linear[j+1],0)
  let dv=da*w*scale
  if(nc===2)dv*=e.mode===3?2*Math.PI*center[0]:(pr.thickness??1)
  area+=dv
  const vector=l.kind==='pressure'?normal.map(x=>-l.value*x/da):l.vector
  for(let h=0;h<inds.length;h++)vector.forEach((v,j)=>forces[inds[h]][j]+=v*dv*sh[h][0])
 }
 return area
}
// Compress active DOFs and try two reverse Cuthill-McKee traversals per model.
function numbering(cells,count){
 const adj=arr(count,()=>new Set),mask=new Uint8Array(count)
 for(const e of cells){
  let bits=0
  for(const d of e.dofs)bits|=1<<d
  for(const a of e.ns){
   for(const b of e.ns)if(b!==a)adj[a].add(b)
   mask[a]|=bits
  }
 }
 check(!mask.includes(0),'Remove unused nodes.')
 const deg=(i,j)=>adj[i].size-adj[j].size,base=arr(count,i=>i),ordered=base.slice().sort(deg)
 // Stable degree ties retain the insertion order of each adjacency set.
 const neighbors=adj.map(row=>[...row].sort(deg))
 const traversal=seed=>{
  const used=new Uint8Array(count),queue=[]
  for(const i of [seed,...ordered]){
   if(used[i])continue
   let at=queue.length
   queue.push(i);used[i]=1
   while(at<queue.length)for(const j of neighbors[queue[at++]])if(!used[j]){used[j]=1;queue.push(j)}
  }
  return queue.reverse()
 }
 const a=traversal(ordered[0])
 let best
 for(const order of [base,a,traversal(a[0])]){
  const index=arr(count,()=>[-1,-1,-1,-1,-1,-1])
  let n=0,w=1
  for(const i of order)for(let j=0;j<6;j++)if(mask[i]&(1<<j))index[i][j]=n++
  for(const {ns,dofs} of cells){
   let lo=n,hi=-1
   for(const i of ns){
    const row=index[i]
    for(const d of dofs){lo=Math.min(lo,row[d]);hi=Math.max(hi,row[d])}
   }
   w=Math.max(w,1+hi-lo)
  }
  if(!best||w<best.w)best={n,w,index}
 }
 return best
}
function topology(m){
 const validate=node?require('../project/contract'):globalThis.validateElementModel
 validate(m,types)
 const X=m.nodes
 check(Array.isArray(X)&&X.length>0&&X.length<=12000&&X.every(a=>a.length===3&&a.every(Number.isFinite)),'Use up to 12,000 XYZ nodes.')
 check(Array.isArray(m.elements)&&m.elements.length>0&&m.elements.length<=10000,'Use 1–10,000 elements.')
 const unique=new Set(),scratch=[],owner=new Uint16Array(X.length)
 let slots=0
 const cells=m.elements.map((e,j)=>{
  const t=types[e.type],ns=e.nodes
  check(Object.hasOwn(types,e.type),'Unknown type '+e.type)
  // The contract has checked node counts and ranges. Stamp each
  // occurrence to reject repeated nodes without a Set per element.
  for(const i of ns){
   if(owner[i]===j+1)throw Error('Invalid connectivity in element '+(j+1))
   owner[i]=j+1
  }
  if(t.dim){
   const id=internalKey(ns,ns.length,scratch)
   check(!unique.has(id),'Duplicate continuum element')
   unique.add(id)
  }
  if(e.material!=null)check(Object.hasOwn(m.materials||{},e.material),'Unknown material '+e.material)
  const pr={...m.props,...(e.material==null?{}:m.materials[e.material]),...e.props}
  const dofs=t.dofs||(t.dim===3?[0,1,2]:[0,1])
  const mode=t.dim===2?({stress:1,strain:2,axisym:3})[e.mode||m.mode||'stress']:0
  check(Number.isInteger(mode),'Unknown plane model')
  check(pr.bbar===undefined||typeof pr.bbar==='boolean','Volume strain option bbar must be true or false.')
  check(!e.props?.bbar||meanAllowed(e.type,mode),'Mean volume strain requires Hex8 or a plane-strain or axisymmetric Quad4.')
  slots+=(ns.length*dofs.length)**2
  return {e,t,ns,pr,mode,dofs,id:j}
 })
 check(slots<=1e7,'Element matrix storage exceeds budget. Reduce the mesh.')
 check(!cells.some(e=>e.mode===3)||cells.every(e=>e.mode===3),'Axisymmetric elements require a separate model.')
 return {X,cells,bounds:boundary(cells)}
}
function plan(m,ledger,previous){
 if(previous)(node?require('../project/contract'):globalThis.validateElementModel)(m,types)
 const {X,cells,bounds}=previous||topology(m),{n,w,index}=previous||numbering(cells,X.length)
 const b=zeros(n),fixed=new Uint32Array(n),d=zeros(n),f=zeros(n)
 function targets(q){
  check((q.group!=null)!=(q.nodes!=null),'Choose a group or a list of nodes.')
  if(q.group!=null)check(Object.hasOwn(m.groups||{},q.group),'Unknown group '+q.group)
  const ids=q.nodes??m.groups[q.group].flat()
  check(ids.length&&ids.every(i=>Number.isInteger(i)&&i>=0&&i<X.length),'Empty or invalid target.')
  return new Set(ids)
 }
 for(const a of m.supports||[]){
  if(a.basis)continue
  check(a.values?.length>0&&a.values.length<=6,'Expected 1 to 6 prescribed values.')
  for(const i of targets(a))a.values.forEach((v,j)=>{
   if(v===null)return
   const h=index[i][j]
   check(Number.isFinite(v)&&(h>=0||v===0),'Invalid imposed displacement at node '+(i+1))
   if(h<0)return
   check(!fixed[h]||d[h]===v,'Conflicting prescriptions at node '+(i+1))
   fixed[h]=1;d[h]=v
  })
 }
 const patches=[],patterns=[]
 const history=m.steps||m.transient
 const independent=history&&'loadFactors' in history
 let patternSize=0
 for(const l of m.loads||[]){
  const pattern=independent?[]:null
  if(independent)patterns.push(pattern)
  const ids=targets(l)
  const nodal=l.kind==='nodal'
  check(['nodal','force','pressure','traction','remote'].includes(l.kind),'Unknown load type')
  check(l.kind==='pressure'?Number.isFinite(l.value):l.vector?.length>0&&l.vector.length<=(nodal?6:3)&&l.vector.every(Number.isFinite),'Invalid load value')
  if(l.linear)check(['traction','pressure'].includes(l.kind)&&l.linear.length===4&&l.linear.every(Number.isFinite),'Invalid linear distribution')
  let vectors,scale=1
  if(!nodal){
   check(l.group!=null,'A distributed load needs a boundary group.')
   vectors=new Array(X.length)
   for(const i of ids)vectors[i]=[0,0,0]
   const seen=new Set(),sides=[]
   let area=0
   for(const ns of m.groups[l.group]){
    const id=key(ns),side=bounds.get(id)
    check(side&&!seen.has(id),'Region must contain distinct, complete exterior faces or edges.')
    seen.add(id)
    if(l.kind==='remote')sides.push(side)
    else area+=loadSurface(X,side,l,vectors)
   }
   if(l.kind==='remote')area=(node?require('../project/remote'):remoteSurface)(X,sides,l,vectors,samples)
   patches.push({group:l.group,area:l.linear?null:area})
   if(l.kind==='force'){check(area>0,'Zero loaded area.');scale=1/area}
  }
  const track=ledger?.(l.kind,l.group??(ids.size+' nodes'),nodal?null:patches.at(-1).area)
  for(const i of ids)(nodal?l.vector:vectors[i]).forEach((value,j)=>{
   if(value===0)return
   const h=index[i][j]
   check(h>=0,'Load on inactive component at node '+(i+1))
   f[h]+=value*scale
   if(track)track(X[i],j,value*scale)
   if(pattern){
    check(++patternSize<=1e6,'Too many load pattern entries.')
    pattern.push([h,value*scale])
   }
  })
 }
 const expand=v=>index.map(row=>row.map(i=>i===-1?0:v[i]))
 return {m,cells,X,index,n,w,targets,b,d,f,fixed,expand,patches,bounds,patterns,independent}
}
function preview(m,ledger){
 const {f,patches,expand,n,w}=plan(m,ledger)
 return {f:expand(f),patches,n,w}
}
function prepare(m,rt,ledger){
 if(!rt)rt=node?require('../models/model').getGFEM():getGFEM()
 const ctx=plan(m,ledger)
 const {cells,X,index,n,w,b,d,f,fixed,expand}=ctx
 ctx.rt=rt
 for(const cell of cells){
  const {id,ns,e,dofs,mode,pr}=cell
  check(!pr.viscosity||m.transient&&!pr.interface&&['Spring2','Ground1'].includes(e.type),'Viscosity requires a linear spring in a transient case.')
  if(mode===3)for(const i of ns)if(!X[i][0])check(fixed[index[i][0]]&&d[index[i][0]]===0,'Constrain radial displacement on the symmetry axis.')
  const h=cell.h=ns.flatMap(i=>dofs.map(c=>index[i][c]))
  let local
  try{local=cell.local=elementKernel(rt,e,ns.map(i=>X[i]),pr,mode)}
  catch(err){throw Error('Element '+(id+1)+' ('+e.type+'). '+err.message+(err.message.includes('(-2)')?' Check orientation and Jacobian.':''))}
  for(let i=0;i<h.length;i++){
   b[h[i]]+=local.b?.[i]||0
  }
 }
 Object.assign(ctx,(node?require('../solver/system'):mechanicalSystem)(ctx))
 if(m.gravity||m.transient||m.modal){
  ctx.mass=cells.map(c=>['Frame2','Beam2','BeamT2','Shell3','Shell4'].includes(c.e.type)?
    (node?require('../solver/member-mass'):elementMemberMass)(c,X):(node?require('../solver/mass'):elementMass)(c,X))
  if(m.inertia){
   const owner=arr(n,()=>null)
   cells.forEach(({h},c)=>h.forEach((id,j)=>{owner[id]=[c,j*(1+h.length)]}))
   for(const {node:id,mass=0,rotary=[0,0,0]} of m.inertia)index[id].forEach((a,j)=>{
    if(a<0){check(j<3||!rotary[j-3],'Inertia on inactive rotational component.');return}
    const [c,p]=owner[a]
    ctx.mass[c][p]+=j<3?mass:rotary[j-3]
   })
  }
  if(m.gravity){
   const a=zeros(n)
   index.forEach(p=>m.gravity.forEach((v,j)=>{
    check(!v||p[j]>=0,'Body acceleration on inactive component.')
    if(p[j]>=0)a[p[j]]=v
   }))
   const weight=ctx.gravityForce=ctx.apply(ctx.mass,a)
   weight.forEach((x,i)=>f[i]+=x)
   if(ledger){
    const track=ledger('gravity','All elements',null)
    expand(weight).forEach((v,i)=>v.forEach((value,j)=>track(X[i],j,value)))
   }
  }
 }
 if(m.obstacles)(node?require('./obstacles'):addObstacles)(ctx,ctx.bounds,samples)
 if(ctx.independent)ctx.loadAt=(node?require('./load-path'):createLoadPath)(ctx,ctx.patterns)
 ctx.nonlinear=cells.some(c=>!!c.local.response)
 check(!ctx.nonlinear||m.steps||m.transient,'Nonlinear laws require steps.factors or a transient history.')
 return ctx
}
function peak(samples){
 if(!samples.length)return null
 let v=-Infinity
 for(let i=0;i<samples.length;i++)v=Math.max(v,samples[i][6])
 return v
}
function solveElements(m,rt){return solvePrepared(prepare(m,rt))}
function solvePrepared(ctx,ready){
 const m=ctx.m
 const {cells,n,w,b,d,f,fixed,expand,nonlinear}=ctx
 let u,info,state={}
 if(m.modal)return (node?require('../solver/modes'):solveModes)(ctx)
 if(m.steps){
  if(m.contact){
   check(!nonlinear,'Hard contact requires linear elastic elements. Select penalty enforcement for nonlinear materials.')
   state=(node?require('./hard-contact'):solveHardContact)(ctx)
  }else state=(node?require('../solver/nonlinear'):solveNonlinear)(ctx)
  u=state.u;info=state.info;f.set(state.lastF)
 }else if(m.transient){
  state=(node?require('../solver/transient'):solveTransient)(ctx)
  check(!nonlinear||state.cellStates,'Nonlinear time integration is unavailable for this model.')
  u=state.u;info=state.info;f.set(state.lastF)
 }else{
  const factor=ready||ctx.build(cells.map(c=>c.local.k))
  u=factor.solve(f.map((v,i)=>v+b[i]),d);info={...factor.info}
 }
 if(ctx.loadAt&&state.steps)state.steps.independent=true
 const internal=state.extraInternal?.slice()||zeros(n)
 let energy=0
 const results=cells.map(({local,h},idx)=>{
  const trial=state.cellStates?.[idx]
  if(trial){
   trial.force.forEach((v,i)=>internal[h[i]]+=v)
   const e=trial.output
   energy+=e.energy
   e.peak=peak(e.samples)
   return e
  }
  const v=new D(h.length)
  for(let j=0;j<h.length;j++)v[j]=u[h[j]]
  let W=0
  for(let i=0;i<h.length;i++){
   let g=-(local.b?.[i]||0)
   for(let j=0;j<h.length;j++)g+=local.k[i*h.length+j]*v[j]
   internal[h[i]]+=g;W+=g*v[i]*.5
  }
  const e=local.recover?local.recover(v):{samples:local.sample(v),resultants:local.resultants?.(v),energy:local.energy?.(v)??W,axes:local.axes}
  if(state.faces?.[idx]){e.contact=state.faces[idx];e.contactEnergy=0}
  energy+=e.energy
  e.peak=peak(e.samples)
  return e
 })
 let residual=0,scale=1
 const constrained=ctx.T?.constrained||fixed
 const reaction=internal.map((a,i)=>{
  scale=Math.max(scale,Math.abs(a),Math.abs(b[i]),Math.abs(f[i]))
  if(constrained[i])return a-f[i]
  residual=Math.max(residual,Math.abs(a-f[i]))
  return 0
 })
 if(ctx.T)for(const v of ctx.restrict(internal.map((x,i)=>x-f[i])))residual=Math.max(residual,Math.abs(v))
 check(Number.isFinite(scale)&&Number.isFinite(energy)&&residual<1e-7*scale,'Residual or energy check failed.')
 return {U:expand(u),R:expand(reaction),f:expand(f),fixed:expand(constrained),solver:info,
  ...(state.steps?{steps:state.steps}:{}),...(state.transient?{transient:state.transient,inertiaAndDamping:expand(state.extraInternal)}:{}),nd:n,width:w,energy,residual,results}
}
function inspect(m,rt){
 const audit=node?require('../project/model-check'):globalThis.inspectPreparedModel
 return audit(ledger=>prepare(m,rt,ledger))
}
// Integrate the same face metric used by loads, with no vector to scatter.
function area(top,side){return loadSurface(top.X,side,{vector:[]},null)}
// Compare against a privately owned snapshot, including field presence. A
// JSON key alone would equate null with NaN in arrays and ignore undefined.
function sameOperator(a,b,root=false){
 if(Object.is(a,b))return true
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
 const proto=Object.getPrototypeOf(a)
 if(proto!==Object.getPrototypeOf(b)||(proto!==Object.prototype&&proto!==Array.prototype))return false
 if(Array.isArray(a)&&a.length!==b.length)return false
 const keys=Object.keys(a)
 if(keys.length!==Object.keys(b).length)return false
 for(const k of keys)
  if(!Object.hasOwn(b,k)||(!(root&&k==='loads')&&!sameOperator(a[k],b[k])))return false
 return true
}
// One static solid operator per session. Never share the factor with a
// transient or nonlinear update. A failed solve clears the cache.
function session(rt){
 let saved,stats
 function clear(){saved?.factor.dispose();saved=null;stats=null}
 function solve(m){
  const old=saved
  saved=null;stats=null
  if(!Array.isArray(m?.elements)||['modal','steps','transient','obstacles','contact','equations'].some(k=>k in m)||
     m.solver==='multiplier'||!m.elements.every(e=>types[e?.type]?.dim===3)){old?.factor.dispose();return solveElements(m,rt)}
  const start=performance.now()
  const reused=!!old&&sameOperator(m,old.ctx.m,true)
  if(!reused)old?.factor.dispose()
  let ctx,factor
  if(reused){
   ctx=old.ctx
   const load=plan(m,null,ctx)
   if(ctx.gravityForce)ctx.gravityForce.forEach((v,i)=>load.f[i]+=v)
   ctx.f=load.f
   factor=old.factor
  }else ctx=prepare(structuredClone(m),rt)
  const prepared=performance.now()
  if(!factor)factor=ctx.build(ctx.cells.map(c=>c.local.k))
  const built=performance.now()
  const r=solvePrepared(ctx,factor)
  // Count matrix entries, not total process memory. A bigger case can
  // still solve normally without retaining the operator between runs.
  const entries=factor.info.entries*2+(factor.info.extraEntries||0)+ctx.cells.reduce((a,c)=>a+c.h.length**2*(ctx.mass?2:1),0)
  if(entries<=16000000)saved={ctx,factor}
  else factor.dispose()
  stats={reused,retained:!!saved,prepareMs:prepared-start,buildMs:built-prepared,recoverMs:performance.now()-built}
  return r
 }
 return {solve,clear,get stats(){return stats}}
}
const ElementLibrary={solve:solveElements,session,prepare,inspect,area,types,topology,preview,quadFace,meanAllowed}
if(node)module.exports=ElementLibrary
else globalThis.ElementLibrary=ElementLibrary
})()


