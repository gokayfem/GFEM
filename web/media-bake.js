;(()=>{
 'use strict'
 const N=48,slab=N*N,cells=slab*N,rays=48
 const index=(x,y,z)=>Math.floor(x)+N*Math.floor(y)+slab*Math.floor(z)
 const outside=(x,y,z)=>x<0||y<0||z<0||x>=N||y>=N||z>=N
 const linear=x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4

 // Antipodal Fibonacci directions. Sample once per occupied voxel, then
 // integrate each corner's own cosine-weighted hemisphere at that voxel.
 const directions=new Float64Array(3*rays)
 for(let i=0;i<rays/2;i++){
  const z=(i+.5)*2/rays,a=i*Math.PI*(3-Math.sqrt(5)),r=Math.sqrt(1-z*z)
  directions.set([r*Math.cos(a),r*Math.sin(a),z,-r*Math.cos(a),-r*Math.sin(a),-z],6*i)
 }
 globalThis.bakeGFEMLight=async function(triangles,bounds,shape,palette,progress,signal){
  signal?.throwIfAborted()
  const vertices=triangles.length/8
  if(!(triangles instanceof Float32Array)||!vertices||vertices%3||vertices>300000)
   throw Error('Light baking requires a triangle surface of up to 300,000 vertices.')
  if(!Number.isFinite(shape)||!(bounds.norm>0)||!Number.isFinite(bounds.norm))
   throw Error('Invalid bake shape or bounds.')
  const colors=palette.map(hex=>{
   if(!/^#[a-f0-9]{6}$/i.test(hex))throw Error('Invalid bake palette.')
   return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
  })
  if(colors.length!==6)throw Error('Expected six field colors.')
  let deadline=0
  async function yieldToUI(stage,i,n){
   progress?.(stage+' '+Math.floor(100*i/n)+'%')
   signal?.throwIfAborted()
   await new Promise(resolve=>setTimeout(resolve,0))
   signal?.throwIfAborted()
   deadline=performance.now()+12
  }
  await yieldToUI('Voxelizing surface',0,vertices)
  const p=new Float32Array(3*vertices),id=new Int32Array(vertices)
  const count=new Uint32Array(cells),albedo=new Float32Array(cells*3),centroid=new Float32Array(cells*3)
  const scale=(N/2-3)*bounds.norm
  for(let i=0;i<vertices;i++){
   for(let k=0;k<3;k++){
    const v=(triangles[8*i+k]+shape*triangles[8*i+k+3]-bounds.center[k])*scale+N/2
    if(!(v>1&&v<N-1))throw Error('Surface outside bake bounds.')
    p[3*i+k]=v
   }
   id[i]=index(p[3*i],p[3*i+1],p[3*i+2])
  }
  // Dense barycentric samples fill the interiors even of large, coarse
  // triangles. Limit total work on meshes with many overlapping sheets.
  let samples=0
  for(let i=0;i<vertices;i+=3){
   if(i%192===0&&performance.now()>=deadline)await yieldToUI('Voxelizing surface',i,vertices)
   const j=3*i,x=p[j],y=p[j+1],z=p[j+2]
   const ax=p[j+3]-x,ay=p[j+4]-y,az=p[j+5]-z
   const bx=p[j+6]-x,by=p[j+7]-y,bz=p[j+8]-z
   const steps=Math.max(1,Math.ceil(2*Math.max(Math.hypot(ax,ay,az),Math.hypot(bx,by,bz),Math.hypot(ax-bx,ay-by,az-bz))))
   samples+=(steps+1)*(steps+2)/2
   if(samples>12000000)throw Error('Surface coverage exceeds the light bake budget.')
   const v0=triangles[8*i+6],v1=triangles[8*i+14],v2=triangles[8*i+22]
   if(!Number.isFinite(v0+v1+v2))throw Error('Nonfinite bake field.')
   const neutral=Math.min(v0,v1,v2)<0
   for(let a=0;a<=steps;a++)for(let b=0;b<=steps-a;b++){
    const u=a/steps,v=b/steps
    const X=x+u*ax+v*bx,Y=y+u*ay+v*by,Z=z+u*az+v*bz
    const h=index(X,Y,Z)
    centroid[3*h]+=X;centroid[3*h+1]+=Y;centroid[3*h+2]+=Z
    count[h]++
    const t=Math.max(0,Math.min(5,5*(v0+u*(v1-v0)+v*(v2-v0))))
    const k=Math.min(4,Math.floor(t)),f=t-k
    for(let c=0;c<3;c++)albedo[3*h+c]+=neutral ? .32 : linear(colors[k][c]*(1-f)+colors[k+1][c]*f)
   }
  }
  // Flood outside air to pick the exterior of a closed skin independently
  // of face winding. The padded grid guarantees an empty corner seed.
  const air=new Uint8Array(cells),queue=new Int32Array(cells)
  air[0]=1
  let tail=1
  function visit(q){
   if(!air[q]&&!count[q]){air[q]=1;queue[tail++]=q}
  }
  for(let i=0;i<tail;i++){
   const h=queue[i],x=h%N,y=Math.floor(h/N)%N
   if(x>0)visit(h-1)
   if(x<N-1)visit(h+1)
   if(y>0)visit(h-N)
   if(y<N-1)visit(h+N)
   if(h>=slab)visit(h-slab)
   if(h<cells-slab)visit(h+slab)
  }
  let occupied=0
  const offsets=new Int32Array(cells)
  offsets.fill(-1)
  for(let h=0;h<cells;h++)if(count[h]){
   for(let c=0;c<3;c++){
    albedo[3*h+c]/=count[h]
    centroid[3*h+c]/=count[h]
   }
   offsets[h]=occupied*rays
   queue[occupied++]=h
  }
  const hits=new Int32Array(occupied*rays),sky=new Float32Array(cells)
  await yieldToUI('Tracing sky',0,occupied)
  for(let i=0;i<occupied;i++){
   if(i%64===0&&performance.now()>=deadline)await yieldToUI('Tracing sky',i,occupied)
   const h=queue[i],x=h%N+.5,y=Math.floor(h/N)%N+.5,z=Math.floor(h/slab)+.5
   let clear=0
   for(let d=0;d<rays;d++){
    const dx=directions[3*d],dy=directions[3*d+1],dz=directions[3*d+2]
    // Start beyond the emitting voxel to suppress self-intersection.
    for(let t=1.5;t<2*N;t+=.65){
     const X=x+t*dx,Y=y+t*dy,Z=z+t*dz
     if(outside(X,Y,Z)){clear++;break}
     const q=index(X,Y,Z)
     if(count[q]){hits[i*rays+d]=q;break}
    }
   }
   // Approximate incident diffuse irradiance at the first bounce.
   sky[h]=Math.min(1,2*clear/rays)
  }
  const result=new Float32Array(vertices*4)
  await yieldToUI('Gathering diffuse light',0,vertices)
  for(let i=0;i<vertices;i+=3){
   if(i%768===0&&performance.now()>=deadline)await yieldToUI('Gathering diffuse light',i,vertices)
   const j=3*i,ax=p[j+3]-p[j],ay=p[j+4]-p[j+1],az=p[j+5]-p[j+2]
   const bx=p[j+6]-p[j],by=p[j+7]-p[j+1],bz=p[j+8]-p[j+2]
   let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx
   const len=Math.hypot(nx,ny,nz)
   if(!len){result[4*i+3]=result[4*i+7]=result[4*i+11]=1;continue}
   nx/=len;ny/=len;nz/=len
   for(let k=i;k<i+3;k++){
    const h=id[k],off=offsets[h],x=h%N+.5,y=Math.floor(h/N)%N+.5,z=Math.floor(h/slab)+.5
    const front=air[index(x+1.6*nx,y+1.6*ny,z+1.6*nz)]
    const back=air[index(x-1.6*nx,y-1.6*ny,z-1.6*nz)]
    // Thin, open sheets receive light from both sides with an upward bias.
    const side=front===back ? .5+.45*nz : front
    let r=0,g=0,b=0,total=0,visible=0
    for(let d=0;d<rays;d++){
     const cosine=nx*directions[3*d]+ny*directions[3*d+1]+nz*directions[3*d+2]
     const w=cosine>0?side*cosine:(side-1)*cosine
     if(!w)continue
     total+=w
     const q=hits[off+d]
     // Ignore grazing hits on the same quantized tangent plane.
     if(!q||Math.abs((centroid[3*q]-p[3*k])*nx+(centroid[3*q+1]-p[3*k+1])*ny+
                     (centroid[3*q+2]-p[3*k+2])*nz)<.8){
      visible+=w;continue
     }
     const bounce=.32*sky[q]*w
     r+=albedo[3*q]*bounce;g+=albedo[3*q+1]*bounce;b+=albedo[3*q+2]*bounce
    }
    result[4*k]=r/total;result[4*k+1]=g/total;result[4*k+2]=b/total;result[4*k+3]=visible/total
   }
  }
  progress?.('Diffuse light ready')
  signal?.throwIfAborted()
  return result
 }
})()
