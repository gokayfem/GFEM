;(function(){
"use strict"

function limit(ok){
 if(!ok)throw Error('Sparse direct solver exceeds graph, fill or work limits. Coarsen the mesh.')
}

// DOFs in exactly the same nonempty set of elements form a clique with
// identical outside neighbors. Eliminate them together as a weighted vertex.
function groupDofs(n,blocks){
 const incidence=Array.from({length:n},()=>[])
 let entries=0
 for(let b=0;b<blocks.length;b++){
  limit((entries+=blocks[b].length)<=3000000)
  for(const i of blocks[b]){
   if(!Number.isInteger(i)||i<0||i>=n)throw Error('Invalid sparse DOF index.')
   const list=incidence[i]
   if(list[list.length-1]!==b)list.push(b)
  }
 }
 const groups=new Map(),members=[],id=new Uint32Array(n)
 for(let i=0;i<n;i++){
  const key=incidence[i].join(',')
  let g=groups.get(key)
  if(g===undefined){
   g=members.length
   if(key)groups.set(key,g)
   members.push([])
  }
  members[g].push(i)
  id[i]=g
 }
 return {members,id}
}

function symbolic(n,blocks){
 const {members,id}=groupDofs(n,blocks)
 // For modest graphs index unordered pairs in a triangular bit table
 // (at most 9 MiB). Keep insertion order separately for degree ties.
 // Larger graphs stay sparse regardless of the number of isolated DOFs.
 const m=members.length
 const bits=m<=12000?new Uint32Array(Math.ceil(m*(m-1)/64)):null
 const adj=members.map(()=>bits?[]:new Set()),size=members.map(a=>a.length)
 // The degree counts scalar neighbors plus the vertex itself.
 const degree=Int32Array.from(size)
 let edges=0,tests=0
 function link(i,j){
  if(bits){
   const hi=Math.max(i,j),key=hi*(hi-1)/2+Math.min(i,j)
   const word=key>>>5,mask=1<<(key&31)
   if(bits[word]&mask)return
   limit(++edges<=1500000)
   bits[word]|=mask
   adj[i].push(j)
   adj[j].push(i)
  }else{
   if(adj[i].has(j))return
   limit(++edges<=1500000)
   adj[i].add(j)
   adj[j].add(i)
  }
  degree[i]+=size[j]
  degree[j]+=size[i]
 }
 for(const block of blocks){
  const set=new Set()
  for(const i of block)set.add(id[i])
  const a=Array.from(set)
  limit((tests+=a.length*(a.length-1)/2)<=80000000)
  for(let j=1;j<a.length;j++)for(let i=0;i<j;i++)link(a[i],a[j])
 }

 // A doubly linked list per degree permits constant-time priority updates.
 const head=new Int32Array(n+1).fill(-1)
 const prev=new Int32Array(adj.length),next=new Int32Array(adj.length)
 let min=n
 function insert(i){
  const d=degree[i],j=head[d]
  if(j>=0)prev[j]=i
  prev[i]=-1
  next[i]=j
  head[d]=i
  if(d<min)min=d
 }
 function remove(i){
  const a=prev[i],b=next[i]
  if(a<0)head[degree[i]]=b
  else next[a]=b
  if(b>=0)prev[b]=a
 }
 for(let i=adj.length-1;i>=0;i--)insert(i)
 const perm=new Uint32Array(n),ptr=new Uint32Array(n+1),order=[]
 const eliminated=new Uint8Array(m)
 let k=0,nnz=0,updates=0
 while(k<n){
  while(head[min]<0)min++
  const p=head[min]
  remove(p)
  order.push(p)
  let length=degree[p]
  for(const i of members[p]){
   perm[i]=k
   updates+=length*(length-1)/2
   nnz+=length
   length--
   limit(nnz<=8000000&&updates<=1500000000)
   ptr[++k]=nnz
  }
  // Keep the live neighbors as the off-diagonal pattern of this pivot.
  // Compact the list once at elimination. A removed vertex can never
  // participate in another link, so its membership bits can stay set.
  let a=adj[p]
  if(bits){
   eliminated[p]=1
   let count=0
   for(const i of a)if(!eliminated[i])a[count++]=i
   a.length=count
  }else a=adj[p]=Array.from(a)
  limit((tests+=a.length*(a.length-1)/2)<=80000000)
  for(const i of a){
   remove(i)
   if(!bits)adj[i].delete(p)
   degree[i]-=size[p]
  }
  for(let j=1;j<a.length;j++)for(let i=0;i<j;i++)link(a[i],a[j])
  for(const i of a)insert(i)
 }

 const col=new Uint32Array(nnz)
 const start=members.map(a=>perm[a[0]])
 const rank=new Uint32Array(m)
 for(let i=0;i<m;i++)rank[order[i]]=i
 for(const p of order){
  const a=Uint32Array.from(adj[p])
  for(let j=0;j<a.length;j++)a[j]=rank[a[j]]
  a.sort()
  let t=ptr[start[p]]
  for(let j=0;j<size[p];j++)col[t++]=start[p]+j
  for(const r of a){
   const i=order[r]
   for(let j=0;j<size[i];j++)col[t++]=start[i]+j
  }
  // Each remaining column of this group drops the preceding diagonal.
  for(let j=start[p]+1;j<start[p]+size[p];j++)
   col.copyWithin(ptr[j],ptr[j-1]+1,ptr[j])
 }
 return {ptr,col,perm}
}

function makeSparse(n,blocks,patternOnly=false){
 limit(Number.isInteger(n)&&n>=0&&n<=120000&&Array.isArray(blocks)&&blocks.length<=500000)
 const {ptr,col,perm}=symbolic(n,blocks)
 if(patternOnly)return {ptr,col,perm}
 const L=new Float64Array(col.length)
 // Call once per symmetric pair. Rows are sorted within each CSC column.
 function add(i,j,v){
  const a=perm[i],b=perm[j],c=Math.min(a,b),r=Math.max(a,b)
  let lo=ptr[c],hi=ptr[c+1]
  while(lo<hi){
   const m=(lo+hi)>>>1
   if(col[m]<r)lo=m+1
   else if(col[m]>r)hi=m
   else {L[m]+=v;return}
  }
  throw Error('Entry outside sparse pattern.')
 }
 return {ptr,col,perm,L,add}
}

if(typeof module!=='undefined'&&module.exports)module.exports=makeSparse
else globalThis.makeSparse=makeSparse
})()
