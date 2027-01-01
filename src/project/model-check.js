// Inspect the actual prepared solver input. This module does not advance a case.
;(()=>{
'use strict'
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
const len=a=>Math.hypot(...a)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
function components(ctx){
 const {X,cells}=ctx,parent=X.map((_,i)=>i)
 function root(i){
  while(parent[i]!==i)i=parent[i]=parent[parent[i]]
  return i
 }
 for(const {ns} of cells)for(const i of ns)parent[root(i)]=root(ns[0])
 const groups=new Map()
 for(const c of cells){
  const id=root(c.ns[0])
  if(!groups.has(id))groups.set(id,{nodes:new Set(),cells:[]})
  const g=groups.get(id)
  g.cells.push(c)
  for(const i of c.ns)g.nodes.add(i)
 }
 return [...groups.values()]
}
function rigidDeficit(g,ctx){
 // Rank of constrained rigid translations/rotations in a normalized frame.
 // No inference from support count alone. Skip bodies with different kinematics.
 const dim=g.cells[0].t.dim
 if(!dim||g.cells.some(c=>c.mode===3||c.t.dim!==dim)||ctx.T||ctx.m.obstacles?.length)return null
 const P=ctx.X[g.cells[0].ns[0]],rank=dim===2?3:6,basis=[]
 let size=0
 for(const i of g.nodes)for(let j=0;j<dim;j++)size=Math.max(size,Math.abs(ctx.X[i][j]-P[j]))
 if(!size)return null
 for(const i of g.nodes){
  const [x,y,z]=ctx.X[i].map((a,j)=>(a-P[j])/size)
  const rows=dim===2?[[1,0,-y],[0,1,x]]:[[1,0,0,0,z,-y],[0,1,0,-z,0,x],[0,0,1,y,-x,0]]
  for(let j=0;j<dim;j++){
   if(!ctx.fixed[ctx.index[i][j]])continue
   const r=rows[j]
   for(let pass=0;pass<2;pass++)for(const q of basis){
    const d=dot(r,q)
    for(let k=0;k<rank;k++)r[k]-=d*q[k]
   }
   const L=len(r)
   if(L>1e-10)basis.push(r.map(a=>a/L))
   if(basis.length===rank)return 0
  }
 }
 return rank-basis.length
}
function quality({X,cells}){
 let min=Infinity,worst=-1,count=0,longest=0
 const rules=new Map()
 for(const {id,t,ns} of cells){
  if(!t.dim)continue
  if(!rules.has(t))rules.set(t,t.quad.map(([r,s,z])=>t.eval(r,s,z)))
  const Y=ns.map(i=>X[i].map((x,d)=>x-X[ns[0]][d]))
  for(const shape of rules.get(t)){
   const J=[[0,0,0],[0,0,0],[0,0,0]]
   for(let n=0;n<ns.length;n++)for(let k=0;k<t.dim;k++)for(let j=0;j<t.dim;j++)
    J[k][j]+=Y[n][j]*shape[n][k+1]
   if(t.dim===2)J[2][2]=1
   const sizes=J.map(len).slice(0,t.dim)
   const v=dot(cross(J[0],J[1]),J[2])/sizes.reduce((x,y)=>x*y,1)
   if(!Number.isFinite(v))throw Error('Invalid Jacobian at element '+(id+1))
   longest=Math.max(longest,Math.max(...sizes)/Math.min(...sizes))
   if(v<min){min=v;worst=id}
   count++
  }
 }
 return count?{sampled:count,minScaled:min,element:worst+1,maxColumnRatio:longest}:null
}
function inspect(prepare){
 const loads=[]
 function add(kind,region,area){
  const L={kind,region,area,forceN:[0,0,0],momentNmm:[0,0,0],axialN:null}
  loads.push(L)
  return (x,d,v)=>{
   if(d>=3){L.momentNmm[d-3]+=v;return}
   L.forceN[d]+=v
   const j=(d+1)%3,k=(d+2)%3
   L.momentNmm[j]+=x[k]*v
   L.momentNmm[k]-=x[j]*v
  }
 }
 const ctx=prepare(add)
 const {m,n,X,cells,expand,f,count}=ctx
 const validate=typeof module!=='undefined'?require('./contract'):globalThis.validateElementModel
 if(m.transient){
  const transient=typeof module!=='undefined'?require('../solver/transient'):globalThis.solveTransient
  transient.initialize(ctx)
 }else validate.history(m)
 const groups=components(ctx)
 const study=m.transient?'Transient':m.steps?'Stepped':m.modal?'Modal':'Linear static'
 const issues=[]
 const flag=(severity,message)=>issues.push({severity,message})
 const q=quality(ctx)
 if(q?.minScaled<=0)flag('error','Nonpositive sampled Jacobian at element '+q.element+'.')
 else if(q?.minScaled<0.1)flag('warning','Low scaled Jacobian at element '+q.element+'. Inspect its shape and test refinement.')
 if(q?.maxColumnRatio>50)flag('warning','Large ratio between Jacobian column lengths. Review mesh stretching.')
 const bodies=groups.map(g=>({firstElement:g.cells[0].id+1,elements:g.cells.length,nodes:g.nodes.size,rigidDeficit:rigidDeficit(g,ctx)}))
 if(bodies.length>1)flag('warning',bodies.length+' mesh components share no nodes. Check each load path, ties and interactions.')
 for(const b of bodies)if(b.rigidDeficit>0&&!m.transient)
  flag('warning','Component at element '+b.firstElement+' has '+b.rigidDeficit+' unrestrained or weakly restrained rigid motion(s). Check supports.')
 if(m.mode==='axisym'&&!cells.some(c=>c.t.dim===2))
  flag('warning','model.mode is axisym but no element is planar. The solver ignores this mode and uses global X, Y and Z.')
 for(const {path,key,types} of validate.unusedDefaults(m,cells)){
  const hint=key==='area'&&types.some(t=>['Beam2','BeamT2','Frame2'].includes(t))?' Size beams with width and height or a section.':''
  flag('warning',path+' has no effect on '+types.join(', ')+'.'+hint)
 }
 for(const o of ctx.obstacleFacing||[]){
  const at='Obstacle '+(o.obstacle+1)+' ('+o.group+')'
  if(o.outward&&!o.inward)flag('warning',at+(o.kind==='plane'?' has a normal pointing out of the part. Reverse the normal so it points into the part.':' pushes out of the part. Check that the pin axis lies outside the solid.'))
  else if(o.outward)flag('warning',at+' includes faces turned away from the obstacle. Check the selected faces.')
  else if(!o.inward)flag('warning',at+' acts tangent to the selected faces. Check the obstacle direction.')
 }
 if(m.contact&&ctx.nonlinear)flag('error','Hard contact requires linear elastic elements.')
 if(m.modal){
  const solve=typeof module!=='undefined'?require('../solver/modes'):globalThis.solveModes
  try{solve.validate(ctx)}catch(e){flag('error',e.message)}
 }
 // Loads are applied once at their input amplitudes. Contact, eigenstrain,
 // prescribed motion and time factors are excluded from this wrench.
 const force=[0,0,0],moment=[0,0,0],axisym=cells[0].mode===3
 expand(f).forEach((v,i)=>{
  const a=cross(X[i],v)
  for(let j=0;j<3;j++){force[j]+=v[j];moment[j]+=a[j]+v[3+j]}
 })
 if(!force.concat(moment).every(Number.isFinite))throw Error('Load resultant overflow.')
 for(const L of loads){
  if(!L.forceN.concat(L.momentNmm).every(Number.isFinite))throw Error('Individual load resultant overflow.')
  if(axisym){L.axialN=L.forceN[1];L.forceN=L.momentNmm=null}
 }
 const restrained=f.reduce((n,v,i)=>n+Number(v!==0&&ctx.fixed[i]!==0),0)
 if(restrained)flag('warning',restrained+' directly restrained coordinates also carry applied loads. These contributions enter the reactions.')
 const overlap=new Set(),seen=new Set()
 for(const q of m.loads||[])if(q.kind!=='nodal')for(const facet of m.groups[q.group]){
  const k=facet.slice().sort((a,b)=>a-b).join(',')
  if(seen.has(k))overlap.add(k)
  seen.add(k)
 }
 if(overlap.size)flag('warning',overlap.size+' facets carry multiple distributed loads. These loads add together.')
 // Shared nodes between facets of a group are expected. Only explicit lists count.
 for(const [i,q] of (m.loads||[]).entries()){
  if(!q.nodes)continue
  const ids=new Set(),repeated=new Set()
  for(const id of q.nodes)(ids.has(id)?repeated:ids).add(id)
  if(repeated.size)flag('warning','Load '+(i+1)+' repeats node '+[...repeated].slice(0,5).map(id=>id+1).join(', ')+
   (repeated.size>5?' and '+(repeated.size-5)+' more':'')+'. Each node receives the load once.')
 }
 let factor=null
 if(study==='Linear static'){
  try{factor=ctx.build(cells.map(c=>c.local.k)).info}
  catch(e){flag('error',e.message)}
 }
 const scope=[
  'Preparation checks connectivity, local element data, constraints and loads. '+
  (m.transient?'Initial displacements and velocities are checked against prescribed motion. ':'')+
  (study==='Linear static'?(['pcg','pcg-mg','pcg-schwarz'].includes(m.solver)?'An iterative operator is prepared. PCG convergence is checked only during Solve.':'A stiffness factorization is attempted.'):'The study is not advanced. Stability, modes and nonlinear convergence remain unchecked.'),
  'Rigid-motion screening covers continuum components with global supports only. Internal mechanisms can remain.',
  'Loads include gravity at input amplitude. Contact, prescribed motion, eigenstrain and history factors are excluded. Moments use the origin.',
  'Quality is sampled at continuum quadrature points. Mesh convergence and physical accuracy remain unchecked.'
 ]
 return {version:1,name:m.name||'Elements case',study,nodes:X.length,elements:cells.length,dofs:n,free:count,bodies,
  quality:q,factor,forceN:axisym?null:force,momentNmm:axisym?null:moment,axialN:axisym?force[1]:null,
  patches:ctx.patches,loads,issues,scope}
}
if(typeof module!=='undefined'){
 module.exports=inspect
 if(require.main===module){
  try{
   const m=JSON.parse(require('node:fs').readFileSync(process.argv[2],'utf8'))
   const report=require('../mechanics/elements').inspect(m)
   console.log(JSON.stringify(report,null,2))
   if(report.issues.some(q=>q.severity==='error'))process.exitCode=1
  }catch(e){console.error(e.message);process.exitCode=1}
 }
}else globalThis.inspectPreparedModel=inspect
})()
