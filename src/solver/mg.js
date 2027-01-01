;(function(){
'use strict'
const vec=n=>new Float64Array(n), index=n=>new Int32Array(n)
function check(ok,message){
 if(!ok)throw Error('Multigrid: '+message)
}

// Full symmetric CSR. The caller supplies an SPD operator and keeps it
// unchanged for the lifetime of the hierarchy.
function diagonal({n,row,col,val,ids}){
 check(Number.isInteger(n)&&n>0&&n<=0x7fffffff&&row.length===n+1&&row[0]===0&&
  row[n]===col.length&&col.length===val.length&&ids.length===n,'invalid dimensions')
 const d=vec(n),seen=index(n)
 for(let i=0;i<n;i++){
  check(Number.isInteger(row[i+1])&&row[i]<=row[i+1]&&row[i+1]<=col.length,'invalid offsets')
  check(Number.isSafeInteger(ids[i])&&ids[i]>=0,'invalid translation ID')
  for(let k=row[i];k<row[i+1];k++){
   const j=col[k]
   check(Number.isInteger(j)&&j>=0&&j<n&&seen[j]!==i+1&&Number.isFinite(val[k]),'invalid CSR entry')
   seen[j]=i+1
   if(j===i)d[i]=val[k]
  }
  check(d[i]>0,'nonpositive or missing diagonal')
 }
 return d
}

// Greedily collect strongly coupled neighboring nodes around each seed.
// A coarse unknown represents one translation axis present in the group.
// This preserves constant translations even at partly constrained nodes.
function aggregate({n,row,col,val,ids},d){
 const nodes=new Map(),node=index(n),axis=index(n),slot=index(3*n).fill(-1)
 for(let i=0;i<n;i++){
  const id=Math.floor(ids[i]/3)
  if(!nodes.has(id))nodes.set(id,nodes.size)
  node[i]=nodes.get(id)
  axis[i]=ids[i]%3
  const j=node[i]*3+axis[i]
  check(slot[j]<0,'duplicate translation ID')
  slot[j]=i
 }
 const group=index(nodes.size).fill(-1),strength=vec(nodes.size),neighbors=[]
 let groups=0
 for(let seed=0;seed<nodes.size;seed++){
  if(group[seed]>=0)continue
  group[seed]=groups
  neighbors.length=0
  for(let a=0;a<3;a++){
   const i=slot[3*seed+a]
   if(i<0)continue
   for(let k=row[i];k<row[i+1];k++){
    const j=col[k],v=node[j]
    if(group[v]>=0||!val[k])continue
    const weight=Math.abs(val[k])/Math.sqrt(d[i])/Math.sqrt(d[j])
    if(!weight)continue
    if(!strength[v])neighbors.push(v)
    strength[v]+=weight
   }
  }
  neighbors.sort((a,b)=>strength[b]-strength[a])
  const cutoff=neighbors.length?strength[neighbors[0]]*.15:0
  for(let k=0;k<neighbors.length;k++){
   const v=neighbors[k]
   if(k<7&&strength[v]>=cutoff)group[v]=groups
   strength[v]=0
  }
  groups++
 }
 const p=index(n),coarseIds=index(n)
 slot.fill(-1)
 let count=0
 for(let i=0;i<n;i++){
  const id=3*group[node[i]]+axis[i]
  if(slot[id]<0){
   coarseIds[count]=id
   slot[id]=count++
  }
  p[i]=slot[id]
 }
 return {p,ids:coarseIds.slice(0,count)}
}

// P has one unit entry per fine row. Bucket rows by aggregate and count
// the distinct coarse columns first, so P^T A P needs no dense workspace.
function galerkin(A,p,ids){
 const n=ids.length,head=index(n).fill(-1),next=index(A.n),row=index(n+1),mark=index(n).fill(-1)
 for(let i=0;i<A.n;i++){
  next[i]=head[p[i]]
  head[p[i]]=i
 }
 for(let a=0;a<n;a++){
  let count=0
  for(let i=head[a];i>=0;i=next[i])for(let k=A.row[i];k<A.row[i+1];k++){
   const b=p[A.col[k]]
   if(mark[b]!==a){mark[b]=a;count++}
  }
  row[a+1]=row[a]+count
 }
 const col=index(row[n]),val=vec(row[n])
 mark.fill(-1)
 for(let a=0;a<n;a++){
  let end=row[a]
  for(let i=head[a];i>=0;i=next[i])for(let k=A.row[i];k<A.row[i+1];k++){
   const b=p[A.col[k]]
   if(mark[b]<row[a]){
    mark[b]=end
    col[end++]=b
   }
   val[mark[b]]+=A.val[k]
  }
 }
 return {n,row,col,val,ids}
}

function cholesky({n,row,col,val},levels){
 const L=vec(n*n)
 for(let i=0;i<n;i++){
  for(let k=row[i];k<row[i+1];k++)L[i*n+col[k]]=val[k]
  for(let j=0;j<=i;j++){
   let t=L[i*n+j]
   for(let k=0;k<j;k++)t-=L[i*n+k]*L[j*n+k]
   if(i===j)check(t>0&&Number.isFinite(t),'coarse matrix is not positive definite')
   L[i*n+j]=i===j?Math.sqrt(t):t/L[j*n+j]
  }
 }
 levels.push({n,L})
 return (r,z)=>{
  for(let i=0;i<n;i++){
   let t=r[i]
   for(let j=0;j<i;j++)t-=L[i*n+j]*z[j]
   z[i]=t/L[i*n+i]
  }
  for(let i=n-1;i>=0;i--){
   let t=z[i]
   for(let j=i+1;j<n;j++)t-=L[j*n+i]*z[j]
   z[i]=t/L[i*n+i]
  }
 }
}

// Blood V-cycle layout. Each descriptor locates a level's integer data,
// doubles and two work vectors. Sorted off-diagonals allow linear validation.
function packLevels(levels){
 let nh=2+5*levels.length,nd=0,size=0
 const header=[1,levels.length]
 for(const {n,L,col,p} of levels){
  header.push(n,L?0:col.length-n,nh,nd,size)
  nh+=L?0:col.length+1+(p?n:0)
  nd+=L?n*n:col.length
  size+=2*n
 }
 check(Math.max(nh,nd,size)<=0xffffffff,'packed hierarchy too large')
 const h=new Uint32Array(nh),d=vec(nd),keys=[]
 h.set(header)
 for(let l=0;l<levels.length;l++){
  const {n,L,row,col,val,diag,p}=levels[l],a=h[4+5*l],b=h[5+5*l]
  if(L){d.set(L,b);continue}
  d.set(diag,b)
  let q=0
  for(let i=0;i<n;i++){
   keys.length=0
   let sorted=true,last=-1
   for(let k=row[i];k<row[i+1];k++)if(col[k]!==i){
    if(col[k]<last)sorted=false
    last=col[k];keys.push(k)
   }
   if(!sorted)keys.sort((j,k)=>col[j]-col[k])
   for(const k of keys){
    h[a+n+1+q]=col[k]
    d[b+n+q++]=val[k]
   }
   h[a+i+1]=q
  }
  if(p)h.set(p,a+n+1+q)
 }
 return {h,d,size}
}

function GFEMMG(A){
 const levels=[]
 const info={levels:0,sizes:[],entries:0,coarseSolver:'Cholesky'}
 function build(matrix){
  const {n,row,col,val}=matrix,d=diagonal(matrix)
  info.levels++
  info.sizes.push(n)
  info.entries+=col.length
  if(n<=144)return cholesky(matrix,levels)
  const level={n,row,col,val,diag:d}
  levels.push(level)
  const {p,ids}=aggregate(matrix,d)
  // Bound operator and vector storage, including weakly connected graphs.
  let coarse
  if(ids.length<=.8*n&&info.levels<12&&info.entries+val.length<=4*A.val.length){
   level.p=p
   coarse=build(galerkin(matrix,p,ids))
  }else info.coarseSolver='symmetric Gauss-Seidel'
  const b=vec(ids.length),x=vec(ids.length)
  return (r,z)=>{
   // Forward GS from zero, followed by correction of the restricted residual.
   for(let i=0;i<n;i++){
    let t=r[i]
    for(let k=row[i];k<row[i+1];k++)if(col[k]<i)t-=val[k]*z[col[k]]
    z[i]=t/d[i]
   }
   if(coarse){
    b.fill(0)
    for(let i=0;i<n;i++){
     // (D + L) z = r, hence r - A z = -U z.
     let t=0
     for(let k=row[i];k<row[i+1];k++)if(col[k]>i)t-=val[k]*z[col[k]]
     b[p[i]]+=t
    }
    coarse(b,x)
    for(let i=0;i<n;i++)z[i]+=x[p[i]]
   }
   // The reverse sweep is the adjoint partner required by PCG.
   for(let i=n-1;i>=0;i--){
    let t=r[i]
    for(let k=row[i];k<row[i+1];k++)if(col[k]!==i)t-=val[k]*z[col[k]]
    z[i]=t/d[i]
   }
  }
 }
 const cycle=build(A)
 function apply(r,z){
  check(r.length===A.n&&z.length===A.n&&r!==z,'expected separate input and output vectors')
  cycle(r,z)
  return z
 }
 return {apply,info,pack:()=>packLevels(levels)}
}
if(typeof module!=='undefined'&&module.exports)module.exports=GFEMMG
globalThis.GFEMMG=GFEMMG
})()

