// Preorder stackless BVH. Each node uses two RGBA texels. The first
// w skips to the next subtree. The second w is -1 for a branch or
// 4*firstTriangle + (length-1) for a contiguous leaf of 1..4 faces.
// mesh[6*i ... 6*i+5] in RGBA texels alternates position + scalar and
// normal + (one-based neighbor face across the opposite hard edge, or 0).
// mesh[6*n+i] contains up to four nearby hard edge IDs. Each component is
// 3*ownerFace+oppositeCorner+1 in BVH order, or 0 for an unused slot.
;(() => {
 'use strict'
 const bins=12
 const area=(x,y,z)=>x*y+y*z+z*x
 // Weld corners in normalized space, then reuse the open-addressed hash
 // table to match edges. Entries are one-based so zero is the empty slot.
 function bevels(mesh,faces,n){
  let size=8
  while(size<5*n)size*=2
  const table=new Int32Array(size),mask=size-1,ids=new Uint32Array(3*n)
  const q=i=>Math.round(mesh[i]*1e6)
  for(let i=0;i<ids.length;i++){
   const x=q(8*i),y=q(8*i+1),z=q(8*i+2)
   let h=(Math.imul(x,73856093)^Math.imul(y,19349663)^Math.imul(z,83492791))&mask
   while(table[h]){
    const j=8*(table[h]-1)
    if(q(j)===x&&q(j+1)===y&&q(j+2)===z)break
    h=(h+1)&mask
   }
   if(!table[h])table[h]=i+1
   ids[i]=table[h]
  }
  table.fill(0)
  for(let i=0;i<ids.length;i++){
   const face=Math.floor(i/3),base=face*3
   const a=ids[base+(i+1)%3],b=ids[base+(i+2)%3]
   if(a===b)continue
   let h=(Math.imul(Math.min(a,b),73856093)^Math.imul(Math.max(a,b),19349663))&mask
   while(table[h]){
    const j=Math.abs(table[h])-1,other=Math.floor(j/3),o=3*other
    const c=ids[o+(j+1)%3],d=ids[o+(j+2)%3]
    if((a===c&&b===d)||(a===d&&b===c)){
     if(table[h]<0){
      // A third face makes the edge ambiguous. Undo the first pair.
      const neighbor=mesh[8*j+7]-1
      if(neighbor>=0){
       for(let k=3*neighbor;k<3*neighbor+3;k++)
        if(mesh[8*k+7]===other+1)mesh[8*k+7]=0
       mesh[8*j+7]=0
      }
     }else{
      table[h]=-table[h]
      const dot=faces[base]*faces[o]+faces[base+1]*faces[o+1]+faces[base+2]*faces[o+2]
      if(other!==face&&Math.abs(dot)<.805){
       mesh[8*i+7]=other+1
       mesh[8*j+7]=face+1
      }
     }
     break
    }
    h=(h+1)&mask
   }
   if(!table[h])table[h]=i+1
  }
  // Reuse the weld table as the heads of per-vertex incident face lists.
  // A crease can affect the other half of a split quad near its diagonal.
  table.fill(0)
  const links=new Uint32Array(ids.length)
  for(let f=0;f<n;f++){
   const o=24*f
   if(!(mesh[o+7]||mesh[o+15]||mesh[o+23]))continue
   for(let i=3*f;i<3*f+3;i++){
    links[i]=table[ids[i]-1]
    table[ids[i]-1]=i+1
   }
  }
  const rank=new Float64Array(4)
  for(let f=0;f<n;f++){
   const b=3*f,o=8*b,out=24*n+4*f
   const x=(mesh[o]+mesh[o+8]+mesh[o+16])/3
   const y=(mesh[o+1]+mesh[o+9]+mesh[o+17])/3
   const z=(mesh[o+2]+mesh[o+10]+mesh[o+18])/3
   rank.fill(Infinity)
   let own=0
   for(let i=b;i<b+3;i++)if(mesh[8*i+7])mesh[out+own++]=i+1
   for(let j=b;j<b+3;j++){
    // Bound work at pathological high-valence or coincident vertices.
    let visits=0
    for(let k=table[ids[j]-1]-1;k>=0&&visits++<64;k=links[k]-1){
     const t=k-k%3
     if(t===b)continue
     const dot=faces[t]*faces[b]+faces[t+1]*faces[b+1]+faces[t+2]*faces[b+2]
     if(Math.abs(dot)<.805)continue
     let shared=0
     for(let i=t;i<t+3;i++)if(ids[i]===ids[b]||ids[i]===ids[b+1]||ids[i]===ids[b+2])shared++
     for(let i=t;i<t+3;i++){
      if(!mesh[8*i+7])continue
      const a=8*(t+(i+1)%3),c=8*(t+(i+2)%3)
      const u=mesh[c]-mesh[a],v=mesh[c+1]-mesh[a+1],w=mesh[c+2]-mesh[a+2]
      const p=x-mesh[a],q=y-mesh[a+1],r=z-mesh[a+2]
      const s=Math.max(0,Math.min(1,(p*u+q*v+r*w)/(u*u+v*v+w*w)))
      const d=(p-u*s)**2+(q-v*s)**2+(r-w*s)**2
      // Own edges first, then edge neighbors, then vertex neighbors.
      // The monotone mapping keeps the two distance ranges disjoint.
      const score=shared>=2?d/(1+d):1+d
      let slot=own
      while(slot<4&&rank[slot]<=score&&mesh[out+slot]!==i+1)slot++
      if(slot===4||mesh[out+slot]===i+1)continue
      for(let h=3;h>slot;h--){
       rank[h]=rank[h-1]
       mesh[out+h]=mesh[out+h-1]
      }
      rank[slot]=score
      mesh[out+slot]=i+1
     }
    }
   }
  }
 }
 globalThis.gfemMediaBVH=function(data,bounds,shape=0,vertexNormals,maxLeaf=4){
  if(!Number.isInteger(maxLeaf)||maxLeaf<1||maxLeaf>4)throw Error('Expected a leaf size from 1 to 4.')
  const a=data?.triangles,n=a?.length/24
  if(!Number.isInteger(n)||n<1)throw Error('Path tracing requires a triangle surface.')
  if(n>200000)throw Error('Path tracing supports up to 200,000 triangles. Reduce surface detail or peel the model.')
  const {center,norm}=bounds||{}
  if(center?.length!==3||!Number.isFinite(norm)||norm<=0||!Number.isFinite(shape))
   throw Error('Invalid path tracing bounds or deformation.')
  if(vertexNormals&&vertexNormals.length!==18*n)throw Error('Expected two normals per triangle vertex.')
  const tree=new Float32Array((2*n-1)*8),mesh=new Float32Array(n*28)
  const faces=new Float32Array(n*3)
  const ids=new Uint32Array(n),positions=new Float32Array(n*9),boxes=new Float32Array(n*6)
  for(let i=0;i<n;i++){
   ids[i]=i
   for(let k=0;k<3;k++){
    const j=i*24+k,p=i*9+k,b=i*6+k
    const x=positions[p]=Math.fround((a[j]-center[k]+a[j+3]*shape)*norm)
    const y=positions[p+3]=Math.fround((a[j+8]-center[k]+a[j+11]*shape)*norm)
    const z=positions[p+6]=Math.fround((a[j+16]-center[k]+a[j+19]*shape)*norm)
    if(!Number.isFinite(x+y+z))throw Error('Nonfinite path tracing vertex.')
    boxes[b]=Math.min(x,y,z)
    boxes[b+3]=Math.max(x,y,z)
   }
  }
  function emit(i,index){
   const p=i*9
   const ux=positions[p+3]-positions[p],uy=positions[p+4]-positions[p+1],uz=positions[p+5]-positions[p+2]
   const vx=positions[p+6]-positions[p],vy=positions[p+7]-positions[p+1],vz=positions[p+8]-positions[p+2]
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
   const length=Math.hypot(nx,ny,nz)
   // Degenerate faces cannot supply a bevel normal. NaN rejects every
   // crease comparison and stays in this private scratch buffer.
   faces[3*index]=nx/length;faces[3*index+1]=ny/length;faces[3*index+2]=nz/length
   for(let k=0;k<3;k++){
    const q=p+3*k,m=index*24+8*k,d=a[i*24+8*k+6]
    mesh[m]=positions[q];mesh[m+1]=positions[q+1];mesh[m+2]=positions[q+2]
    if(!Number.isFinite(d))throw Error('Nonfinite path tracing field.')
    mesh[m+3]=d===-1?-1:Math.min(1,Math.max(0,d))
    let x=nx,y=ny,z=nz
    if(vertexNormals){
     const v=vertexNormals,o=i*18+k*6
     x=v[o]+shape*(v[o+3]-v[o])
     y=v[o+1]+shape*(v[o+4]-v[o+1])
     z=v[o+2]+shape*(v[o+5]-v[o+2])
     if(!Number.isFinite(x+y+z))throw Error('Nonfinite path tracing normal.')
     if(x===0&&y===0&&z===0){x=nx;y=ny;z=nz}
    }
    const length=Math.hypot(x,y,z)
    if(length){
     mesh[m+4]=x/length;mesh[m+5]=y/length;mesh[m+6]=z/length
    }else mesh[m+6]=1 // Collapsed triangles have no ray intersection.
   }
  }

  // Use binned surface-area costs on the widest axis of the box centers.
  // Reuse the histogram and prefix sums, partitioning just the index array.
  const hist=new Uint32Array(bins),left=new Float64Array(bins)
  const low=new Float32Array(3*bins),high=new Float32Array(3*bins)
  const center2=(id,axis)=>boxes[6*id+axis]+boxes[6*id+axis+3]
  function divide(start,end,axis,min,max){
   const scale=bins/(max-min)
   let split=(min+max)*.5
   if(end-start>=8){
    low.fill(Infinity);high.fill(-Infinity);hist.fill(0)
    for(let i=start;i<end;i++){
     const id=ids[i],bin=Math.min(bins-1,Math.floor((center2(id,axis)-min)*scale))
     hist[bin]++
     for(let k=0;k<3;k++){
      const t=bin*3+k,j=id*6+k
      low[t]=Math.min(low[t],boxes[j])
      high[t]=Math.max(high[t],boxes[j+3])
     }
    }
    let best=Infinity
    for(let pass=0;pass<2;pass++){
     let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity,total=0
     for(let b=0;b<bins;b++){
      const bin=pass?bins-1-b:b,t=3*bin
      x=Math.min(x,low[t]);y=Math.min(y,low[t+1]);z=Math.min(z,low[t+2])
      X=Math.max(X,high[t]);Y=Math.max(Y,high[t+1]);Z=Math.max(Z,high[t+2])
      total+=hist[bin]
      const cost=total*area(X-x,Y-y,Z-z)
      if(!pass)left[bin]=cost
      else if(bin>0&&cost+left[bin-1]<best){
       best=cost+left[bin-1]
       split=min+bin/scale
      }
     }
    }
   }
   let pivot=start
   for(let i=start;i<end;i++){
    const id=ids[i]
    if(center2(id,axis)<split){
     ids[i]=ids[pivot];ids[pivot++]=id
    }
   }
   return pivot
  }
  const lo=[],hi=[]
  let count=0
  function build(start,end,depth){
   const node=count++
   const o=8*node,len=end-start
   let x=Infinity,y=Infinity,z=Infinity,X=-Infinity,Y=-Infinity,Z=-Infinity
   let l=Infinity,m=Infinity,r=Infinity,L=-Infinity,M=-Infinity,R=-Infinity
   for(let i=start;i<end;i++){
    const b=6*ids[i],u=boxes[b],v=boxes[b+1],w=boxes[b+2],U=boxes[b+3],V=boxes[b+4],W=boxes[b+5]
    x=Math.min(x,u);y=Math.min(y,v);z=Math.min(z,w)
    X=Math.max(X,U);Y=Math.max(Y,V);Z=Math.max(Z,W)
    l=Math.min(l,u+U);m=Math.min(m,v+V);r=Math.min(r,w+W)
    L=Math.max(L,u+U);M=Math.max(M,v+V);R=Math.max(R,w+W)
   }
   if(node===0){lo.push(x,y,z);hi.push(X,Y,Z)}
   // Keep axis-aligned planar faces inside a nonempty slab in GPU float math.
   const pad=1e-6
   tree[o]=x-pad;tree[o+1]=y-pad;tree[o+2]=z-pad;tree[o+3]=count
   tree[o+4]=X+pad;tree[o+5]=Y+pad;tree[o+6]=Z+pad
   const surface=area(X-x,Y-y,Z-z)
   if(len===1){
    tree[o+7]=4*start
    emit(ids[start],start)
    return surface
   }
   tree[o+7]=-1
   let mid=start
   if(len>2&&depth<40){
    if(L-l>=M-m&&L-l>=R-r){if(L>l)mid=divide(start,end,0,l,L)}
    else if(M-m>=R-r)mid=divide(start,end,1,m,M)
    else mid=divide(start,end,2,r,R)
   }
   // Duplicate centers and adversarially skewed splits still terminate.
   if(mid===start||mid===end)mid=(start+end)>>>1
   // Compare the two child box tests (together priced as one triangle)
   // plus their area-weighted work against testing the whole leaf.
   // Collapse after partitioning to preserve tie order and crease IDs.
   const cost=surface+build(start,mid,depth+1)+build(mid,end,depth+1)
   if(len<=maxLeaf&&len*surface<=cost){
    count=node+1
    tree[o+7]=4*start+len-1
    return len*surface
   }
   tree[o+3]=count
   return cost
  }
  build(0,n,0)
  bevels(mesh,faces,n)
  return {tree:count*8===tree.length?tree:tree.slice(0,count*8),mesh,count,lo,hi}
 }
})()
