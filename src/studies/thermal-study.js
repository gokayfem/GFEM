// Isotropic 3D conduction on Elements meshes. Geometry in mm, time in s.
// Thermal matrices carry W/K and J/K. Interface data are documented in THERMAL-STUDY.md.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const lib=node?require('../mechanics/elements'):globalThis.ElementLibrary
const zeros=n=>new Float64Array(n)
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0)
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const finite=Number.isFinite
const positive=x=>finite(x)&&x>0
const temp=x=>finite(x)&&x>=-273.15
// Allow only floating-point roundoff at absolute zero in computed values.
// User-supplied temperatures still pass the strict check above.
const roundedTemperature=x=>x< -273.15&&x>=-273.15-32*Number.EPSILON*273.15?-273.15:x
function check(ok,message){if(!ok)throw Error('Thermal: '+message)}
function fields(o,allowed,path){
 check(o&&typeof o==='object'&&!Array.isArray(o),path+' must be an object.')
 for(const key of Object.keys(o))check(allowed.includes(key),path+'.'+key+' is unsupported.')
}
function property(v,key){
 if(positive(v))return ()=>v
 check(Array.isArray(v)&&v.length>=2&&v.length<=256,key+' must be positive or a table of 2–256 [°C, value] pairs.')
 for(let i=0;i<v.length;i++){
  const a=v[i]
  check(Array.isArray(a)&&a.length===2&&temp(a[0])&&positive(a[1])&&(!i||a[0]>v[i-1][0]),key+' requires increasing temperatures and positive values.')
 }
 // End values are held outside the tabulated range.
 return x=>{
  for(let i=1;i<v.length;i++)if(x<=v[i][0]){
   const [a,u]=v[i-1],[b,w]=v[i]
   return u+(w-u)*Math.max(0,(x-a)/(b-a))
  }
  return v.at(-1)[1]
 }
}
// Mean heat capacity over a step for the cell-average enthalpy change.
function capacity(cp,table,a,b){
 if(!Array.isArray(table)||a===b)return cp(b)
 if(a>b)[a,b]=[b,a]
 let x=a,y=cp(a),integral=0
 for(const [t,v] of table)if(t>a&&t<b){
  integral+=(t-x)*(y+v)/2
  x=t;y=v
 }
 return (integral+(b-x)*(y+cp(b))/2)/(b-a)
}
const rules=new Map()
function rule(t){
 if(!rules.has(t))rules.set(t,t.quad.map(([r,s,z,w])=>[w,t.eval(r,s,z)]))
 return rules.get(t)
}
function geometry(X,h,t,cell,meansOnly=false){
 const n=h.length,A=cell&&!meansOnly?zeros(n*n):null,M=meansOnly?null:zeros(n*n),integral=zeros(n)
 const coords=h.map(i=>X[i].map((x,j)=>x-X[h[0]][j]))
 let measure=0
 for(const [weight,shape] of rule(t)){
  const J=seq(t.dim,d=>seq(3,j=>coords.reduce((a,p,i)=>a+p[j]*shape[i][1+d],0)))
  const normal=cross(J[0],J[1])
  const det=cell?dot(normal,J[2]):Math.hypot(...normal)
  check(positive(det),'Invalid sampled Jacobian at '+(cell?'element '+(cell.id+1):'boundary '+h.join(','))+'.')
  const w=det*weight
  measure+=w
  if(meansOnly){
   for(let i=0;i<n;i++)integral[i]+=w*shape[i][0]
   continue
  }
  let grad
  if(cell){
   const co=[cross(J[1],J[2]),cross(J[2],J[0]),normal]
   grad=shape.map(a=>seq(3,j=>(a[1]*co[0][j]+a[2]*co[1][j]+a[3]*co[2][j])/det))
  }
  for(let i=0;i<n;i++){
   const wi=w*shape[i][0]
   integral[i]+=wi
   for(let j=0;j<n;j++){
    M[n*i+j]+=wi*shape[j][0]
    if(cell&&j<=i){
     const u=grad[i],v=grad[j]
     A[n*i+j]+=w*(u[0]*v[0]+u[1]*v[1]+u[2]*v[2])
    }
   }
  }
 }
 check(positive(measure),'Invalid area or volume.')
 if(A)for(let i=1;i<n;i++)for(let j=0;j<i;j++)A[n*j+i]=A[n*i+j]
 const mean=T=>{
  let sum=0
  for(let i=0;i<n;i++)sum+=integral[i]*T[h[i]]
  return sum/measure
 }
 return {h,A,M,integral,measure,mean}
}
function lump(g,c){
 const {M,measure,h,integral}=g,n=h.length
 // Positive diagonal scaling preserves total capacity on quadratic cells
 // whose raw row sums may be negative or zero.
 const diag=seq(n,i=>M[i*n+i]),sum=diag.reduce((a,x)=>a+x,0)
 const row=c.t.order===1&&integral.every(positive)
 M.fill(0)
 for(let i=0;i<n;i++)M[i*n+i]=row?integral[i]:measure*diag[i]/sum
}
const keys=['k','cp','rho','alpha']
function solids(m,o,meansOnly=false){
 const top=lib.topology(m)
 if('materials' in o){
  fields(o.materials,Object.keys(m.materials||{}),'materials')
  for(const [name,v] of Object.entries(o.materials))fields(v,keys,'materials.'+name)
 }
 const used=new Set()
 const parts=top.cells.map(c=>{
  check(c.t.dim===3,'Only 3D continuum elements are supported. Check element '+(c.id+1)+'.')
  c.ns.forEach(i=>used.add(i))
  const local=c.e.material!=null&&Object.hasOwn(o.materials||{},c.e.material)?o.materials[c.e.material]:{}
  const p={rho:c.pr.rho,...Object.fromEntries(keys.filter(k=>Object.hasOwn(o,k)).map(k=>[k,o[k]])),...local}
  return {...geometry(top.X,c.ns,c.t,c,meansOnly),c,p}
 })
 check(used.size===top.X.length,'Remove unused nodes.')
 return {parts,top}
}
function prescribed(top,model,o,steps){
 const n=top.X.length,fixed=new Uint32Array(n),faces=[],values=new Map()
 const list=o.boundaries===undefined?[]:o.boundaries
 check(Array.isArray(list)&&list.length<=256,'Supply up to 256 boundaries.')
 let slots=0
 for(const bc of list){
  fields(bc,['group','temperature','flux','h','emissivity','ambient'],'boundary')
  const name=bc.group
  check(typeof name==='string'&&Object.hasOwn(model.groups||{},name)&&model.groups[name].length,'Unknown or empty boundary group '+name+'.')
  const types=['temperature','flux','h','emissivity'].filter(k=>k in bc)
  const kind=types[0],exchange=kind==='h'||kind==='emissivity'
  check(types.length===1&&exchange===('ambient' in bc),'Choose temperature, flux, h with ambient, or emissivity with ambient.')
  if(kind==='h')check(positive(bc.h),'Convection coefficient h must be positive.')
  if(kind==='emissivity')check(positive(bc.emissivity)&&bc.emissivity<=1,'Emissivity must be in (0, 1].')
  const raw=exchange?bc.ambient:bc[kind]
  const valid=kind==='flux'?finite:temp
  const series=Array.isArray(raw)?raw:[raw]
  check(!Array.isArray(raw)||series.length===(steps||1),'Boundary history length must equal the number of solves.')
  check(Array.from(series).every(valid),'Invalid boundary value at '+name+'.')
  const value=i=>series.length===1?series[0]:series[i]
  const seen=new Set()
  for(const ids of model.groups[name]){
   const key=ids.slice().sort((a,b)=>a-b).join(','),side=top.bounds.get(key)
   check(side&&!seen.has(key),'Expected unique exterior facets in '+name+'.')
   seen.add(key)
   if(kind==='temperature'){
    for(const id of ids){
     const prior=values.get(id)
     if(prior)for(let j=0;j<(steps||1);j++)check(prior(j)===value(j),'Conflicting temperatures at node '+id+'.')
     fixed[id]=1;values.set(id,value)
    }
   }else{
    const {inds,nc}=side
    slots+=inds.length**2
    check(slots<=1e6,'Surface matrix budget exceeded.')
    faces.push({...geometry(top.X,inds,lib.quadFace(nc,inds.length)),kind,value,bc})
   }
  }
 }
 return {fixed,faces,values}
}
function components(n,cells){
 const parent=seq(n,i=>i)
 function root(i){while(i!==parent[i])i=parent[i]=parent[parent[i]];return i}
 for(const {h} of cells)for(const i of h)parent[root(i)]=root(h[0])
 return parent.map((_,i)=>root(i))
}
// Clip convex, counterclockwise polygons in a common orthonormal frame.
const det2=(a,b)=>a[0]*b[1]-a[1]*b[0]
const diff=(a,b)=>a.map((x,i)=>x-b[i])
function intersection(a,b){
 let poly=a.poly
 for(let i=0;i<b.poly.length&&poly.length;i++){
  const origin=b.poly[i],edge=diff(b.poly[(i+1)%b.poly.length],origin)
  const next=[]
  let p=poly.at(-1),s=det2(edge,diff(p,origin))
  for(const q of poly){
   const t=det2(edge,diff(q,origin))
   if((s<0)!==(t<0))next.push(p.map((x,j)=>x+s/(s-t)*(q[j]-x)))
   if(t>=0)next.push(q)
   p=q;s=t
  }
  poly=next
 }
 return poly
}
function fan(poly,visit){
 let area=0
 for(let i=1;i+1<poly.length;i++){
  const a=poly[0],b=poly[i],c=poly[i+1]
  const w=Math.abs(det2(diff(b,a),diff(c,a)))/2
  if(w>0)visit?.(a,b,c,w)
  area+=w
 }
 return area
}
function commonRefinement(X,a,b,H,reserve){
 const first=a.facets.values().next().value,origin=X[first[0]]
 const edge=diff(X[first[1]],origin),u=edge.map(v=>v/Math.hypot(...edge)),v=cross(a.normal,u)
 function facet(h){
  const xyz=h.map(id=>diff(X[id],origin))
  const length=Math.max(...xyz.map((x,i)=>Math.hypot(...diff(x,xyz[(i+1)%h.length]))))
  check(xyz.every(x=>Math.abs(dot(x,a.normal))<=1e-10*length),'Nonmatching interface requires coincident planes without a gap.')
  const p=xyz.map(x=>[dot(u,x),dot(v,x)])
  const e=diff(p[1],p[0]),f=diff(p.at(-1),p[0]),jac=det2(e,f)
  if(h.length===4)check(Math.hypot(...diff(diff(p[2],p[3]),e))<=1e-10*length,'Nonmatching Quad4 faces must be affine parallelograms.')
  function trace(x){
   const d=diff(x,p[0]),s=det2(d,f)/jac,t=det2(e,d)/jac
   return h.length===3?[1-s-t,s,t]:[(1-s)*(1-t),s*(1-t),s*t,(1-s)*t]
  }
  const poly=jac>0?p:p.slice().reverse()
  const spans=[0,1].map(i=>p.map(q=>q[i]))
  return {h,poly,trace,area:fan(poly),covered:0,lo:spans.map(r=>Math.min(...r)),hi:spans.map(r=>Math.max(...r))}
 }
 const left=Array.from(a.facets.values(),facet),right=Array.from(b.facets.values(),facet)
 const pairs=[]
 let areaMM2=0
 function overlap(l,r,same){
  if(l.hi.some((x,i)=>x<=r.lo[i]||r.hi[i]<=l.lo[i]))return
  const poly=intersection(l,r),area=fan(poly)
  if(area<=1e-12*Math.min(l.area,r.area))return
  check(!same,'Overlapping facets on one side of a nonmatching interface.')
  l.covered+=area;r.covered+=area;areaMM2+=area
  const h=l.h.concat(r.h),n=h.length
  reserve(n*n)
  const K=zeros(n*n),integral=zeros(n)
  // Six-point degree-four triangle rule integrates products of bilinear traces.
  fan(poly,(x,y,z,w)=>{
   function orbit(t,weight){
    for(const point of [x,y,z]){
     const p=point.map((q,i)=>q+t*((x[i]-q)+(y[i]-q)+(z[i]-q)))
     const N=l.trace(p).concat(r.trace(p).map(q=>-q))
     for(let i=0;i<n;i++){
      const wi=w*weight*N[i]
      integral[i]+=wi
      for(let j=0;j<n;j++)K[i*n+j]+=H*1e-6*wi*N[j]
     }
    }
   }
   orbit(.445948490915965,.223381589678011)
   orbit(.091576213509771,.109951743655322)
  })
  pairs.push({h,K,jump:T=>h.reduce((sum,id,i)=>sum+integral[i]*T[id],0)})
 }
 // Independent same-side checks prevent a gap and a double-covered area
 // from cancelling when verifying coverage of each individual face.
 for(const side of [left,right])for(let i=0;i<side.length;i++)for(let j=0;j<i;j++)overlap(side[i],side[j],true)
 for(const l of left)for(const r of right)overlap(l,r,false)
 for(const f of [...left,...right])check(positive(f.area)&&Math.abs(f.covered-f.area)<=1e-9*f.area,'Incomplete nonmatching interface coverage. Check for gaps or overhangs.')
 return {areaMM2,pairs,nonmatching:true,overlapCount:pairs.length}
}
// Each side references the actual outward facet order from topology.
function contactPairs(top,model,o){
 const list=o.interfaces===undefined?[]:o.interfaces
 check(Array.isArray(list)&&list.length<=32,'Supply up to 32 thermal interfaces.')
 if(!list.length)return []
 const {X,cells,bounds}=top
 const body=components(X.length,cells.map(c=>({h:c.ns})))
 const key=ids=>ids.slice().sort((a,b)=>a-b).join(',')
 const point=i=>X[i].join(',')
 const used=new Set(),external=new Set()
 for(const bc of o.boundaries||[])for(const f of model.groups?.[bc.group]||[])external.add(key(f))
 let slots=0,comparisons=0
 function reserve(size){
  slots+=size
  check(slots<=1e6,'Thermal interface matrix budget exceeded.')
 }
 function patch(name){
  check(typeof name==='string'&&Object.hasOwn(model.groups||{},name)&&model.groups[name].length,'Select a nonempty interface group.')
  const nodes=new Map(),facets=new Map(),m=model.groups[name]
  let origin,normal,component
  for(const ids of m){
   const k=key(ids),s=bounds.get(k)
   check(s&&s.e.t.dim===3&&s.inds.length===s.nc&&[3,4].includes(s.nc),'Interfaces require complete exterior linear triangle or quad facets in '+name+'.')
   check(!external.has(k),'An interface facet also has an exterior boundary condition in '+name+'.')
   check(!used.has(k),'Duplicate or reused interface facet in '+name+'.')
   used.add(k)
   const h=s.inds,n=h.length
   component??=body[h[0]]
   check(body[h[0]]===component,'An interface side must belong to a single solid component.')
   for(const id of h){
    const p=point(id)
    check(!nodes.has(p)||nodes.get(p)===id,'Ambiguous coincident nodes within interface group '+name+'.')
    nodes.set(p,id)
   }
   const signature=h.map(point).sort().join(';')
   check(!facets.has(signature),'Duplicate coincident interface faces.')
   facets.set(signature,h)
   const sub=(a,b)=>a.map((v,i)=>v-b[i])
   const v=h.map(i=>X[i]),edges=v.map((x,i)=>sub(v[(i+1)%n],x))
   const length=Math.max(...edges.map(e=>Math.hypot(...e)))
   if(!normal){
    origin=v[0]
    const u=cross(edges[0],edges[1]),size=Math.hypot(...u)
    check(positive(size),'Degenerate thermal interface.')
    normal=u.map(x=>x/size)
   }
   for(let j=0;j<n;j++){
    check(Math.abs(dot(normal,sub(v[j],origin)))<=1e-9*length,'Use a planar thermal interface in '+name+'.')
    check(dot(normal,cross(edges[j],edges[(j+1)%n]))>1e-12*length*length,'Expected consistently oriented convex facets in '+name+'.')
   }
  }
  return {normal,component,facets,nodes}
 }
 return list.map(q=>{
  fields(q,['from','to','conductance','resistance','nonmatching'],'interface')
  check(!('nonmatching' in q)||typeof q.nonmatching==='boolean','Interface nonmatching must be boolean.')
  const {from,to}=q
  check(('conductance' in q)!==('resistance' in q),'Specify exactly one of conductance or resistance.')
  const H='conductance' in q?q.conductance:1/q.resistance
  check(positive('conductance' in q?q.conductance:q.resistance)&&positive(H)&&positive(H*1e-6),'Use positive finite conductance or resistance.')
  const a=patch(from),b=patch(to)
  check(a.component!==b.component,'Thermal interfaces require disconnected solid components with separate nodes.')
  check(dot(a.normal,b.normal)<-1+1e-9,'Thermal interface sides must face one another.')
  if(q.nonmatching){
   const count=a.facets.size+b.facets.size
   comparisons+=count*(count-1)/2
   check(comparisons<=2e6,'Nonmatching interface comparison budget exceeded.')
   return {from,to,conductance:H,...commonRefinement(X,a,b,H,reserve)}
  }
  check(a.facets.size===b.facets.size,'Nonmatching thermal interface facet counts.')
  let area=0
  const pairs=[]
  for(const [signature,h] of a.facets){
   const opposite=b.facets.get(signature)
   check(opposite,'Interface facets must match one-to-one with exactly coincident nodes.')
   const n=h.length,mate=h.map(i=>b.nodes.get(point(i))),start=opposite.indexOf(mate[0])
   check(mate.every((id,j)=>opposite[(start-j+n)%n]===id),'Mismatched interface facet ordering.')
   reserve(4*n*n)
   const g=geometry(X,h,lib.quadFace(n,n))
   area+=g.measure
   // Integrate H (T_from - T_to) against the same trace functions on
   // both sides. Opposite blocks cancel exactly in the net heat sum.
   const K=zeros(4*n*n)
   for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const p=i*2*n+j,v=H*1e-6*g.M[i*n+j]
    K[p]=K[p+2*n*n+n]=v
    K[p+n]=K[p+2*n*n]=-v
   }
   pairs.push({h:h.concat(mate),K,jump:T=>h.reduce((v,id,i)=>v+g.integral[i]*(T[id]-T[mate[i]]),0)})
  }
  return {from,to,conductance:H,areaMM2:area,pairs}
 })
}
function checkInterfaces(model,options){
 return contactPairs(lib.topology(model),model,options).map(({pairs,...data})=>data)
}
function steadyCheck(n,parts,faces,fixed){
 const component=components(n,parts)
 const anchors=new Set()
 fixed.forEach((x,i)=>{if(x)anchors.add(component[i])})
 for(const {kind,h} of faces)if(kind!=='flux')anchors.add(component[h[0]])
 check(component.every(i=>anchors.has(i)),'Each steady component needs a temperature or an ambient exchange boundary.')
}
function coupled(m,o,temperature,parts){
 const reference=o.reference===undefined?20:o.reference
 check(temp(reference),'Invalid stress-free reference temperature.')
 check(!m.steps&&!m.transient&&!m.modal&&!m.obstacles&&!m.contact,'Transfer requires a linear static structural case.')
 check((Array.isArray(temperature)||temperature instanceof Float64Array)&&temperature.length===m.nodes.length&&Array.from(temperature).every(temp),'Supply one final °C temperature per mesh node.')
 const out=structuredClone(m)
 for(const {c,p,mean} of parts){
  check(finite(p.alpha),'Coupling requires thermal expansion alpha in ppm/K for each material.')
  check(!c.pr.plastic&&!c.pr.hyperelastic&&!c.pr.orthotropic&&!c.pr.mixed,'Thermal transfer requires ordinary isotropic solid elasticity.')
  const eigen=(c.pr.eigen??0)+p.alpha*1e-6*(mean(temperature)-reference)
  check(finite(eigen),'Invalid thermal strain.')
  const e=out.elements[c.id]
  e.props={...e.props,eigen}
 }
 return out
}
// Share volume-weighted cell means with the linked elastic property table.
// Preserve constant fields exactly, including singleton table endpoints.
function cellMeans(model,T){
 check((Array.isArray(T)||T instanceof Float64Array)&&T.length===model.nodes.length&&Array.from(T).every(temp),'Supply one final °C temperature per mesh node.')
 return solids(model,{},true).parts.map(({mean,h})=>{
  const first=T[h[0]]
  const value=h.every(i=>T[i]===first)?first:mean(T)
  check(temp(value),'Invalid volume-mean temperature.')
  return value
 })
}
function transfer(model,options,temperature){
 check(options&&typeof options==='object','Supply thermal options for transfer.')
 return coupled(model,options,temperature,solids(model,options,true).parts)
}
function run(model,options,rt,sampleField){
 fields(options,[...keys,'materials','capacity','boundaries','interfaces','steps','dt','initial','reference','couple'],'options')
 const o=options,{steps=0,dt,initial=20,capacity:mode='lumped',couple=false}=o
 check(Number.isInteger(steps)&&steps>=0&&steps<=10000&&(steps?positive(dt)&&finite(dt*steps):dt===undefined),'For a transient supply positive dt and 1–10,000 steps. Omit both for steady state.')
 check(mode==='consistent'||mode==='lumped','Capacity must be lumped or consistent.')
 check(typeof couple==='boolean','couple must be boolean.')
 const {parts,top}=solids(model,o),n=top.X.length
 let old=Array.isArray(initial)?Float64Array.from(initial):zeros(n).fill(initial)
 check(Array.isArray(initial)?initial.length===n&&Array.from(initial).every(temp):temp(initial),'Supply an initial temperature or one temperature per node.')
 const {fixed,faces,values}=prescribed(top,model,o,steps)
 const contacts=contactPairs(top,model,o),pairs=contacts.flatMap(c=>c.pairs)
 let floor=steps?Math.min(...old):Infinity,ceiling=steps?Math.max(...old):-Infinity
 // Explicit insulation has the same envelope as an omitted boundary.
 const bounded=!(o.boundaries||[]).some(bc=>'flux' in bc&&
  (Array.isArray(bc.flux)?bc.flux.some(x=>x!==0):bc.flux!==0))
 if(bounded)for(const bc of o.boundaries||[]){
  if('flux' in bc)continue
  const raw=bc.temperature??bc.ambient
  const a=Array.isArray(raw)?raw:[raw]
  floor=Math.min(floor,...a);ceiling=Math.max(ceiling,...a)
 }
 if(!steps)steadyCheck(n,[...parts,...pairs],faces,fixed)
 let volume=0,nonlinear=faces.some(f=>f.kind==='emissivity')
 for(const g of parts){
  const {p}=g
  g.k=property(p.k,'k')
  if(steps){
   check(positive(p.rho),'Transient density rho must be positive in tonne/mm³.')
   g.cp=property(p.cp,'cp')
   if(mode==='lumped')lump(g,g.c)
  }
  g.variable=Array.isArray(p.k)||!!steps&&Array.isArray(p.cp)
  nonlinear||=g.variable
  volume+=g.measure
 }
 const cells=[...parts,...faces,...pairs],size=cells.reduce((a,g)=>a+g.h.length**2,0)
 check(size*(steps||1)<=2e8,'Reduce thermal mesh or frame count.')
 const w=cells.reduce((width,{h})=>Math.max(width,1+Math.max(...h)-Math.min(...h)),1)
 const system=node?require('../solver/system'):globalThis.mechanicalSystem
 rt??=node?require('../models/model').getGFEM():getGFEM()
 const sys=system({n,w,cells,m:{},rt,fixed})
 const mean=x=>parts.reduce((a,g)=>a+g.measure*g.mean(x),0)/volume
 const history=[],curves={'Volume mean · °C':[],'Minimum · °C':[],'Maximum · °C':[],'Temperature BC heat · W':[],'Stored heat rate · W':[]}
 let minimum=Infinity,maximum=-Infinity,maxError=0,totalIterations=0
 function record(t,x){
  if(steps)sampleField?.(t,steps*dt,()=>({temperature:Array.from(x)}))
  const low=Math.min(...x),high=Math.max(...x),avg=mean(x)
  check(temp(low)&&finite(high)&&finite(avg),'Nonphysical nodal temperature. Refine the mesh or adjust capacity and time step.')
  minimum=Math.min(minimum,low);maximum=Math.max(maximum,high)
  curves['Volume mean · °C'].push([t,avg])
  curves['Minimum · °C'].push([t,low])
  curves['Maximum · °C'].push([t,high])
 }
 if(steps)record(0,old)
 // Keep local operators in system order for both factorization and balance.
 // Prescribed temperatures, fluxes and film ambient histories affect only loads.
 const matrices=[...parts.map(g=>zeros(g.A.length)),...faces.map(g=>zeros(g.M.length)),...pairs.map(g=>g.K)]
 let solver
 for(let step=0;step<(steps||1);step++){
  const time=steps?(step+1)*dt:0,d=zeros(n)
  for(const [i,value] of values)d[i]=value(step)
  let trial=old,iterations=0
  for(;;){
   check(++iterations<=60,'Nonlinear iteration limit at step '+(step+1)+'. Reduce dt or smooth the boundary history.')
   check(++totalIterations*size<=4e8,'Thermal work limit exceeded.')
   const rhs=zeros(n)
   let cell=0
   for(const g of parts){
    const {h,M,A,p}=g,matrix=matrices[cell++]
    if(!solver||g.variable){
     const v=g.variable?g.mean(trial):undefined
     const k=g.k(v)/1000
     const cp=steps&&Array.isArray(p.cp)?capacity(g.cp,p.cp,g.mean(old),v):p.cp
     g.rate=steps?p.rho*1000*cp/dt:0
     for(let a=0;a<A.length;a++)matrix[a]=k*A[a]+g.rate*M[a]
    }
    if(!steps)continue
    if(mode==='lumped'){
     for(let i=0;i<h.length;i++)rhs[h[i]]+=g.rate*M[i*(h.length+1)]*old[h[i]]
    }else for(let i=0,a=0;i<h.length;i++)for(let j=0;j<h.length;j++,a++)
     rhs[h[i]]+=g.rate*M[a]*old[h[j]]
   }
   for(const g of faces){
    const {h,M,kind,bc,integral}=g,value=g.value(step)
    let conductance=kind==='h'?bc.h:0
    if(kind==='emissivity'){
     const a=roundedTemperature(g.mean(trial))+273.15,b=value+273.15
     check(a>=0,'Negative absolute radiation temperature.')
     conductance=bc.emissivity*5.670374419e-8*(a+b)*(a*a+b*b)
    }
    g.exchange=conductance*1e-6
    g.inward=(kind==='flux'?value:conductance*value)*1e-6
    const matrix=matrices[cell++]
    if(!solver||kind==='emissivity')for(let a=0;a<M.length;a++)matrix[a]=M[a]*g.exchange
    for(let i=0;i<h.length;i++)rhs[h[i]]+=g.inward*integral[i]
   }
   if(!solver||nonlinear)solver=sys.build(matrices)
   const x=solver.solve(rhs,d)
   check(x.every(finite),'Non-finite thermal solution.')
   for(let i=0;i<n;i++)x[i]=roundedTemperature(x[i])
   if(nonlinear&&x.some((v,i)=>Math.abs(v-trial[i])>1e-9*Math.max(1,Math.abs(v)))){
    trial=x.map((v,i)=>fixed[i]?v:.75*v+.25*trial[i])
    continue
   }
   const balance=sys.apply(matrices,x)
   let reaction=0,storage=0,input=0,residual=0
   for(let i=0;i<n;i++){
    const r=balance[i]-rhs[i]
    if(fixed[i])reaction+=r
    else residual=Math.max(residual,Math.abs(r))
   }
   for(const g of parts)if(steps){
    const {h,M}=g
    if(mode==='lumped'){
     for(let i=0;i<h.length;i++)storage+=g.rate*M[i*(h.length+1)]*(x[h[i]]-old[h[i]])
    }else for(let i=0,a=0;i<h.length;i++)for(let j=0;j<h.length;j++,a++)storage+=g.rate*M[a]*(x[h[j]]-old[h[j]])
   }
   for(const g of faces)input+=g.measure*(g.inward-g.exchange*g.mean(x))
   const error=storage-input-reaction
   const scale=Math.max(1,Math.abs(storage),Math.abs(input),Math.abs(reaction))
   check(Math.abs(error)<=1e-6*scale&&residual<=1e-6*scale,'Heat balance failed at step '+(step+1)+'. Review scaling, step size and constraints.')
   maxError=Math.max(maxError,Math.abs(error))
   history.push({time,iterations,temperatureW:reaction,surfaceW:input,storageW:storage,errorW:error,residualW:residual})
   if(contacts.length)history.at(-1).interfaceW=contacts.map(({pairs,conductance},i)=>{
    const power=conductance*1e-6*pairs.reduce((a,p)=>a+p.jump(x),0)
    check(finite(power),'Interface heat overflow.')
    ;(curves['Interface '+(i+1)+' · W']??=[]).push([time,power])
    return power
   })
   curves['Temperature BC heat · W'].push([time,reaction])
   curves['Stored heat rate · W'].push([time,storage])
   record(time,x)
   old=x
   break
  }
 }
 solver?.dispose?.()
 const summary={'Mean · °C':mean(old),'Minimum · °C':Math.min(...old),'Maximum · °C':Math.max(...old),
  'Run minimum · °C':minimum,'Run maximum · °C':maximum,'Volume · mm³':volume,'Max balance error · W':maxError,
  'Temperature BC heat · W':history.at(-1).temperatureW,'Surface heat · W':history.at(-1).surfaceW,'Iterations':totalIterations}
 const out={summary,curves,history,temperature:Array.from(old)}
 if(contacts.length)out.interfaces=contacts.map(({pairs,...info},i)=>{
  const heatW=history.at(-1).interfaceW[i],meanJumpK=heatW/(info.areaMM2*1e-6*info.conductance)
  summary['Interface '+(i+1)+' heat · W']=heatW
  summary['Interface '+(i+1)+' jump · K']=meanJumpK
  return {...info,heatW,meanJumpK}
 })
 if(bounded){
  const excursion=Math.max(0,maximum-ceiling,floor-minimum)
  summary['Boundary envelope excursion · K']=excursion<1e-8?0:excursion
 }
 if(couple){
  const structural=coupled(model,o,old,parts)
  const result=lib.solve(structural,rt)
  out.U=result.U.map(v=>v.slice(0,3))
  summary['Peak displacement · mm']=Math.max(...out.U.map(v=>Math.hypot(...v)))
  summary['Strain energy · N·mm']=result.energy
 }
 return out
}
function example(){
 const model=(node?require('../models/element-examples'):globalThis.elementExample)('Hex8')
 model.name='Heated bar with convection'
 model.notes='Root held at 120 °C, tip exposed to 20 °C air. Mechanical root fixed.'
 model.loads=[]
 model.props={E:70000,nu:.3,rho:2.7e-9}
 return {model,options:{k:205,cp:900,alpha:23,initial:20,reference:20,steps:60,dt:2,capacity:'lumped',
  boundaries:[{group:'Root',temperature:120},{group:'Tip',h:100,ambient:20}],couple:true}}
}
function nonmatching(){
 const nodes=[],elements=[],groups={Hot:[],Cold:[],Left:[],Right:[]}
 for(const side of [0,1]){
  const base=nodes.length,n=2+side
  const index=(x,y,z)=>base+x+2*(y+(n+1)*z)
  for(let z=0;z<2;z++)for(let y=0;y<=n;y++)for(let x=0;x<2;x++)nodes.push([10*(side+x),20*y/n,10*z])
  for(let y=0;y<n;y++){
   const ids=lib.types.Hex8.nodes.map(([x,t,z])=>index((x+1)/2,y+(t+1)/2,(z+1)/2))
   elements.push({type:'Hex8',nodes:ids})
   groups[side?'Right':'Hot'].push([0,4,7,3].map(i=>ids[i]))
   groups[side?'Cold':'Left'].push([1,2,6,5].map(i=>ids[i]))
  }
 }
 const model={name:'Nonmatching thermal slabs',nodes,elements,groups,props:{rho:1e-9,E:50000,nu:.3},supports:[],loads:[]}
 const options={k:10,boundaries:[{group:'Hot',temperature:120},{group:'Cold',temperature:20}],
  interfaces:[{from:'Left',to:'Right',conductance:500,nonmatching:true}]}
 return {model,options}
}
const api={example,nonmatching,run,transfer,cellMeans,checkInterfaces}
if(node)module.exports=api
else globalThis.GFEMThermal=api
})()

