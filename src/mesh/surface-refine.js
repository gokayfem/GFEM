;(function () {
  'use strict'
  const limit = 30000
  function checkSize(n) {
    if (n>limit) throw RangeError('Surface refinement exceeds 30000 vertices')
  }
  function copy(mesh,maxSides) {
    checkSize(mesh.vertices.length)
    const vertices = mesh.vertices.map(p=>{
      if (p.length!==3 || !p.every(Number.isFinite)) throw Error('Expected finite XYZ vertices')
      return p.slice()
    })
    const faces = mesh.faces.map(f=>{
      if (f.length<3 || f.length>maxSides || f.some(i=>!Number.isInteger(i) || !vertices[i]))
        throw Error(maxSides===3 ? 'Expected indexed triangles' : 'Expected indexed triangles or quads')
      return f.slice()
    })
    return {vertices,faces}
  }

  function distance(a,b) {
    return Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
  }
  function midpoints(vertices,threshold) {
    const cache = new Map()
    return (a,b)=>{
      const key = Math.min(a,b)*limit+Math.max(a,b)
      if (cache.has(key)) return cache.get(key)
      const p = vertices[a], q = vertices[b]
      if (distance(p,q)<=threshold) return -1
      checkSize(vertices.length+1)
      const mid = p.map((x,i)=>x/2+q[i]/2)
      if (!distance(mid,p) || !distance(mid,q)) throw RangeError('Edge midpoint exceeds coordinate precision')
      cache.set(key,vertices.length)
      return vertices.push(mid)-1
    }
  }

  function split(mesh,edgeLength) {
    if (!Number.isFinite(edgeLength) || edgeLength<=0) throw RangeError('Expected a positive finite edge length')
    let {vertices,faces} = copy(mesh,3)
    for (;;) {
      const midpoint = midpoints(vertices,edgeLength), next = []
      for (const f of faces) {
        const m = f.map((a,i)=>midpoint(a,f[(i+1)%3]))
        const count = (m[0]>=0)+(m[1]>=0)+(m[2]>=0)
        if (!count) next.push(f)
        else if (count===3) {
          for (let i=0;i<3;i++) next.push([f[i],m[i],m[(i+2)%3]])
          next.push(m)
        } else if (count===1) {
          const i = m.findIndex(x=>x>=0), c = f[(i+2)%3]
          next.push([f[i],m[i],c],[m[i],f[(i+1)%3],c])
        } else {
          // Rotate the uncut side to AB and use the shorter diagonal in ABPQ.
          const i = m.indexOf(-1), j = (i+1)%3, k = (i+2)%3
          const a = f[i], b = f[j], p = m[j], q = m[k]
          next.push([p,f[k],q])
          if (distance(vertices[a],vertices[p])<=distance(vertices[b],vertices[q]))
            next.push([a,b,p],[a,p,q])
          else next.push([a,b,q],[b,p,q])
        }
      }
      if (next.length===faces.length) return {vertices,faces}
      faces = next
    }
  }

  function allQuads(mesh,force=false) {
    const {vertices,faces} = copy(mesh,4)
    if (!force&&faces.every(f=>f.length===4)) return {vertices,faces}
    // Subdivide existing quads too so both sides of every edge agree.
    const midpoint = midpoints(vertices,0), quads = []
    for (const f of faces) {
      const n = f.length, m = f.map((a,i)=>midpoint(a,f[(i+1)%n]))
      if (m.includes(-1)) throw Error('Zero-length face edge')
      checkSize(vertices.length+1)
      const center = vertices.push([0,1,2].map(d=>f.reduce((s,i)=>s+vertices[i][d]/n,0)))-1
      for (let i=0;i<n;i++) quads.push([f[i],m[i],center,m[(i+n-1)%n]])
    }
    return {vertices,faces:quads}
  }
  globalThis.SurfaceRefine = {split,allQuads}
  if (typeof module!=='undefined' && module.exports) module.exports = globalThis.SurfaceRefine
})()
