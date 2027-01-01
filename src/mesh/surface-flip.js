;(()=>{
'use strict'
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function normal([a,b,c]){
 const [x,y,z]=sub(b,a),[u,v,w]=sub(c,a)
 const n=[y*w-z*v,z*u-x*w,x*v-y*u],len=Math.sqrt(dot(n,n))
 return n.map(t=>t/len)
}
function flipSurface(mesh,crease=45){
 const {score}=globalThis.SurfaceExtract || require('./surface-extract')
 const {vertices:X}=mesh,faces=mesh.faces.slice(),n=X.length
 if(!Number.isFinite(crease)||crease<0||crease>180)throw Error('Invalid crease angle in degrees')
 if(faces.some(f=>f.length!==3))throw Error('Flipping requires triangles')
 const key=(a,b)=>a<b?a*n+b:b*n+a
 const points=f=>f.map(i=>X[i])
 const normals=faces.map(f=>normal(points(f))),quality=faces.map(f=>score(points(f)))
 const limit=Math.cos(Math.min(crease,20)*Math.PI/180)-1e-12
 const creaseLimit=Math.cos(crease*Math.PI/180)-1e-12
 const locked=new Set()
 // Only disjoint face pairs change per sweep. Rebuild incidence between
 // sweeps, retaining original creases even if adjacent normals change.
 for(let pass=0;pass<4;pass++){
  const edges=new Map(),changed=new Uint8Array(faces.length)
  faces.forEach((face,i)=>{
   for(let k=0;k<3;k++){
    const a=face[k],b=face[(k+1)%3],id=key(a,b)
    const e=edges.get(id)
    if(!e)edges.set(id,{a,b,i,c:face[(k+2)%3]})
    else if(e.j!==undefined||e.a!==b||e.b!==a)locked.add(id)
    else{
     e.j=i;e.d=face[(k+2)%3]
     if(!(dot(normals[e.i],normals[i])>=limit))locked.add(id)
    }
   }
  })
  // A new diagonal rotates the incident faces. Preserve the crease
  // classification used by topology, pairing and smoothing on all four sides.
  function preserves(a,b,face,next){
   const e=edges.get(key(a,b))
   if(e.j===undefined)return true
   const outside=normals[e.i===face?e.j:e.i]
   return (dot(normals[face],outside)<creaseLimit)===(dot(next,outside)<creaseLimit)
  }
  // Disjoint pairs may still share a side. Keep its incident face index
  // current so the next pair tests against the updated normal.
  function reassign(a,b,from,to){
   const e=edges.get(key(a,b))
   if(e.i===from)e.i=to
   else e.j=to
  }
  let count=0
  for(const [id,{a,b,i,j,c,d}] of edges){
   if(j===undefined||changed[i]||changed[j]||locked.has(id)||c===d||edges.has(key(c,d)))continue
   // (a,b,c) and (b,a,d) have oriented perimeter a,d,b,c.
   const f=[a,d,c],g=[b,c,d],p=points(f),q=points(g)
   const u=score(p),v=score(q)
   if(!(Math.min(u,v)>Math.min(quality[i],quality[j])+1e-8))continue
   const s=normal(p),t=normal(q)
   if(!(Math.min(dot(s,t),dot(s,normals[i]),dot(s,normals[j]),
                 dot(t,normals[i]),dot(t,normals[j]))>=limit))continue
   if(!preserves(a,d,j,s)||!preserves(c,a,i,s)||
      !preserves(b,c,i,t)||!preserves(d,b,j,t))continue
   reassign(a,d,j,i)
   reassign(b,c,i,j)
   faces[i]=f;faces[j]=g
   normals[i]=s;normals[j]=t
   quality[i]=u;quality[j]=v
   changed[i]=changed[j]=1
   edges.set(key(c,d),{}) // Reserve this diagonal for the rest of the sweep.
   count++
  }
  if(!count)break
 }
 return {...mesh,faces}
}
globalThis.flipSurface=flipSurface
if(typeof module!=='undefined'&&module.exports)module.exports=flipSurface
})()
