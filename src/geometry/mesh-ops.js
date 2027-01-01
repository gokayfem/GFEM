;(()=>{
  'use strict'

  const limit = 120000
  const key = (a,b) => Math.min(a,b)*limit + Math.max(a,b)
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross = ([x,y,z],[u,v,w]) => [y*w-z*v,z*u-x*w,x*v-y*u]
  const normal = (a,b,c) => cross(sub(b,a),sub(c,a))
  function unit(p) {
    const length = Math.hypot(...p)
    if (!length) throw Error('Remove degenerate faces before modifying the mesh.')
    return p.map(x => x/length)
  }

  function topology({vertices,triangles}) {
    const edges = new Map()
    const normals = triangles.map((face,f) => {
      for (let j=0;j<3;j++) {
        const a = face[j], b = face[(j+1)%3], id = key(a,b)
        const e = edges.get(id)
        if (!e) edges.set(id,{a,b,i:f*3+j})
        else if (e.j !== undefined || a === e.a)
          throw Error('Use consistently oriented faces with at most two faces per edge.')
        else e.j = f*3+j
      }
      return unit(normal(...face.map(i => vertices[i])))
    })
    return {edges,normals}
  }

  const next = i => i%3 === 2 ? i-2 : i+1
  function bevel(mesh,{width=1}) {
    if (!Number.isFinite(width) || width<=0) throw Error('Use a positive finite bevel width.')
    const {edges,normals} = topology(mesh)
    const {vertices:points,triangles:faces} = mesh
    const parent = Int32Array.from({length:faces.length*3},(_,i)=>i)
    function root(i) {
      while (parent[i]!==i) i = parent[i] = parent[parent[i]]
      return i
    }
    // Weld coplanar face corners first so a triangulation diagonal never gets a bevel.
    const cuts = []
    for (const e of edges.values()) {
      const {i,j} = e
      if (j===undefined) continue
      if (dot(normals[Math.floor(i/3)],normals[Math.floor(j/3)]) > 1-1e-10) {
        parent[root(i)] = root(next(j))
        parent[root(j)] = root(next(i))
      } else cuts.push(e)
    }
    if (!cuts.length) return mesh
    if (faces.length+2*cuts.length>limit) throw Error('Reduce geometry before beveling to stay within 120,000 triangles.')

    const corners = new Map(), origins = [], offsets = [], links = []
    const triangles = faces.map((face,f) => face.map((v,k) => {
      const id = root(3*f+k)
      if (!corners.has(id)) {
        corners.set(id,origins.length)
        origins.push(points[v])
        offsets.push([])
      }
      return corners.get(id)
    }))
    if (origins.length>limit) throw Error('Reduce geometry before beveling to stay within 120,000 vertices.')
    const index = i => corners.get(root(i))
    // Move each planar corner to the intersection of its two offset edge lines.
    for (const {a,b,i,j} of cuts) {
      const dir = unit(sub(points[b],points[a]))
      const left = cross(normals[Math.floor(i/3)],dir)
      const right = cross(dir,normals[Math.floor(j/3)])
      const u = index(i), v = index(next(i)), w = index(j), x = index(next(j))
      offsets[u].push(left)
      offsets[v].push(left)
      offsets[w].push(right)
      offsets[x].push(right)
      triangles.push([v,u,x],[v,x,w])
      links[x] = u
      links[v] = w
    }
    let amount = width
    const deltas = offsets.map(([p,q]) => {
      if (!p || !q) return p || [0,0,0]
      const scale = 1+dot(p,q)
      if (scale<1e-12) throw Error('Bevel corner is too acute.')
      return p.map((x,j)=>(x+q[j])/scale)
    })
    // Limit the inset before neighboring corners pass each other along an edge.
    for (let f=0;f<faces.length;f++) {
      const face = triangles[f]
      for (let k=0;k<3;k++) {
        const a = face[k], b = face[(k+1)%3]
        const edge = sub(origins[b],origins[a])
        const closing = dot(edge,sub(deltas[a],deltas[b]))
        if (closing>0) amount = Math.min(amount,0.95*dot(edge,edge)/closing)
      }
    }
    let vertices
    for (let attempt=0;attempt<20;attempt++,amount/=2) {
      vertices = origins.map((p,i)=>p.map((x,j)=>x+amount*deltas[i][j]))
      if (faces.every((_,i)=>dot(normal(...triangles[i].map(v=>vertices[v])),normals[i])>0)) break
      if (attempt===19) throw Error('Reduce the bevel width for these faces.')
    }
    // The unpaired ends of the strips trace oriented corner holes. Open chains
    // terminate on the original boundary and must remain open.
    for (let start=0;start<links.length;start++) {
      const ring = []
      let i = start
      while (links[i]!==undefined) {
        ring.push(i)
        const to = links[i]
        links[i] = undefined
        i = to
      }
      if (i!==start || ring.length<3) continue
      if (ring.length===3) triangles.push(ring)
      else {
        const center = [0,0,0]
        for (const v of ring) for (let j=0;j<3;j++) center[j]+=vertices[v][j]/ring.length
        const c = vertices.push(center)-1
        ring.forEach((v,k)=>triangles.push([c,v,ring[(k+1)%ring.length]]))
      }
      if (vertices.length>limit || triangles.length>limit)
        throw Error('Reduce geometry before beveling to stay within 120,000 vertices and triangles.')
    }
    if (amount<width*(1-1e-9))
      return {vertices,triangles,warnings:['Bevel width reduced from '+Number(width.toPrecision(5))+' mm to '+
        Number(amount.toPrecision(5))+' mm to fit the faces.']}
    return {vertices,triangles}
  }

  // Sum squared distances to the incident planes for a displacement along d.
  function cost(q,[x,y,z]) {
    return Math.max(0,q[0]*x*x+q[1]*y*y+q[2]*z*z+2*(q[3]*x*y+q[4]*x*z+q[5]*y*z))
  }

  function decimate(mesh,{ratio=0.5}) {
    if (!Number.isFinite(ratio) || ratio<0 || ratio>1) throw Error('Use a decimation ratio between 0 and 1.')
    const vertices = mesh.vertices.slice()
    let triangles = mesh.triangles.slice()
    const target = Math.max(1,Math.round(triangles.length*ratio))
    if (target>=triangles.length) return mesh
    // Rebuild candidates in batches. Endpoints may participate only once per pass.
    for (let pass=0;pass<32 && triangles.length>target;pass++) {
      const {edges,normals} = topology({vertices,triangles})
      const incident = vertices.map(()=>new Set())
      const quadrics = vertices.map(()=>[0,0,0,0,0,0])
      const boundary = new Uint8Array(vertices.length)
      triangles.forEach((face,f)=>{
        const [x,y,z] = normals[f]
        const q = [x*x,y*y,z*z,x*y,x*z,y*z]
        for (const a of face) {
          incident[a].add(f)
          for (let j=0;j<6;j++) quadrics[a][j]+=q[j]
        }
      })
      const queue = []
      for (const e of edges.values()) {
        const {a,b,j} = e
        if (j===undefined) boundary[a] = boundary[b] = 1
        const d = sub(vertices[b],vertices[a])
        const u = cost(quadrics[a],d), v = cost(quadrics[b],d)
        e.t = u+v>1e-12*dot(d,d) ? v/(u+v) : 0.5
        e.score = u*e.t**2+v*(1-e.t)**2+0.001*dot(d,d)
        queue.push(e)
      }
      queue.sort((a,b)=>a.score-b.score)
      const used = new Uint8Array(vertices.length)
      let remaining = triangles.length
      for (const {a,b,j,t} of queue) {
        if (remaining<=target) break
        if (used[a] || used[b] || (j!==undefined && (boundary[a] || boundary[b]))) continue
        // Avoid repeatedly traversing a very large fan for every spoke.
        if (incident[a].size+incident[b].size>512) continue
        const p = vertices[a].map((x,k)=>x+t*(vertices[b][k]-x))
        const fan = new Set([...incident[a],...incident[b]])
        const seen = new Set(), neighbors = new Set()
        let valid = true, removed = 0
        // Check the link condition, duplicate triangles (tetrahedra), and flips.
        for (const f of fan) {
          const other = triangles[f].filter(v=>v!==a && v!==b)
          if (other.length===1) { removed++; continue }
          const [u,v] = other, id = key(u,v)
          const n = normal(...triangles[f].map(k=>k===a||k===b ? p : vertices[k]))
          if (seen.has(id) || dot(n,normals[f])<=1e-8*Math.hypot(...n)) { valid=false; break }
          seen.add(id)
          neighbors.add(u).add(v)
        }
        if (!valid || !seen.size || neighbors.size!==seen.size+(j===undefined ? 1 : 0)) continue
        vertices[a] = p
        used[a] = used[b] = 1
        for (const f of fan) {
          const face = triangles[f]
          if (face.includes(a) && face.includes(b)) {
            for (const v of face) incident[v].delete(f)
            triangles[f] = null
          } else triangles[f] = face.map(v=>v===b ? a : v)
        }
        remaining-=removed
      }
      if (remaining===triangles.length) break
      triangles = triangles.filter(Boolean)
    }
    const map = new Map(), points = []
    for (const face of triangles) for (const v of face)
      if (!map.has(v)) map.set(v,points.push(vertices[v])-1)
    return {vertices:points,triangles:triangles.map(face=>face.map(v=>map.get(v)))}
  }

  function apply(mesh,modifier) {
    switch (modifier.type) {
      case 'bevel': return bevel(mesh,modifier)
      case 'decimate': return decimate(mesh,modifier)
      case 'remesh': return (typeof module!=='undefined' ? require('./remesh') : globalThis.GFEMSurfaceRemesh).build(mesh,modifier.resolution)
      default: throw Error('Unknown mesh operation.')
    }
  }
  if (typeof module!=='undefined') module.exports = {apply}
  else globalThis.GFEMMeshOps = {apply}
})()
