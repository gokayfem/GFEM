// Element-level operators and reusable factorizations. DOF numbers are global
// until elimination. Permutation is applied only at the sparse storage boundary.
;(()=>{
'use strict'
const node=typeof module!=='undefined',Z=n=>new Float64Array(n)
// CG can converge on a compatible singular system, including a zero load.
// Require full support rank on each face-connected solid before iteration.
function pcgSupports({cells,X,index,fixed}){
 const parent=cells.map((_,i)=>i),faces=new Map()
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 cells.forEach(({ns,t,e,pr,local},i)=>{
  if(!['Tet4','Hex8'].includes(e.type)||pr.bbar||local.response)
   throw Error('PCG requires fully integrated linear Tet4 or Hex8 solids.')
  for(const face of t.faces){
   const k=face.map(j=>ns[j]).sort((a,b)=>a-b).join(',')
   if(faces.has(k))parent[root(i)]=root(faces.get(k))
   else faces.set(k,i)
  }
 })
 const bodies=new Map()
 cells.forEach(({ns},i)=>{
  const k=root(i)
  if(!bodies.has(k))bodies.set(k,new Set())
  for(const j of ns)bodies.get(k).add(j)
 })
 for(const ids of bodies.values()){
  const origin=X[ids.values().next().value],basis=[]
  for(const i of ids){
   const [x,y,z]=X[i].map((a,j)=>a-origin[j])
   const rows=[[1,0,0,0,z,-y],[0,1,0,-z,0,x],[0,0,1,y,-x,0]]
   for(let j=0;j<3;j++)if(fixed[index[i][j]]){
    const v=rows[j],before=Math.hypot(...v)
    for(let pass=0;pass<2;pass++)for(const q of basis){
     const a=q.reduce((s,w,d)=>s+w*v[d],0)
     for(let d=0;d<6;d++)v[d]-=a*q[d]
    }
    const length=Math.hypot(...v)
    if(length>1e-10*before)basis.push(v.map(w=>w/length))
   }
   if(basis.length===6)break
  }
  if(basis.length!==6)throw Error('PCG detected unrestrained rigid motion on a face-connected part. Check supports.')
 }
}
// Original lower CSC graph. No symbolic elimination or factor fill.
function pcgGraph(n,blocks){
 const columns=Array.from({length:n},()=>new Set())
 for(const ids of blocks)for(const j of ids)for(const i of ids)if(i>=j)columns[j].add(i)
 const ptr=new Uint32Array(n+1),perm=new Uint32Array(n)
 for(let i=0;i<n;i++){perm[i]=i;ptr[i+1]=ptr[i]+columns[i].size}
 const col=new Uint32Array(ptr[n])
 columns.forEach((set,i)=>col.set([...set].sort((a,b)=>a-b),ptr[i]))
 return {ptr,col,perm}
}
// Reused direct factors stay in Wasm memory. The JS arrays remain the
// authoritative copy, so eviction only costs one more upload. Each runtime
// holds a bounded set, least recently used first.
const residents=new WeakMap(),residentLimit=4,residentBytes=2**27
const release=()=>{}
function evict(cache,entry){
 if(!cache.delete(entry))return
 const handles=entry.handles
 entry.handles=null
 for(const h of handles)h.dispose()
}
function resident(rt,arrays){
 const alloc=rt.alloc
 const bytes=arrays.reduce((s,a)=>s+a.byteLength,0)
 if(typeof alloc!=='function'||bytes>residentBytes)return {get:()=>arrays,dispose:release}
 let cache=residents.get(alloc)
 if(!cache)residents.set(alloc,cache=new Set())
 // The cache entry holds no JS arrays, so abandoned factors can be collected.
 const entry={handles:null,bytes}
 let used=false
 return {get(){
  // Single-use factors keep the one-copy path.
  if(!used){used=true;return arrays}
  if(entry.handles){
   cache.delete(entry);cache.add(entry)
   return entry.handles
  }
  let total=bytes
  for(const e of cache)total+=e.bytes
  for(const e of cache){
   if(cache.size<residentLimit&&total<=residentBytes)break
   total-=e.bytes
   evict(cache,e)
  }
  const handles=[]
  try{for(const a of arrays)handles.push(alloc(a))}
  catch(e){
   for(const h of handles)h.dispose()
   if(!(e instanceof RangeError))throw e
   return arrays
  }
  entry.handles=handles
  cache.add(entry)
  return handles
 },dispose(){evict(cache,entry);used=false}}
}
function mechanicalSystem(ctx){
 const {n,w,m,rt,cells,fixed}=ctx
 const pcg=['pcg','pcg-mg','pcg-schwarz'].includes(m.solver)
 const csr=pcg?pcgGraph:node?require('./sparse'):makeSparse
 const hasEquations=!!m.equations?.length || (m.supports||[]).some(s=>s.basis)
 if(pcg){
  if(hasEquations||m.transient||m.steps||m.modal||m.obstacles)throw Error('PCG requires linear statics with Cartesian supports.')
  pcgSupports(ctx)
 }
 const T=hasEquations?(node?require('./equations'):reduceEquations)(ctx):null
 const multiplier=m.solver==='multiplier'
 if(multiplier&&(m.transient||m.steps))throw Error('Multiplier solver requires a single linear static solve.')
 const bandFits=n*w<=4e6&&n*w*w<=9e8
 if(m.solver==='band'&&(!bandFits||T))throw Error('Band solver capacity or constraint limit exceeded. Select Auto or Sparse.')
 const sparse=pcg||m.solver==='sparse'||!!T||!bandFits||(!['band'].includes(m.solver)&&n*w*w>1e8)
 const singular=e=>{
  if(/failed \(-[0-9]+\)|failed \(0\)/.test(e.message))throw Error('Singular stiffness or invalid factor. Check free motions, disconnected parts and unused rotations. '+e.message)
  throw e
 }
 function apply(mats,x){
  const y=Z(n)
  cells.forEach(({h},c)=>{
   const a=mats[c]
   if(!a)return
   const len=h.length
   for(let i=0;i<len;i++){
    let v=0
    for(let j=0;j<len;j++)v+=a[i*len+j]*x[h[j]]
    y[h[i]]+=v
   }
  })
  return y
 }
 let count=0
 const rows=T?T.rows:Array.from(fixed,b=>b?[]:[[count++,1]])
 if(T)count=T.count
 const restrict=x=>{
  const q=Z(count)
  rows.forEach((r,i)=>{for(const [a,s] of r)q[a]+=s*x[i]})
  return q
 }
 let graph,slot
 function pattern(){
  if(T)return csr(count,cells.map(({h})=>h.flatMap(i=>rows[i].map(t=>t[0]))))
  // Cartesian systems have one reduced index per free DOF. The scatter
  // kernel uses count as the sentinel for prescribed coordinates.
  slot=new Uint32Array(n)
  for(let i=0,j=0;i<n;i++)slot[i]=fixed[i]?count:j++
  const blocks=cells.map(({h})=>{
   const free=[]
   for(let i=0;i<h.length;i++)if(slot[h[i]]!==count)free.push(slot[h[i]])
   return free
  })
  const g=csr(count,blocks,true)
  for(let i=0;i<n;i++)if(slot[i]!==count)slot[i]=g.perm[slot[i]]
  return g
 }
 // Keep the transfer buffer bounded independently of mesh size. The
 // symbolic graph includes all cells, even inactive tangent contributions.
 function scatter(mats,L){
  const {ptr,col}=graph
  const limit=2**21
  for(let first=0;first<cells.length;){
   let end=first,entries=0,dofs=0,active=0
   for(;end<cells.length;end++){
    if(!mats[end])continue
    const d=cells[end].h.length,size=d*(d+1)/2
    if(!d||size>limit||mats[end].length!==d*d)throw Error('Invalid local matrix size.')
    if(entries+size>limit)break
    dofs+=d
    entries+=size
    active++
   }
   if(!active)break
   const offsets=new Uint32Array(active+1),ids=new Uint32Array(dofs),lower=Z(entries)
   let k=0,p=0,e=0
   for(;first<end;first++){
    const a=mats[first]
    if(!a)continue
    const h=cells[first].h,d=h.length
    for(let i=0;i<d;i++){
     ids[p++]=slot[h[i]]
     for(let j=0;j<=i;j++)lower[k++]=a[i*d+j]
    }
    offsets[++e]=p
   }
   rt.call('gfem_scatter',ptr,col,offsets,ids,lower,L)
  }
 }
 // Recover an independent set A*u=d from the reduced equations.
 // Solve K*u + A' * lambda = f together with A*u=d. The KKT
 // system may be indefinite even for an otherwise stable elastic part.
 function augmented(mats){
  const size=2*n-count
  if(size>512)throw Error('Multiplier reference solver limited to 512 total displacement and constraint unknowns.')
  const K=Z(size*size),slave=new Set(T?.dependent||[]),free=Array(count)
  for(let i=0;i<n;i++){
   if(fixed[i])slave.add(i)
   if(!slave.has(i))free[rows[i][0][0]]=i
  }
  cells.forEach(({h},c)=>{
   for(let i=0;i<h.length;i++)for(let j=0;j<h.length;j++)
    K[h[i]*size+h[j]]+=mats[c][i*h.length+j]
  })
  const C=Array.from(slave,i=>[i,[[i,1],...rows[i].map(([a,w])=>[free[a],-w])]])
  C.forEach(([,terms],j)=>{
   for(const [a,v] of terms)K[(n+j)*size+a]=K[a*size+n+j]=v
  })
  const info={method:'multiplier',entries:K.length,free:count}
  return {info,dispose:release,solve(rhs,d,offsetScale=1){
   const x=Z(size),offset=T?T.offset.map(v=>offsetScale*v):d
   x.set(rhs)
   C.forEach(([i],j)=>x[n+j]=offset[i])
   try{rt.call('gfem_pivot',K.slice(),x)}catch(e){singular(e)}
   let err=0
   for(const [i,terms] of C){
    let sum=-offset[i],scale=1+Math.abs(offset[i])
    for(const [a,v] of terms){sum+=x[a]*v;scale+=Math.abs(x[a]*v)}
    err=Math.max(err,Math.abs(sum)/scale)
   }
   if(!(err<1e-9))throw Error('Multiplier constraints failed their residual check.')
   info.constraintResidual=err
   info.constraintWork=C.reduce((s,[i],j)=>s-offset[i]*x[n+j],0)
   return x.slice(0,n)
  }}
 }
 function build(mats){
  if(multiplier)return augmented(mats)
  if(!sparse){
   const K=Z(n*w),fac=Z(n*w),zero=Z(n)
   cells.forEach(({h},c)=>{
    const a=mats[c]
    if(!a)return
    for(let i=0;i<h.length;i++)for(let j=0;j<h.length;j++)if(h[i]>=h[j])
     K[h[i]*w+h[i]-h[j]]+=a[i*h.length+j]
   })
   try{rt.call('gfem_prepare',K,fixed,fac)}catch(e){singular(e)}
   const kept=resident(rt,[K,fac,fixed,zero])
   return {info:{method:'band',entries:K.length,free:count},dispose:kept.dispose,solve(rhs,d){
    const x=Z(n)
    rt.call('gfem_rhs',...kept.get(),rhs,d,x)
    return x
   }}
  }
  if(!count)return {info:{method:'prescribed',entries:0,free:0},dispose:release,
   solve:(rhs,d,offsetScale=1)=>T?T.offset.map(v=>offsetScale*v):d.slice()}
  graph??=pattern()
  const {ptr,col,perm,add}=graph
  // Only the pattern is shared between Cartesian builds. A later build
  // must not replace the operator of an earlier PCG solve.
  const L=T?graph.L:Z(col.length)
  if(T)L.fill(0)
  if(!T)scatter(mats,L)
  else cells.forEach(({h},c)=>{
   const matrix=mats[c]
   if(!matrix)return
   for(let i=0;i<h.length;i++)for(let j=0;j<h.length;j++){
    const v=matrix[i*h.length+j]
    if(v===0)continue
    for(const [a,s] of rows[h[i]])for(const [b,t] of rows[h[j]])
      if(a>=b)add(a,b,s*t*v)
   }
  })
  const info={method:pcg?'pcg':'sparse',entries:col.length,free:count}
  let iterative
  if(pcg&&m.solver!=='pcg'){
   const ids=new Uint32Array(count)
   ctx.index.forEach((axes,i)=>{
    for(let a=0;a<3;a++)if(axes[a]>=0&&slot[axes[a]]!==count)ids[slot[axes[a]]]=3*i+a
   })
   info.preconditioner=m.solver.slice(4)
   iterative=(node?require('./preconditioned'):GFEMPreconditioned)(ptr,col,L,ids,info.preconditioner,rt)
   info.extraEntries=iterative.entries
   for(const k of ['levels','subdomains','coarseDofs'])if(Number.isFinite(iterative.info[k]))info[k]=iterative.info[k]
  }
  function solveCartesian(rhs,d){
   const x=Z(n),q=Z(count)
   let shifted=false
   for(let i=0;i<n;i++){
    const j=slot[i]
    if(j===count){
     x[i]=d[i]
     if(x[i]!==0)shifted=true
    }else q[j]=rhs[i]
   }
   if(shifted){
    const correction=apply(mats,x)
    for(let i=0;i<n;i++)if(slot[i]!==count)q[slot[i]]-=correction[i]
   }
   let out=q
   if(pcg){
    out=Z(count+2)
    try{if(iterative)iterative.solve(q,out);else rt.call('gfem_pcg',ptr,col,L,q,out,Z(count),Z(count),Z(count))}
    catch(e){throw Error('PCG failed. Check conditioning and restraints or select Sparse. '+e.message)}
    info.iterations=out[count];info.relativeResidual=out[count+1]
   }else rt.call('gfem_sparse_solve',...kept.get(),q)
   for(let i=0;i<n;i++)if(slot[i]!==count)x[i]=out[slot[i]]
   return x
  }
  if(pcg)return {info,dispose:release,solve:solveCartesian}
  const factor=T?L.slice():L
  try{rt.call('gfem_sparse_factor',ptr,col,factor,Z(count))}catch(e){singular(e)}
  const kept=resident(rt,[ptr,col,factor])
  // Contact compliance columns have zero prescribed displacements.
  // Project B straight into reduced coordinates, then lift each solution.
  function columns(batch){
   const r=batch.length,Y=Z(count*r),X=batch.map(()=>Z(n))
   batch.forEach((B,k)=>{
    for(const [i,v] of B)for(const [a,s] of rows[i])Y[r*perm[a]+k]+=s*v
   })
   rt.call('gfem_sparse_multi',...kept.get(),Y)
   rows.forEach((row,i)=>{
    for(const [a,s] of row)for(let k=0;k<r;k++)X[k][i]+=s*Y[r*perm[a]+k]
   })
   return X
  }
  if(!T)return {columns,info,dispose:kept.dispose,solve:solveCartesian}
  return {columns,info,dispose:kept.dispose,solve(rhs,d,offsetScale=1){
   const x=T.offset.map(v=>offsetScale*v)
   const q=restrict(apply(mats,x).map((v,i)=>rhs[i]-v)),y=Z(count)
   for(let i=0;i<count;i++)y[perm[i]]=q[i]
   rt.call('gfem_sparse_solve',...kept.get(),y)
   rows.forEach((r,i)=>{for(const [a,s] of r)x[i]+=s*y[perm[a]]})
   return x
  }}
 }
 return {apply,build,restrict,T,rows,count}
}
if(node)module.exports=mechanicalSystem
else globalThis.mechanicalSystem=mechanicalSystem
})()
