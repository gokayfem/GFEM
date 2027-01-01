'use strict'
;(function(root){
 // Full symmetric CSR on free translations. Each restriction R contributes
 // R' (R A R')^-1 R, including both the core and halo on the return path.
 // The cores cover all unknowns, so this sum is SPD for SPD input.
 function schwarz({n,row,col,val,ids}){
  const coreSize=96,haloSize=48,maxCoarse=384
  const info={subdomains:0,overlapDofs:0,maxLocalDofs:0,coarseDofs:0,factorBytes:0}
  if(!Number.isInteger(n)||n<0||n>300000)throw RangeError('Schwarz supports up to 300000 free DOFs')
  if(ids.length!==n||row.length!==n+1||row[0]!==0||row[n]!==col.length||val.length!==col.length)
   throw Error('Invalid Schwarz CSR dimensions')
  const node=new Map(),head=new Int32Array(n),next=new Int32Array(n),vertex=new Int32Array(n)
  head.fill(-1)
  for(let i=0;i<n;i++){
   const id=ids[i],key=Math.floor(id/3)
   if(!Number.isSafeInteger(id)||id<0)throw Error('Invalid Schwarz DOF')
   if(!node.has(key))node.set(key,node.size)
   const v=vertex[i]=node.get(key)
   for(let j=head[v];j>=0;j=next[j])if(ids[j]===id)throw Error('Duplicate Schwarz DOF')
   next[i]=head[v];head[v]=i
   if(!Number.isInteger(row[i+1])||row[i+1]<row[i]||row[i+1]>col.length)throw Error('Invalid Schwarz row')
   for(let k=row[i];k<row[i+1];k++)
    if(!Number.isInteger(col[k])||col[k]<0||col[k]>=n||!Number.isFinite(val[k]))throw Error('Invalid Schwarz entry')
  }

  // Traverse the graph by node, keeping partially constrained nodes intact.
  const order=new Int32Array(node.size),seen=new Uint8Array(node.size)
  let count=0
  for(let v=0;v<node.size;v++)if(!seen[v]){
   let p=count
   order[count++]=v;seen[v]=1
   while(p<count){
    for(let i=head[order[p++]];i>=0;i=next[i]){
     for(let k=row[i];k<row[i+1];k++){
      const w=vertex[col[k]]
      if(val[k]!==0&&!seen[w]){seen[w]=1;order[count++]=w}
     }
    }
   }
  }
  const cores=[]
  let core=[]
  for(const v of order){
   let size=0
   for(let i=head[v];i>=0;i=next[i])size++
   if(core.length+size>coreSize){cores.push(core);core=[]}
   for(let i=head[v];i>=0;i=next[i])core.push(i)
  }
  if(core.length)cores.push(core)
  info.subdomains=cores.length

  // Packed lower Cholesky. Limit the total retained factor storage.
  const offset=i=>i*(i+1)/2
  function allocate(size){
   info.factorBytes+=8*offset(size)
   if(info.factorBytes>128*1024*1024)throw RangeError('Schwarz factors exceed 128 MiB')
   return new Float64Array(offset(size))
  }
  function factor(L,size){
   for(let i=0;i<size;i++){
    const a=offset(i)
    for(let j=0;j<=i;j++){
     const b=offset(j)
     let s=L[a+j]
     for(let k=0;k<j;k++)s-=L[a+k]*L[b+k]
     if(i===j){
      if(!(s>0&&Number.isFinite(s)))throw Error('Nonpositive or nonfinite Schwarz pivot')
      L[a+i]=Math.sqrt(s)
     }else L[a+j]=s/L[b+j]
    }
   }
   return L
  }
  const blocks=[],local=new Int32Array(n).fill(-1),links=new Int32Array(node.size)
  const membership=new Uint8Array(node.size)
  for(const indices of cores){
   // Prefer boundary nodes with the most couplings to this core. Limit
   // multiplicity so high-degree nodes cannot enter every local problem.
   const candidates=[]
   for(const i of indices)links[vertex[i]]=-1
   for(const i of indices){
    for(let k=row[i];k<row[i+1];k++){
     const v=vertex[col[k]]
     if(val[k]!==0&&links[v]>=0&&membership[v]<3&&links[v]++===0)candidates.push(v)
    }
   }
   candidates.sort((a,b)=>links[b]-links[a]||a-b)
   const dofs=indices.slice()
   for(const v of candidates){
    links[v]=0
    if(dofs.length>=indices.length+haloSize)continue
    const start=dofs.length
    for(let i=head[v];i>=0;i=next[i])dofs.push(i)
    if(dofs.length>indices.length+haloSize)dofs.length=start
    else membership[v]++
   }
   for(const i of indices)links[vertex[i]]=0
   const m=dofs.length,L=allocate(m)
   info.overlapDofs+=m-indices.length
   info.maxLocalDofs=Math.max(info.maxLocalDofs,m)
   for(let a=0;a<m;a++)local[dofs[a]]=a
   for(let a=0;a<m;a++){
    const i=dofs[a]
    for(let k=row[i];k<row[i+1];k++){
     const b=local[col[k]]
     if(b>=0&&b<=a)L[offset(a)+b]+=val[k]
    }
   }
   for(const i of dofs)local[i]=-1
   blocks.push({dofs:Int32Array.from(dofs),L:factor(L,m)})
  }

  // Galerkin coarse operator P' A P for piecewise constant translations.
  // Group consecutive cores for large systems. Omit absent axes entirely.
  const group=new Int32Array(n)
  let coarse
  if(cores.length>1){
   const span=Math.ceil(cores.length/(maxCoarse/3)),axes=[-1,-1,-1]
   cores.forEach((indices,c)=>{
    if(c%span===0)axes.fill(-1)
    for(const i of indices){
     const a=ids[i]%3
     if(axes[a]<0)axes[a]=info.coarseDofs++
     group[i]=axes[a]
    }
   })
   coarse=allocate(info.coarseDofs)
   for(let i=0;i<n;i++){
    const a=group[i]
    for(let k=row[i];k<row[i+1];k++){
     const b=group[col[k]]
     if(b<=a)coarse[offset(a)+b]+=val[k]
    }
   }
   factor(coarse,info.coarseDofs)
  }
  const x=new Float64Array(Math.max(info.maxLocalDofs,info.coarseDofs))
  function solve(L,m){
   for(let i=0;i<m;i++){
    const a=offset(i)
    let s=x[i]
    for(let j=0;j<i;j++)s-=L[a+j]*x[j]
    x[i]=s/L[a+i]
   }
   for(let i=m-1;i>=0;i--){
    const a=offset(i),s=x[i]/=L[a+i]
    for(let j=0;j<i;j++)x[j]-=L[a+j]*s
   }
  }
  function apply(r,z){
   if(r===z)r=r.slice()
   z.fill(0)
   for(const {dofs,L} of blocks){
    const m=dofs.length
    for(let j=0;j<m;j++)x[j]=r[dofs[j]]
    solve(L,m)
    for(let j=0;j<m;j++)z[dofs[j]]+=x[j]
   }
   if(coarse){
    x.fill(0)
    for(let i=0;i<n;i++)x[group[i]]+=r[i]
    solve(coarse,info.coarseDofs)
    for(let i=0;i<n;i++)z[i]+=x[group[i]]
   }
   return z
  }
  // Header, inverse core permutation, then (core count, local count, DOFs)
  // per block and optional coarse membership by global DOF. Factors follow
  // the same block order, with the coarse factor last.
  function pack(){
   const h=new Uint32Array(3+n+2*blocks.length+n+info.overlapDofs+(coarse?n:0))
   const d=new Float64Array(info.factorBytes/8)
   h.set([2,blocks.length,info.coarseDofs])
   let p=3+n,q=0,rank=0
   blocks.forEach(({dofs,L},b)=>{
    const count=cores[b].length
    h[p++]=count
    h[p++]=dofs.length
    for(let i=0;i<count;i++)h[3+dofs[i]]=rank++
    h.set(dofs,p);p+=dofs.length
    d.set(L,q);q+=L.length
   })
   if(coarse){h.set(group,p);d.set(coarse,q)}
   return {h,d,size:x.length}
  }
  return {apply,pack,info:Object.freeze(info)}
 }
 root.GFEMSchwarz=schwarz
 if(typeof module!=='undefined'&&module.exports)module.exports=schwarz
})(globalThis)
