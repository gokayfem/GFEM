;(function(){
"use strict"

// Build once for a static triangle soup. Snapshot coordinates so that projecting
// vertices in place cannot invalidate the bounds or move the target surface.
function projectSurface({vertices,faces}){
  if(!faces.length) throw new RangeError('Surface requires at least one triangle')
  const valid=p=>p && p.length===3 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Number.isFinite(p[2])
  const points=vertices.map(p=>{
    if(!valid(p)) throw new TypeError('Expected finite XYZ coordinates')
    return [p[0],p[1],p[2]]
  })
  const triangles=faces.map(f=>{
    if(f.length!==3 || !f.every(i=>Number.isInteger(i) && i>=0 && i<points.length))
      throw new RangeError('Expected three valid vertex indices')
    const a=points[f[0]], b=points[f[1]], c=points[f[2]]
    const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2]
    const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2]
    const rx=uy*vz-uz*vy, ry=uz*vx-ux*vz, rz=ux*vy-uy*vx
    // Scale before squaring. A raw squared normal grows as length^4.
    const scale=Math.max(Math.abs(rx),Math.abs(ry),Math.abs(rz))||1
    const x=rx/scale, y=ry/scale, z=rz/scale
    // Cancellation on slivers can tilt the rounded normal along the long
    // edge. Remove that component before projecting, even for on-face queries.
    const uu=ux*ux+uy*uy+uz*uz, vv=vx*vx+vy*vy+vz*vz
    const ex=uu>=vv?ux:vx, ey=uu>=vv?uy:vy, ez=uu>=vv?uz:vz
    const along=(x*ex+y*ey+z*ez)/(Math.max(uu,vv)||1)
    const nx=x-along*ex, ny=y-along*ey, nz=z-along*ez
    const area=rx*nx+ry*ny+rz*nz, norm2=nx*nx+ny*ny+nz*nz
    return {a,b,c,nx,ny,nz,area,norm2,center:a.map((v,k)=>(v+b[k]+c[k])/3)}
  })

  function build(items){
    const lo=[Infinity,Infinity,Infinity], hi=[-Infinity,-Infinity,-Infinity]
    for(const {a,b,c} of items){
      for(let k=0;k<3;k++){
        lo[k]=Math.min(lo[k],a[k],b[k],c[k])
        hi[k]=Math.max(hi[k],a[k],b[k],c[k])
      }
    }
    if(items.length<=8) return {lo,hi,items}
    let axis=0
    for(let k=1;k<3;k++) if(hi[k]-lo[k]>hi[axis]-lo[axis]) axis=k
    items.sort((s,t)=>s.center[axis]-t.center[axis])
    const mid=items.length>>1
    return {lo,hi,left:build(items.slice(0,mid)),right:build(items.slice(mid))}
  }
  const root=build(triangles)

  return function closest(p){
    if(!valid(p)) throw new TypeError('Expected a finite XYZ query')
    const x=p[0], y=p[1], z=p[2], result=[0,0,0]
    let best=Infinity
    function candidate(i,j,k){
      const d=(x-i)**2+(y-j)**2+(z-k)**2
      if(d<best){
        best=d
        result[0]=i; result[1]=j; result[2]=k
      }
    }
    function edge(a,b){
      const i=b[0]-a[0], j=b[1]-a[1], k=b[2]-a[2], len2=i*i+j*j+k*k
      const dot=(x-a[0])*i+(y-a[1])*j+(z-a[2])*k
      const t=len2 ? Math.max(0,Math.min(1,dot/len2)) : 0
      candidate(a[0]+t*i,a[1]+t*j,a[2]+t*k)
    }
    function triangle({a,b,c,nx,ny,nz,area,norm2}){
      const ux=b[0]-a[0], uy=b[1]-a[1], uz=b[2]-a[2]
      const vx=c[0]-a[0], vy=c[1]-a[1], vz=c[2]-a[2]
      const dx=x-a[0], dy=y-a[1], dz=z-a[2]
      // Compare signed subareas with the total in the same scaled frame.
      const s=(dy*vz-dz*vy)*nx+(dz*vx-dx*vz)*ny+(dx*vy-dy*vx)*nz
      const t=(uy*dz-uz*dy)*nx+(uz*dx-ux*dz)*ny+(ux*dy-uy*dx)*nz
      if(area>0 && s>=0 && t>=0 && s+t<=area){
        const h=(dx*nx+dy*ny+dz*nz)/norm2
        candidate(x-h*nx,y-h*ny,z-h*nz)
      }else{
        // Includes collinear triangles and repeated vertices.
        edge(a,b); edge(b,c); edge(c,a)
      }
    }
    function bound({lo,hi}){
      const i=Math.max(lo[0]-x,0,x-hi[0]), j=Math.max(lo[1]-y,0,y-hi[1]), k=Math.max(lo[2]-z,0,z-hi[2])
      return i*i+j*j+k*k
    }
    function visit(node){
      if(node.items){
        for(const item of node.items) triangle(item)
        return
      }
      const l=bound(node.left), r=bound(node.right)
      if(l<=r){
        if(l<best) visit(node.left)
        if(r<best) visit(node.right)
      }else{
        if(r<best) visit(node.right)
        if(l<best) visit(node.left)
      }
    }
    visit(root)
    return result
  }
}
globalThis.projectSurface=projectSurface
if(typeof module!=='undefined'){
  module.exports=projectSurface
  module.exports.projectSurface=projectSurface
}
})()
