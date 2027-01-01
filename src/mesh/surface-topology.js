;(function () {
  'use strict'
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  function unit(v, label) {
    const length = Math.hypot(v[0],v[1],v[2])
    if (!length || !Number.isFinite(length)) throw Error('Degenerate '+label)
    return [v[0]/length,v[1]/length,v[2]/length]
  }

  function analyze({vertices,faces}, crease=45) {
    if (!Array.isArray(vertices) || !vertices.length || !Array.isArray(faces) || !faces.length)
      throw Error('Expected a nonempty surface mesh')
    if (!Number.isFinite(crease) || crease<0 || crease>180) throw Error('Invalid crease angle in degrees')
    const n = vertices.length
    for (let i=0;i<n;i++) {
      const p = vertices[i]
      if (!Array.isArray(p) || p.length!==3 || ![p[0],p[1],p[2]].every(Number.isFinite))
        throw Error('Expected finite XYZ at vertex '+i)
    }
    const normals = new Float64Array(3*n), field = new Float64Array(3*n)
    const flags = new Uint32Array(n), csr = new Uint32Array(n+1)
    const links = Array.from({length:n},()=>new Map())
    const edgeMap = new Map(), seen = new Set(), faceNormals = []
    let area = 0
    for (let f=0;f<faces.length;f++) {
      const face = faces[f]
      if (!Array.isArray(face) || ![3,4].includes(face.length)) throw Error('Expected triangle or quad at face '+f)
      for (const i of face) if (!Number.isInteger(i) || i<0 || i>=n) throw Error('Invalid vertex index at face '+f)
      let key
      if (face.length===3 && n<=208063) {
        // Sort three indices without allocating a Set or string. n^3 fits
        // in the exact integer range, and quads always use string keys.
        const a=face[0], b=face[1], c=face[2]
        if (a===b || b===c || c===a) throw Error('Repeated vertex at face '+f)
        const lo=Math.min(a,b,c), hi=Math.max(a,b,c)
        key=(lo*n+(a+b+c-lo-hi))*n+hi
      } else {
        if (new Set(face).size!==face.length) throw Error('Repeated vertex at face '+f)
        key=face.slice().sort((a,b)=>a-b).join(',')
      }
      if (seen.has(key)) throw Error('Duplicate face '+f)
      seen.add(key)

      // Split quads along 0-2 for area. Check all corner Jacobians against the mean normal.
      const p = face.map(i=>vertices[i]), m = p.length
      const sides = p.map((a,j)=>sub(p[(j+1)%m],a))
      const corners = sides.map((s,j)=>cross(s,sides[(j+1)%m]))
      const sum = corners[0].slice()
      area += Math.hypot(...sum)/2
      if (m===4) {
        area += Math.hypot(...corners[2])/2
        for (let k=0;k<3;k++) sum[k] += corners[2][k]
      }
      const normal = unit(sum,'face '+f)
      if (!Number.isFinite(area) || corners.some(c=>!(dot(c,normal)>0)))
        throw Error('Degenerate, concave or folded face '+f)
      faceNormals.push(normal)
      for (let j=0;j<m;j++) {
        const a = face[j], b = face[(j+1)%m], prev = face[(j+m-1)%m]
        for (let k=0;k<3;k++) normals[3*a+k] += sum[k]
        const id = n<=94906265 ? Math.min(a,b)*n+Math.max(a,b) : Math.min(a,b)+','+Math.max(a,b)
        const edge = edgeMap.get(id)
        if (!edge) edgeMap.set(id,{a,b,faces:[f],feature:false})
        else {
          if (edge.faces.length===2) throw Error('Non-manifold edge '+Math.min(a,b)+','+Math.max(a,b))
          if (edge.a===a) throw Error('Inconsistent winding at edge '+Math.min(a,b)+','+Math.max(a,b))
          edge.faces.push(f)
        }
        links[a].set(prev,b)
      }
    }
    const edges = Array.from(edgeMap.values())
    const cos = Math.cos(crease*Math.PI/180)
    const features = Array.from({length:n},()=>[])
    const starts = new Int32Array(n).fill(-1)
    for (const edge of edges) {
      const {a,b,faces:[f,g]} = edge
      csr[a+1]++
      csr[b+1]++
      if (g===undefined) starts[b] = a
      edge.feature = g===undefined || dot(faceNormals[f],faceNormals[g])<cos-1e-12
      if (edge.feature) {
        features[a].push(b)
        features[b].push(a)
      }
    }
    const ids = new Uint32Array(2*edges.length)
    for (let i=0;i<n;i++) {
      const degree = csr[i+1]
      if (!degree) throw Error('Unused vertex '+i)
      csr[i+1] += csr[i]
      // A manifold link is one directed cycle, or one path starting at an incoming boundary.
      const open = starts[i]!==-1
      const start = open ? starts[i] : links[i].keys().next().value
      let v = start
      for (let j=csr[i];j<csr[i+1];j++) {
        if (v===undefined || (j>csr[i] && v===start)) throw Error('Non-manifold vertex '+i)
        ids[j] = v
        v = links[i].get(v)
      }
      if (v!==(open ? undefined : start)) throw Error('Non-manifold vertex '+i)
      const normal = unit(normals.subarray(3*i,3*i+3),'normal at vertex '+i)
      normals.set(normal,3*i)
      const rays = features[i].map(j=>unit(sub(vertices[j],vertices[i]),'edge'))
      let axis = [1,0,0]
      if (rays.length) {
        const smooth = rays.length===2 && dot(rays[0],rays[1])<=-cos+1e-12
        flags[i] = smooth ? 1 : 2
        axis = smooth ? sub(rays[0],rays[1]) : rays[0]
      }
      const project = x => {
        const d=dot(x,normal)
        return [x[0]-normal[0]*d,x[1]-normal[1]*d,x[2]-normal[2]*d]
      }
      let tangent = project(axis)
      if (Math.hypot(...tangent)<1e-8) tangent = project(Math.abs(normal[0])<0.9 ? [1,0,0] : [0,1,0])
      field.set(unit(tangent,'tangent at vertex '+i),3*i)
    }
    const visited = new Uint8Array(n)
    let components = 0
    for (let i=0;i<n;i++) {
      if (visited[i]) continue
      components++
      const stack = [i]
      visited[i] = 1
      while (stack.length) {
        const a = stack.pop()
        for (let j=csr[a];j<csr[a+1];j++) {
          const b = ids[j]
          if (!visited[b]) { visited[b]=1; stack.push(b) }
        }
      }
    }
    return {normals,csr,ids,field,flags,edges,components,euler:n-edges.length+faces.length,area}
  }
  globalThis.SurfaceTopology = {analyze}
  if (typeof module!=='undefined' && module.exports) module.exports = globalThis.SurfaceTopology
})()
