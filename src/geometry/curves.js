;(function () {
  'use strict'

  const sub=(a,b)=>a.map((x,i)=>x-b[i])
  const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
  function unit(v) {
    const length=Math.hypot(...v)
    if (!length) throw Error('Coincident path samples or reversing tangent')
    return v.map(x=>x/length)
  }

  function bezier(points,t) {
    // de Casteljau interpolation keeps high degree curves numerically stable.
    const row=points.map(p=>p.slice())
    for (let n=row.length-1;n>0;n--) {
      for (let i=0;i<n;i++) {
        for (let k=0;k<3;k++) row[i][k]=(1-t)*row[i][k]+t*row[i+1][k]
      }
    }
    return row[0]
  }

  function sample(points,curve,segments) {
    const spans=points.length-1
    if (curve==='bezier') {
      if (points.length>64 || segments*spans*spans>16000000) throw Error('Bezier sampling limit exceeded')
      return Array.from({length:segments+1},(_,i)=>bezier(points,i/segments))
    }
    if (curve!=='polyline' && curve!=='spline') throw Error('Unknown sweep curve')
    if (segments<spans) throw Error('Use at least one segment per path span')
    const path=[]
    // Allocate whole intervals per span so every control point is sampled.
    for (let i=0;i<spans;i++) {
      const a=points[Math.max(0,i-1)], b=points[i], c=points[i+1], d=points[Math.min(spans,i+2)]
      const count=Math.floor((i+1)*segments/spans)-Math.floor(i*segments/spans)
      for (let j=0;j<count;j++) {
        const t=j/count
        path.push(b.map((x,k)=>{
          const delta=c[k]-x
          if (curve==='polyline') return x+t*delta
          // Uniform Catmull-Rom in cubic Hermite form, clamped endpoint indices.
          const m=(c[k]-a[k])/2, n=(d[k]-x)/2
          return x+t*(m+t*(3*delta-2*m-n+t*(m+n-2*delta)))
        }))
      }
    }
    path.push(points[spans].slice())
    return path
  }

  const miterLimit=4
  function sweep(path,profile) {
    if (!Array.isArray(profile) || profile.length>512 || profile.length*path.length>500000)
      throw Error('Invalid sweep profile or sweep size limit exceeded')
    const profiles=typeof module!=='undefined' ? require('./profiles') : globalThis.GFEMGeoProfiles
    const caps=profiles.triangulate(profile)
    const n=caps.length+2 // Ignore an optional repeated closing point.
    const rim=profile.slice(0,n)
    if (rim.some(p=>p.some(x=>Math.abs(x)>1e9))) throw Error('Profile coordinates exceed ±1e9 mm')
    const ordered=caps[0].slice().sort((a,b)=>a-b)
    const [a,b,c]=ordered.map(i=>rim[i])
    const reverse=(b[0]-a[0])*(c[1]-a[1])<(b[1]-a[1])*(c[0]-a[0])
    const vertices=[], triangles=[]
    const edges=path.slice(1).map((p,i)=>unit(sub(p,path[i])))
    let previous,u,clamped=0
    for (let i=0;i<path.length;i++) {
      const t=i===0 ? edges[0] : i===edges.length ? edges[i-1] :
        unit(edges[i].map((x,k)=>x+edges[i-1][k]))
      if (!previous) {
        u=Math.abs(t[0])<0.9 ? [1,0,0] : [0,1,0]
      } else {
        // Minimal rotation between successive tangents (parallel transport).
        const denom=1+dot(previous,t)
        if (denom<1e-12) throw Error('Sweep path reverses direction')
        const scale=dot(u,t)/denom
        u=u.map((x,k)=>x-scale*(previous[k]+t[k]))
      }
      const v=unit(cross(t,u))
      u=cross(v,t)
      previous=t
      const base=vertices.length
      // Stretch interior rings within the bend plane to keep the section width.
      const half=i && i<edges.length ? dot(t,edges[i]) : 1
      if (half<1-1e-12) {
        const bend=unit(sub(edges[i],edges[i-1]))
        if (half*miterLimit<1) clamped++
        const stretch=Math.min(miterLimit,1/half)-1
        for (const [x,y] of rim) {
          const o=u.map((a,k)=>x*a+y*v[k]), s=stretch*dot(o,bend)
          vertices.push(path[i].map((p,k)=>p+o[k]+s*bend[k]))
        }
      } else for (const [x,y] of rim) vertices.push(path[i].map((p,k)=>p+x*u[k]+y*v[k]))
      if (i) {
        for (let j=0;j<n;j++) {
          const left=base+j, right=base+(j+1)%n
          const p=reverse ? right : left, q=reverse ? left : right
          triangles.push([p-n,q-n,q],[p-n,q,p])
        }
      }
    }
    const last=vertices.length-n
    for (const [i,j,k] of caps) triangles.push([i,k,j],[last+i,last+j,last+k])
    if (clamped) return {vertices,triangles,warnings:['Sweep miter limited at '+clamped+' sharp '+(clamped>1?'corners':'corner')+'. The section narrows there.']}
    return {vertices,triangles}
  }

  function build(recipe) {
    const {kind,points,profile}=recipe || {}
    if (!['bezier','spline','sweep'].includes(kind)) throw Error('Unknown curve recipe')
    if (!Array.isArray(points) || points.length<2 || points.length>4096) throw Error('Expected 2 to 4096 path points')
    for (const p of points) {
      if (!Array.isArray(p) || p.length!==3 || ![0,1,2].every(i=>Number.isFinite(p[i]) && Math.abs(p[i])<=1e9))
        throw Error('Expected finite 3D path points within ±1e9 mm')
    }
    const {curve='polyline',segments=kind==='sweep' && curve==='polyline' ? points.length-1 : Math.max(32,points.length-1)}=recipe
    if (!Number.isInteger(segments) || segments<1 || segments>65536) throw Error('Expected 1 to 65536 curve segments')
    const vertices=sample(points,kind==='sweep' ? curve : kind,segments)
    if (kind==='sweep') return sweep(vertices,profile)
    const lines=Array.from({length:segments},(_,i)=>[i,i+1])
    return {vertices,triangles:[],lines}
  }

  const api={build}
  if (typeof module!=='undefined') module.exports=api
  else globalThis.GFEMGeoCurves=api
})()
