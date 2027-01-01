// Free 3D Tet4 bodies. Units mm, s, N, MPa and tonne.
;(()=>{
'use strict'
const add=(a,b,k=1)=>{for(let j=0;j<3;j++)a[j]+=k*b[j];return a}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const mul=(a,k)=>[k*a[0],k*a[1],k*a[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const norm=a=>Math.sqrt(dot(a,a))
function cross(a,b,out=[0,0,0]){
 out[0]=a[1]*b[2]-a[2]*b[1]
 out[1]=a[2]*b[0]-a[0]*b[2]
 out[2]=a[0]*b[1]-a[1]*b[0]
 return out
}
const cof=([a,b,c])=>[cross(b,c),cross(c,a),cross(a,b)]
function square(A){
 let sum=0
 for(let i=0;i<A.length;i++)sum+=dot(A[i],A[i])
 return sum
}
const zero=()=>[0,0,0]
const finite=Number.isFinite
const vector=a=>Array.isArray(a)&&a.length===3&&finite(a[0])&&finite(a[1])&&finite(a[2])
function check(ok,msg){if(!ok)throw Error('Impact study · '+msg)}
function fields(obj,allowed){
 check(obj&&typeof obj==='object'&&!Array.isArray(obj),'Expected an object.')
 for(const key of Object.keys(obj))check(allowed.includes(key),'Unsupported field '+key)
}
const crowd=8
const sides=[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]
const key=a=>a.slice().sort((i,j)=>i-j).join(',')
function blocks(twoStrikers){
 const nodes=[],elements=[],velocity=[],groups={Target:[],Striker:[],Crown:[]}
 function block(nx,ny,x,y,z,v,bottom='Striker',top='Crown'){
  const id=(i,j,k)=>base+i+(nx+1)*(j+k*(ny+1)),base=nodes.length
  for(let k=0;k<=1;k++)for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
   nodes.push([x+2*i,y+2*j,z+2*k]); velocity.push([...v])
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
   const a=id(i,j,0),b=id(i+1,j,0),c=id(i+1,j+1,0),d=id(i,j+1,0)
   const e=id(i,j,1),f=id(i+1,j,1),g=id(i+1,j+1,1),h=id(i,j+1,1)
   for(const pair of [[b,c],[c,d],[d,h],[h,e],[e,f],[f,b]])
    elements.push({type:'Tet4',nodes:[a,...pair,g]})
   if(z)groups[bottom].push([a,c,b],[a,d,c])
   groups[z?top:'Target'].push([e,f,g],[e,g,h])
  }
 }
 block(5,2,0,0,0,zero())
 if(twoStrikers){
  groups.Second=[];groups.SecondCrown=[]
  block(1,1,2,1,2.1,[-5500,0,-1400])
  block(1,1,6,1,2.1,[4500,0,-1400],'Second','SecondCrown')
 }else block(1,1,2.5,1,2.1,[18000,0,-1400])
 const contact=twoStrikers?{pairs:[
  {master:'Target',slave:'Striker',penalty:25,friction:.25},
  {master:'Target',slave:'Second',penalty:18,friction:.1}
 ]}:{master:'Target',slave:'Striker',penalty:25,friction:0}
 return {model:{name:twoStrikers?'Twin impact':'Oblique impact',notes:'Free Tet4 blocks. Run with the impact study velocity and surface settings.',
  type:'Tet4',mode:'solid',steps:{factors:[1]},props:{E:5,nu:.25,rho:1e-9,hyperelastic:true},nodes,elements,groups,supports:[],loads:[]},
  options:{...contact,velocity,duration:.00022,maxDt:.000005,pauseAfter:0}}
}
const example=()=>blocks(false),multi=()=>blocks(true)
function mixed(){
 const study=multi(),{model}=study
 model.name='Mixed-material twin impact'
 model.materials={
  Target:{E:5,nu:.25,rho:1e-9},
  Striker:{E:9,nu:.3,rho:1.5e-9},
  Second:{E:3,nu:.2,rho:.8e-9}
 }
 // Each cube is split into six Tet4s, with the two strikers appended last.
 const end=model.elements.length
 model.elements.forEach((e,i)=>{e.material=i<end-12?'Target':i<end-6?'Striker':'Second'})
 return study
}
function neo(props){
 fields(props,['E','nu','rho','hyperelastic'])
 const {E,nu,rho}=props
 check(props.hyperelastic===true&&[E,nu,rho].every(finite)&&E>0&&nu>=0&&nu<.5&&rho>0,'Require neo-Hookean E, 0 ≤ nu < 0.5 and positive rho.')
 const mu=E/(2*(1+nu)),lambda=2*mu*nu/(1-2*nu)
 check(mu>0&&finite(lambda),'Invalid neo-Hookean moduli.')
 return {E,nu,rho,mu,lambda}
}
function prepare(model,options){
 fields(model,['name','notes','type','mode','nodes','elements','props','materials','groups','supports','loads','steps'])
 if(model.steps!==undefined)check(JSON.stringify(model.steps)==='{"factors":[1]}','Only constant unit loading is supported.')
 const pairFields=['master','slave','penalty','friction']
 fields(options,[...pairFields,'pairs','velocity','duration','maxDt','pauseAfter','restart'])
 const {nodes:X,elements,props,groups={},supports=[],loads=[]}=model
 const {duration,maxDt,velocity,master,slave,penalty,friction=0}=options
 const listed=options.pairs!==undefined
 check(!listed||!pairFields.some(k=>options[k]!==undefined),'Choose pairs or top-level contact settings.')
 const specs=listed?options.pairs:master!==undefined||slave!==undefined||penalty!==undefined||friction!==0?
  [{master,slave,penalty,friction}]:[]
 check(Array.isArray(specs)&&(!listed||specs.length>0)&&specs.length<=32,'Require 1 to 32 contact pairs.')
 const sliding=Array.from(specs,pair=>{
  fields(pair,pairFields)
  const {friction=0}=pair
  check(finite(friction)&&friction>=0&&friction<=2,'Require friction between 0 and 2.')
  return friction>0
 }).some(Boolean)
 check([duration,maxDt].every(x=>finite(x)&&x>0),'Expected positive duration and maxDt.')
 check(Array.isArray(supports)&&!supports.length&&Array.isArray(loads),'Only free bodies with optional pressure loads.')
 check(Array.isArray(X)&&X.length>=4&&X.length<=12000&&Array.from(X).every(vector),'Invalid nodes.')
 check(Array.isArray(velocity)&&velocity.length===X.length&&Array.from(velocity).every(vector),'Supply one velocity vector per node.')
 check(Array.isArray(elements)&&elements.length&&elements.length<=10000,'Invalid element count.')
 const base=neo(props),materials=new Map()
 if(model.materials!==undefined){
  const table=model.materials
  check(table&&typeof table==='object'&&!Array.isArray(table),'Expected a material dictionary.')
  for(const [name,p] of Object.entries(table)){
   check(name.trim().length>0,'Expected a nonempty material name.')
   fields(p,['E','nu','rho','hyperelastic'])
   materials.set(name,neo({hyperelastic:true,...p}))
  }
 }
 const mass=X.map(()=>0),boundary=new Map(),unique=new Set(),opposite=new Map()
 // Connected Tet4s belong to one body even across material boundaries.
 const parent=X.map((_,i)=>i)
 function body(i){
  while(parent[i]!==i)i=parent[i]=parent[parent[i]]
  return i
 }
 let h=Infinity
 const cells=Array.from(elements,e=>{
  fields(e,['type','nodes','material'])
  const material='material' in e?materials.get(e.material):base
  check(material,'Unknown Tet4 material.')
  const {rho}=material
  const ids=e.nodes
  check(e.type==='Tet4'&&Array.isArray(ids)&&ids.length===4&&Array.from(ids).every(i=>Number.isInteger(i)&&X[i]),'Require Tet4 connectivity.')
  check(!unique.has(key(ids)),'Duplicate Tet4.')
  unique.add(key(ids))
  const root=body(ids[0])
  for(const i of ids)parent[body(i)]=root
  const D=ids.slice(1).map(i=>sub(X[i],X[ids[0]])),C=cof(D),det=dot(D[0],C[0])
  check(det>0&&finite(det),'Invalid reference Jacobian.')
  const vol=det/6,g=C.map(r=>mul(r,1/det))
  g.unshift(mul(g.reduce((a,b)=>add(a,b),zero()),-1))
  for(const r of g)h=Math.min(h,1/norm(r))
  for(const i of ids)mass[i]+=rho*vol/4
  for(const side of sides){
   const face=side.map(i=>ids[i]),k=key(face),prior=boundary.get(k)
   if(prior!==undefined)check(prior&&prior[(prior.indexOf(face[0])+1)%3]===face[2],'Nonmanifold or overlapping tetrahedra.')
   boundary.set(k,prior?null:face)
   if(sliding)opposite.set(face,ids.find(i=>!face.includes(i)))
  }
  return {ids,g,vol,material,bound:4*square(g)/rho}
 })
 check(mass.every(m=>m>0&&finite(m)),'Invalid lumped mass or unused node.')
 function surface(group){
  const a=groups[group],seen=new Set()
  check(typeof group==='string'&&Array.isArray(a)&&a.length,'Missing surface '+group)
  return Array.from(a,face=>{
   check(Array.isArray(face)&&face.length===3&&face.every(Number.isInteger)&&boundary.get(key(face))&&!seen.has(key(face)),'Require distinct exterior triangles in '+group)
   seen.add(key(face))
   return boundary.get(key(face))
  })
 }
 const pressure=Array.from(loads,l=>{
  fields(l,['kind','group','value'])
  check(l.kind==='pressure'&&finite(l.value),'Require constant pressure loads.')
  return {faces:surface(l.group),p:l.value}
 })
 let contactBound=0,queries=0,pointCount=0,crowded=false
 const contacts=[]
 for(const {master,slave,penalty,friction=0} of specs){
  check(finite(penalty)&&penalty>0,'Require positive contact penalty.')
  const faces=surface(master),slaveFaces=surface(slave),points=[...new Set(slaveFaces.flat())]
  // Estimated cost of refitting the hierarchy and one descent per slave node.
  queries+=Math.min(faces.length*points.length,faces.length+points.length*(8+2*Math.ceil(Math.log2(faces.length+1))))
  check(queries<=1e7,'Contact search exceeds step budget.')
  pointCount+=points.length
  const target=new Set(faces.flat())
  check(points.every(i=>!target.has(i)),'Contact surfaces must be disjoint.')
  const targetBodies=new Set(faces.map(face=>body(face[0])))
  check(points.every(i=>!targetBodies.has(body(i))),'Self-contact is unsupported. Select separate bodies.')
  const masterFaces=new Set(faces),slaveNodes=new Set(points)
  for(const prior of contacts){
   check(!points.some(i=>prior.slaveNodes.has(i))||!faces.some(f=>prior.masterFaces.has(f)),
    'Duplicate slave node and master triangle across contact pairs.')
   check(!slaveFaces.some(f=>prior.masterFaces.has(f))||!prior.slaveFaces.some(f=>masterFaces.has(f)),
    'Reciprocal contact pairs would count the same interface twice.')
  }
  const inv=ids=>Math.max(...ids.map(i=>1/mass[i]))
  // Larger surfaces assume limited crowding per master node. Active
  // contacts then raise the bound wherever more nodes actually meet.
  if(points.length>crowd)crowded=true
  contactBound+=penalty*(inv(points)+Math.min(points.length,crowd)*inv([...target]))
  contacts.push({faces,points,penalty,friction,masterFaces,slaveFaces,slaveNodes,previous:new Map()})
 }
 return {X,mass,cells,pressure,contacts,h,contactBound,crowded,opposite,queries,pointCount,sliding}
}
function triangle(ids){
 return {ids,A:null,u:zero(),v:zero(),n:zero(),area2:0}
}
function updateTriangle(x,tri){
 const {ids,u,v,n}=tri,A=tri.A=x[ids[0]],B=x[ids[1]],C=x[ids[2]]
 for(let j=0;j<3;j++){u[j]=B[j]-A[j];v[j]=C[j]-A[j]}
 const area2=tri.area2=norm(cross(u,v,n))
 check(area2>0&&finite(area2),'Collapsed boundary triangle.')
 const scale=1/area2
 for(let j=0;j<3;j++)n[j]*=scale
}
// Select a single orthogonal projection, including on a shared edge.
function project(p,tris){
 let best=null,distance=0,wa,wb,wc
 const w=zero(),tmp=zero()
 for(const tri of tris){
  const {A,u,v,n,area2}=tri
  w[0]=p[0]-A[0];w[1]=p[1]-A[1];w[2]=p[2]-A[2]
  const gap=dot(w,n)
  if(best&&Math.abs(gap)>=Math.abs(distance))continue
  const b=dot(cross(w,v,tmp),n)/area2,c=dot(cross(u,w,tmp),n)/area2,a=1-b-c
  if(Math.min(a,b,c)>=-1e-12){best=tri;distance=gap;wa=a;wb=b;wc=c}
 }
 return best&&distance<0?{gap:distance,n:best.n,ids:best.ids,weights:[wa,wb,wc]}:null
}
// Bounding-volume hierarchy over master triangles. The split is fixed on the
// reference mesh and bounds are refitted after every drift. A projection inside
// a triangle lies in its box and in its normal prism, so pruning is exact.
function hierarchy(x,tris){
 const order=tris.map((_,i)=>i),center=tris.map(({ids})=>[0,1,2].map(j=>(x[ids[0]][j]+x[ids[1]][j]+x[ids[2]][j])/3))
 const tree=[]
 function build(lo,hi){
  const at=tree.length,node={lo,hi,left:-1,right:-1,box:new Float64Array(6),axis:zero(),spread:0}
  tree.push(node)
  if(hi-lo<=4)return at
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
  for(let i=lo;i<hi;i++)for(let j=0;j<3;j++){
   const c=center[order[i]][j]
   min[j]=Math.min(min[j],c);max[j]=Math.max(max[j],c)
  }
  const span=sub(max,min),axis=span.indexOf(Math.max(...span))
  const part=order.slice(lo,hi).sort((a,b)=>center[a][axis]-center[b][axis]||a-b)
  for(let i=lo;i<hi;i++)order[i]=part[i-lo]
  const mid=(lo+hi)>>1
  node.left=build(lo,mid);node.right=build(mid,hi)
  return at
 }
 build(0,tris.length)
 const chord=(a,b)=>Math.sqrt((a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2)
 function refit(){
  for(let t=tree.length-1;t>=0;t--){
   const node=tree[t],{lo,hi,left,right,box,axis}=node
   axis[0]=axis[1]=axis[2]=0
   if(left>=0){
    const a=tree[left].box,b=tree[right].box
    for(let j=0;j<3;j++){box[j]=Math.min(a[j],b[j]);box[j+3]=Math.max(a[j+3],b[j+3])}
    add(add(axis,tree[left].axis),tree[right].axis)
   }else{
    box[0]=box[1]=box[2]=Infinity;box[3]=box[4]=box[5]=-Infinity
    for(let i=lo;i<hi;i++){
     const {ids,n}=tris[order[i]]
     add(axis,n)
     for(const id of ids)for(let j=0;j<3;j++){
      const v=x[id][j]
      if(v<box[j])box[j]=v
      if(v>box[j+3])box[j+3]=v
     }
    }
    let scale=0
    for(let j=0;j<6;j++)scale=Math.max(scale,Math.abs(box[j]))
    const pad=1e-9*(box[3]-box[0]+box[4]-box[1]+box[5]-box[2])+1e-12*scale
    for(let j=0;j<3;j++){box[j]-=pad;box[j+3]+=pad}
   }
   // spread bounds the chord between axis and every normal below.
   const size=norm(axis)
   node.spread=0
   if(size<1e-6){node.spread=Infinity;continue}
   for(let j=0;j<3;j++)axis[j]/=size
   if(left>=0)node.spread=Math.max(tree[left].spread+chord(axis,tree[left].axis),tree[right].spread+chord(axis,tree[right].axis))
   else for(let i=lo;i<hi;i++)node.spread=Math.max(node.spread,chord(axis,tris[order[i]].n))
  }
 }
 const reach=(box,p)=>{
  let s=0
  for(let j=0;j<3;j++){
   const d=p[j]<box[j]?box[j]-p[j]:p[j]>box[j+3]?p[j]-box[j+3]:0
   s+=d*d
  }
  return s
 }
 function outside({box,axis,spread},p){
  if(!(spread<.5))return false
  const hx=.5*(box[3]-box[0]),hy=.5*(box[4]-box[1]),hz=.5*(box[5]-box[2])
  const a=p[0]-box[0]-hx,b=p[1]-box[1]-hy,c=p[2]-box[2]-hz
  const along=axis[0]*a+axis[1]*b+axis[2]*c,all=a*a+b*b+c*c
  const room=Math.sqrt(hx*hx+hy*hy+hz*hz)+2*(spread+1e-9)*Math.sqrt(all)
  return all-along*along>room*room
 }
 const stack=new Int32Array(128),w=zero(),tmp=zero()
 // Same choice as project(), including the earliest triangle on ties.
 function find(p){
  let best=-1,distance=0,limit=Infinity,wa,wb,wc,top=0
  stack[top++]=0
  while(top){
   const node=tree[stack[--top]],{lo,hi,left,right}=node
   if(reach(node.box,p)>limit||outside(node,p))continue
   if(left>=0){
    const first=reach(tree[left].box,p)<=reach(tree[right].box,p)
    stack[top++]=first?right:left;stack[top++]=first?left:right
    continue
   }
   for(let i=lo;i<hi;i++){
    const index=order[i],{A,u,v,n,area2}=tris[index]
    w[0]=p[0]-A[0];w[1]=p[1]-A[1];w[2]=p[2]-A[2]
    const gap=dot(w,n),size=Math.abs(gap)
    if(best>=0&&(size>Math.abs(distance)||size===Math.abs(distance)&&index>best))continue
    const b=dot(cross(w,v,tmp),n)/area2,c=dot(cross(u,w,tmp),n)/area2,a=1-b-c
    if(Math.min(a,b,c)>=-1e-12){best=index;distance=gap;limit=gap*gap*(1+1e-12);wa=a;wb=b;wc=c}
   }
  }
  return best>=0&&distance<0?{gap:distance,n:tris[best].n,ids:tris[best].ids,weights:[wa,wb,wc]}:null
 }
 return {refit,find}
}
// Apply the tangential reaction at the slave point. Applying it at the
// projected point instead would introduce a penetration-dependent torque.
function tangentPair(x,mass,i,{ids,n},opposite,force){
 const nodes=[...ids,opposite],origin=x[ids[0]]
 const D=nodes.slice(1).map(j=>sub(x[j],origin)),C=cof(D),det=dot(C[0],D[0])
 const weights=C.map(row=>dot(row,sub(x[i],origin))/det)
 weights.unshift(1-weights[0]-weights[1]-weights[2])
 const inverse=weights.reduce((a,b,j)=>a+b*b/mass[nodes[j]],1/mass[i])
 check(!nodes.includes(i)&&finite(inverse)&&inverse>0,'Invalid friction contact pair.')
 return {i,n,force,nodes,weights,inverse}
}
// Stable across JSON object key ordering. Keep the exact input revision.
function canonical(o){
 return JSON.stringify(o,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
  Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
}
// Accidental damage detection only. A checksum is not authentication.
function checksum(payload){
 const text=canonical(payload)
 let value=2166136261
 for(let j=0;j<text.length;j++)value=Math.imul(value^text.charCodeAt(j),16777619)
 return value>>>0
}
function run(model,options,rt,sampleField){
 const {X,mass,cells,pressure,contacts,h,contactBound,crowded,opposite,queries,pointCount,sliding}=prepare(model,options)
 const {duration,maxDt}=options
 const {pauseAfter=0,restart,...inputs}=options
 check(Number.isInteger(pauseAfter)&&pauseAfter>=0&&pauseAfter<=20000,'pauseAfter must be an absolute step from 0 to 20000.')
 const revision=()=>canonical([model,inputs,rt?'blood':'js'])
 const x=X.map(a=>a.slice()),v=options.velocity.map(a=>a.slice())
 const input=new Float64Array(11),output=new Float64Array(91)
 // Only pressure work needs both the old and new force fields. The first
 // half kick consumes the previous acceleration and contact normals.
 const f=x.map(zero),F=[zero(),zero(),zero()],C=[zero(),zero(),zero()]
 const pressureTri=triangle(null),masters=new Map()
 for(const pair of contacts)pair.tris=pair.faces.map(ids=>{
  if(!masters.has(ids))masters.set(ids,triangle(ids))
  return masters.get(ids)
 })
 for(const pair of contacts)if(pair.tris.length>16)pair.search=hierarchy(x,pair.tris)
 const load=crowded?new Float64Array(x.length):null
 let external=x.map(zero),priorExternal=pressure.length?x.map(zero):null
 let minJ=1,facetChanges=0
 function evaluate(){
  let elastic=0,contact=0,normal=0,depth=0,bound=0
  if(pressure.length){
   const temp=external;external=priorExternal;priorExternal=temp
   for(const r of external)r[0]=r[1]=r[2]=0
  }
  for(const r of f)r[0]=r[1]=r[2]=0
  for(const {ids,g,vol,bound:scale,material:{mu,lambda,E,nu}} of cells){
   const origin=x[ids[0]]
   for(let j=0;j<3;j++){
    const row=F[j],d1=x[ids[1]][j]-origin[j],d2=x[ids[2]][j]-origin[j],d3=x[ids[3]][j]-origin[j]
    for(let k=0;k<3;k++)row[k]=0+d1*g[1][k]+d2*g[2][k]+d3*g[3][k]
   }
   cross(F[1],F[2],C[0]);cross(F[2],F[0],C[1]);cross(F[0],F[1],C[2])
   const J=dot(F[0],C[0])
   check(J>0&&finite(J),'Element inverted or nonfinite. Reduce step, load or impact speed.')
   minJ=Math.min(minJ,J)
   const l=Math.log(J),q=lambda*l-mu
   bound=Math.max(bound,scale*(mu+(lambda+Math.abs(q))*square(C)/(J*J)))
   const P=F
   if(rt){
    input[0]=E;input[1]=nu
    for(let j=0;j<3;j++)for(let k=0;k<3;k++)input[2+3*j+k]=F[j][k]
    rt.call('gfem_neo',input,output)
    elastic+=vol*output[0]
    for(let j=0;j<3;j++)for(let k=0;k<3;k++)P[j][k]=output[1+3*j+k]
   }else{
    elastic+=vol*(mu*(.5*(square(F)-3)-l)+.5*lambda*l*l)
    const factor=q/J
    for(let j=0;j<3;j++)for(let k=0;k<3;k++)P[j][k]=mu*F[j][k]+factor*C[j][k]
   }
   for(let a=0;a<4;a++){
    const force=f[ids[a]],gradient=g[a]
    force[0]-=vol*dot(P[0],gradient)
    force[1]-=vol*dot(P[1],gradient)
    force[2]-=vol*dot(P[2],gradient)
   }
  }
  for(const {faces:loaded,p} of pressure)for(const ids of loaded){
   pressureTri.ids=ids
   updateTriangle(x,pressureTri)
   const {n,area2}=pressureTri
   for(const i of ids)add(external[i],n,-p*area2/6)
  }
  const pairs=[],readings=[]
  for(const tri of masters.values())updateTriangle(x,tri)
  let active=0
  if(load)load.fill(0)
  for(const {tris,search,points,previous,penalty,friction} of contacts){
   const reading={normal:0,depth:0}
   search?.refit()
   for(const i of points){
    const hit=search?search.find(x[i]):project(x[i],tris)
    if(!hit){previous.delete(i);continue}
    const {gap,n,ids,weights}=hit
    if(load){
     // Each contact adds k (gᵀ M⁻¹ g) to the nodes it touches. The largest
     // nodal sum bounds the squared frequency of the contact stiffness.
     let rate=1/mass[i]
     for(let j=0;j<3;j++)rate+=weights[j]*weights[j]/mass[ids[j]]
     rate*=penalty
     active=Math.max(active,load[i]+=rate)
     for(let j=0;j<3;j++)active=Math.max(active,load[ids[j]]+=rate)
    }
    if(previous.has(i)&&previous.get(i)!==ids)facetChanges++
    previous.set(i,ids)
    const force=-penalty*gap
    reading.depth=Math.max(reading.depth,-gap)
    reading.normal+=force; contact-=.5*gap*force
    add(f[i],n,force)
    for(let j=0;j<3;j++)add(f[ids[j]],n,-weights[j]*force)
    if(friction)pairs.push({...tangentPair(x,mass,i,hit,opposite.get(ids),force),friction})
   }
   readings.push(reading)
   normal+=reading.normal
   depth=Math.max(depth,reading.depth)
  }
  check(depth<.25*h,'Excessive penetration. Increase penalty or reduce impact speed.')
  for(let i=0;i<f.length;i++){
   const a=add(f[i],external[i]),inv=1/mass[i]
   for(let j=0;j<3;j++)a[j]*=inv
   check(vector(a),'Nonfinite mechanical state.')
  }
  check(finite(elastic+contact+normal+bound),'Nonfinite mechanical state.')
  return {elastic,contact,normal,depth,external,acc:f,pairs,readings,limit:.7/Math.sqrt(bound+Math.max(contactBound,active))}
 }
 function totals(){
  let kinetic=0
  const linear=zero(),angular=zero()
  for(let i=0;i<x.length;i++){
   kinetic+=.5*mass[i]*dot(v[i],v[i])
   add(linear,v[i],mass[i]);add(angular,cross(x[i],v[i]),mass[i])
  }
  return {linear,angular,kinetic}
 }
 let state=evaluate(),compensation=0,t=0,steps=0,minDt=Infinity,work=0,impulse=0
 let frictionLoss=0,frictionImpulse=0
 function slide(half){
  for(const {i,n,force,nodes,weights,inverse,friction} of state.pairs){
   const relative=v[i].slice()
   nodes.forEach((j,k)=>add(relative,v[j],-weights[k]))
   const tangent=add(relative,n,-dot(relative,n)),speed=norm(tangent)
   if(!speed)continue
   const magnitude=Math.min(friction*force*half,speed/inverse)
   const impulse=mul(tangent,magnitude/speed)
   add(v[i],impulse,-1/mass[i])
   nodes.forEach((j,k)=>add(v[j],impulse,weights[k]/mass[j]))
   frictionLoss+=magnitude*(speed-.5*inverse*magnitude)
   frictionImpulse+=magnitude
  }
 }
 const initial=totals(),energy=initial.kinetic+state.elastic+state.contact
 let peakForce=0,peakPenetration=0,maxEnergyError=0,momentumError=0,angularError=0
 const curves={},linear=initial.linear.slice(),angular=initial.angular.slice()
 function emit(){
  const end=pauseAfter>0&&steps===pauseAfter?t:duration
  sampleField?.(t,end,()=>({U:x.map((a,i)=>sub(a,X[i]))}))
 }
 function sample(){
  if(steps||restart===undefined)emit()
  const a=totals(),total=a.kinetic+state.elastic+state.contact
  const residual=total-energy-work+frictionLoss
  peakForce=Math.max(peakForce,state.normal)
  peakPenetration=Math.max(peakPenetration,state.depth)
  momentumError=Math.max(momentumError,norm(sub(a.linear,linear)))
  angularError=Math.max(angularError,norm(sub(a.angular,angular)))
  maxEnergyError=Math.max(maxEnergyError,Math.abs(residual)/Math.max(Math.abs(energy),Math.abs(work),1e-14))
  check([total,work,impulse,frictionLoss,frictionImpulse,maxEnergyError,momentumError,angularError].every(finite),'Nonfinite balance.')
  const point=(name,y)=>(curves[name]??=[]).push([t,y])
  point('Normal contact · N',state.normal)
  point('Penetration · mm',state.depth)
  point('Kinetic energy · N mm',a.kinetic)
  point('Elastic energy · N mm',state.elastic)
  point('Penalty energy · N mm',state.contact)
  point('Energy residual · N mm',residual)
  if(pressure.length)point('Pressure work · N mm',work)
  if(sliding)point('Friction loss · N mm',frictionLoss)
  if(options.pairs)state.readings.forEach(({normal,depth},index)=>{
   point('Pair '+(index+1)+' normal · N',normal)
   point('Pair '+(index+1)+' penetration · mm',depth)
  })
 }
 sample()
 const cap=Math.min(20000,Math.floor(1e7/(cells.length+queries+pressure.reduce((a,l)=>a+l.faces.length,0))))
 check(duration/Math.min(maxDt,state.limit)<=cap,'Requested run exceeds step budget.')
 if(restart!==undefined){
  check(restart&&restart.version===1,'Unsupported checkpoint version.')
  const {checksum:expected,...saved}=restart
  check(saved.revision===revision(),'Checkpoint revision differs. Restore the original inputs and solver backend.')
  check(checksum(saved)===expected,'Checkpoint checksum mismatch.')
  const valid=(ok)=>check(ok,'Invalid impact checkpoint.')
  valid(Number.isInteger(saved.steps)&&saved.steps>0&&saved.steps<cap&&finite(saved.t)&&saved.t>0&&saved.t<duration)
  check(!pauseAfter||pauseAfter>saved.steps,'pauseAfter must exceed the checkpoint step.')
  valid([saved.x,saved.v].every(a=>Array.isArray(a)&&a.length===X.length&&Array.from(a).every(vector)))
  valid(vector(saved.linear)&&vector(saved.angular)&&finite(saved.work)&&finite(saved.compensation))
  valid(Math.abs(saved.compensation)<=Number.EPSILON*saved.t&&saved.minDt>0&&saved.minDt<=maxDt&&saved.minJ>0&&saved.minJ<=1)
  valid(Number.isSafeInteger(saved.facetChanges)&&saved.facetChanges>=0&&saved.facetChanges<=pointCount*saved.steps)
  valid(['impulse','frictionLoss','frictionImpulse','peakForce','peakPenetration','maxEnergyError','momentumError','angularError']
   .every(k=>finite(saved[k])&&saved[k]>=0))
  for(let i=0;i<x.length;i++){x[i]=saved.x[i].slice();v[i]=saved.v[i].slice()}
  linear.splice(0,3,...saved.linear);angular.splice(0,3,...saved.angular)
  ;({steps,t,compensation,minDt,minJ,facetChanges,work,impulse,frictionImpulse,frictionLoss,
    peakForce,peakPenetration,maxEnergyError,momentumError,angularError}=saved)
  // Regenerate the current active set and acceleration. No other contact memory
  // is needed because sliding uses instantaneous pairs at complete steps.
  for(const pair of contacts)pair.previous.clear()
  state=evaluate()
  const times=saved.curves?.['Normal contact · N']
  valid(Array.isArray(times)&&times.length===steps+1)
  for(const name of Object.keys(curves)){
   const series=saved.curves[name]
   valid(Array.isArray(series)&&series.length===steps+1)
   for(let i=0;i<=steps;i++){
    const row=series[i]
    valid(Array.isArray(row)&&row.length===2&&row.every(finite)&&row[0]===times[i][0]&&
      (i?row[0]>series[i-1][0]:row[0]===0&&row[1]===curves[name][0][1]))
   }
   valid(series[steps][0]===t)
   curves[name]=series.slice(0,steps).map(row=>row.slice())
  }
  sample()
  for(const name of Object.keys(curves))valid(curves[name][steps][1]===saved.curves[name][steps][1])
 }
 while(t<duration&&(!pauseAfter||steps<pauseAfter)){
  let dt=Math.min(maxDt,state.limit,duration-t)
  for(let i=0;i<x.length;i++){
   const speed=norm(v[i]),acc=norm(state.acc[i])
   dt=Math.min(dt,.05*h/speed,Math.sqrt(.1*h/acc))
  }
  check(steps<cap&&dt>0&&t+dt>t,'Step budget exhausted or clock stalled.')
  minDt=Math.min(minDt,dt)
  const before=state
  function kick(){
   for(let i=0;i<v.length;i++){
    add(v[i],state.acc[i],.5*dt)
    if(!pressure.length)continue
    add(linear,state.external[i],.5*dt)
    add(angular,cross(x[i],state.external[i]),.5*dt)
   }
  }
  slide(.5*dt)
  kick()
  for(let i=0;i<x.length;i++)add(x[i],v[i],dt)
  state=evaluate()
  if(pressure.length)for(let i=0;i<x.length;i++)work+=.5*dt*(dot(v[i],before.external[i])+dot(v[i],state.external[i]))
  kick()
  slide(.5*dt)
  impulse+=.5*dt*(before.normal+state.normal)
  const inc=dt-compensation,end=t+inc
  compensation=(end-t)-inc
  t=dt===duration-t||duration-end<=4*Number.EPSILON*duration?duration:end
  steps++
  sample()
 }
 const paused=t<duration
 const result={abscissa:'Time · s',U:x.map((a,i)=>sub(a,X[i])),V:v,curves,
  summary:{peakForce,peakPenetration,impulse,frictionImpulse,frictionLoss,pressureWork:work,facetChanges,minJ,maxEnergyError,momentumError,angularError,steps,minDt,elapsed:t,paused}}
 if(paused){
  check(steps<cap,'Step budget exhausted before checkpoint.')
  const payload={version:1,revision:revision(),x,v,linear,angular,t,steps,compensation,minDt,minJ,facetChanges,work,impulse,
   frictionImpulse,frictionLoss,peakForce,peakPenetration,maxEnergyError,momentumError,angularError,curves}
  result.checkpoint={...payload,checksum:checksum(payload)}
 }
 return result
}
const api={example,multi,mixed,run}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMImpact=api
})()
