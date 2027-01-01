;(function () {
  'use strict'

  const limit = 120000
  function checkSize(vertices, triangles) {
    if (vertices > limit || triangles > limit)
      throw Error('Reduce modifiers to stay within 120,000 vertices and 120,000 triangles.')
  }

  function xyz(p) {
    return Array.isArray(p) && p.length === 3 &&
      [0,1,2].every(i => Number.isFinite(p[i]) && Math.abs(p[i]) <= 1e9)
  }

  function integer(value, min, max, label) {
    if (!Number.isInteger(value) || value < min || value > max)
      throw Error(label+' must be an integer from '+min+' to '+max+'.')
    return value
  }

  // apply() owns its copy of the mesh, so copies can be appended in place.
  function repeat(mesh, count, transform, reverse) {
    const {vertices, triangles} = mesh
    const n = vertices.length, m = triangles.length
    checkSize(n*count, m*count)
    for (let k=1; k<count; k++) {
      for (let i=0; i<n; i++) vertices.push(transform(vertices[i],k))
      const base = k*n
      for (let i=0; i<m; i++) {
        const [a,b,c] = triangles[i]
        triangles.push(reverse ? [base+a,base+c,base+b] : [base+a,base+b,base+c])
      }
    }
    return mesh
  }

  function mirror(mesh, {axis='X', offset=0}) {
    const j = ['X','Y','Z'].indexOf(axis)
    if (j < 0 || !Number.isFinite(offset)) throw Error('Use an X, Y or Z mirror plane with a finite offset.')
    return repeat(mesh, 2, p => p.map((x,i) => i===j ? 2*offset-x : x), true)
  }

  function array(mesh, {count=2, offset}) {
    integer(count,1,limit,'Array count')
    if (!xyz(offset)) throw Error('Use a finite XYZ array offset.')
    return repeat(mesh, count, (p,k) => p.map((x,i) => x+k*offset[i]), false)
  }

  function mean(points, ids) {
    const sum = [0,0,0]
    for (const i of ids) {
      const p = points[i]
      for (let j=0; j<3; j++) sum[j] += p[j]
    }
    return sum.map(x => x/ids.length)
  }

  function smooth({vertices, triangles}, {iterations=1, strength=0.5}) {
    integer(iterations,0,100,'Smooth iterations')
    if (!Number.isFinite(strength) || strength < 0 || strength > 1)
      throw Error('Use a smoothing strength between 0 and 1.')
    const adjacent = vertices.map(() => new Set())
    for (const [a,b,c] of triangles) {
      adjacent[a].add(b).add(c)
      adjacent[b].add(c).add(a)
      adjacent[c].add(a).add(b)
    }
    const neighbors = adjacent.map(s => [...s])
    for (let k=0; k<iterations; k++) {
      vertices = vertices.map((p,i) => {
        if (!neighbors[i].length) return p
        const q = mean(vertices,neighbors[i])
        return p.map((x,j) => x+strength*(q[j]-x))
      })
    }
    return {vertices, triangles}
  }

  // The vertex limit makes this unordered edge key unique and exactly representable.
  const key = (a,b) => Math.min(a,b)*limit+Math.max(a,b)
  function collectEdges(faces) {
    const edges = new Map()
    faces.forEach((face,f) => {
      face.forEach((a,i) => {
        const b = face[(i+1)%face.length], id = key(a,b)
        const edge = edges.get(id)
        if (!edge) edges.set(id,{a,b,f})
        else if (edge.g !== undefined) throw Error('Each edge must have at most two incident faces.')
        else {
          edge.g = f
          edge.flipped = edge.a === a
        }
      })
    })
    return edges
  }

  function refine(points, faces) {
    const edges = collectEdges(faces)
    checkSize(points.length+faces.length+edges.size, 2*faces.length*faces[0].length)
    const incident = points.map(() => [])
    const neighbors = points.map(() => [])
    const boundary = points.map(() => [])
    const centers = faces.map((face,f) => {
      for (const a of face) incident[a].push(f)
      return mean(points,face)
    })
    for (const {a,b,g} of edges.values()) {
      neighbors[a].push(b)
      neighbors[b].push(a)
      if (g === undefined) {
        boundary[a].push(b)
        boundary[b].push(a)
      }
    }

    const vertices = points.map((p,i) => {
      const rim = boundary[i], n = neighbors[i].length
      if (!n) return p
      if (rim.length) {
        if (rim.length !== 2) throw Error('Subdivision requires a continuous boundary at each rim vertex.')
        return p.map((x,j) => (6*x+points[rim[0]][j]+points[rim[1]][j])/8)
      }
      // Catmull-Clark: twice the average edge midpoint equals P + average neighbor.
      const F = mean(centers,incident[i]), N = mean(points,neighbors[i])
      return p.map((x,j) => (F[j]+N[j]+(n-2)*x)/n)
    })
    for (const center of centers) vertices.push(center)
    for (const edge of edges.values()) {
      const {a,b,f,g} = edge
      const q = points[a].map((x,j) => g === undefined ? (x+points[b][j])/2 :
        (x+points[b][j]+centers[f][j]+centers[g][j])/4)
      edge.index = vertices.push(q)-1
    }
    const quads = []
    faces.forEach((face,f) => {
      const n = face.length
      const sides = face.map((a,i) => edges.get(key(a,face[(i+1)%n])).index)
      face.forEach((a,i) => quads.push([a,sides[i],points.length+f,sides[(i+n-1)%n]]))
    })
    return {vertices, faces:quads}
  }

  function subdivision(mesh, {iterations=1}) {
    integer(iterations,0,8,'Subdivision iterations')
    if (!iterations) return mesh
    let {vertices, triangles:faces} = mesh
    checkSize(vertices.length, faces.length*6*4**(iterations-1))
    for (let k=0; k<iterations; k++) {
      ({vertices,faces} = refine(vertices,faces))
    }
    const triangles = []
    for (const [a,b,c,d] of faces) triangles.push([a,b,c],[a,c,d])
    return {vertices, triangles}
  }

  function solidify(mesh, {thickness=1}) {
    if (!Number.isFinite(thickness) || thickness === 0) throw Error('Use a finite nonzero thickness.')
    const {vertices, triangles} = mesh
    const n = vertices.length, m = triangles.length
    checkSize(2*n,2*m)
    const rim = []
    for (const edge of collectEdges(triangles).values()) {
      if (edge.flipped) throw Error('Orient adjacent faces consistently before solidifying.')
      if (edge.g === undefined) rim.push(edge)
    }
    checkSize(2*n,2*(m+rim.length))

    // Accumulate angle-weighted normals, then move the second sheet inward.
    const normals = vertices.map(() => [0,0,0]), weights = new Float64Array(n)
    for (const face of triangles) {
      const edges = face.map((i,k) => vertices[face[(k+1)%3]].map((v,j) => v-vertices[i][j]))
      const [[x,y,z],[u,v,w]] = edges
      const cross = [y*w-z*v,z*u-x*w,x*v-y*u], area = Math.hypot(...cross)
      if (!area) continue
      face.forEach((i,k) => {
        const next = edges[k], prev = edges[(k+2)%3]
        const angle = Math.atan2(area,-(next[0]*prev[0]+next[1]*prev[1]+next[2]*prev[2]))
        for (let j=0; j<3; j++) normals[i][j] += angle*cross[j]/area
        weights[i] += angle
      })
    }
    for (let i=0; i<n; i++) {
      const normal = normals[i], length = Math.hypot(...normal)
      if (!(length > 1e-9*weights[i])) throw Error('Solidify requires a defined normal at each vertex.')
      // The mean cosine between the vertex and face normals sets the offset
      // that keeps the wall thickness at folds. Cap it on very sharp folds.
      const ratio = weights[i]/length, offset = thickness*(ratio > 1+1e-12 ? Math.min(4,ratio) : 1)
      vertices.push(vertices[i].map((x,j) => x-offset*normal[j]/length))
    }
    for (let i=0; i<m; i++) {
      const [a,b,c] = triangles[i]
      triangles.push([n+a,n+c,n+b])
    }
    for (const {a,b} of rim) triangles.push([b,a,n+a],[b,n+a,n+b])
    if (thickness < 0) for (const face of triangles) face.reverse()
    return mesh
  }

  const operations = {mirror,array,smooth,subdivision,solidify}
  function apply(mesh, modifiers=[]) {
    if (!Array.isArray(mesh?.vertices) || !mesh.vertices.length ||
        !Array.isArray(mesh.triangles) || !mesh.triangles.length)
      throw Error('Modifiers require a triangle mesh.')
    if (!Array.isArray(modifiers)) throw Error('Expected a modifier list.')
    const {vertices,triangles} = mesh
    checkSize(vertices.length,triangles.length)
    for (const p of vertices) if (!xyz(p)) throw Error('Expected finite XYZ coordinates within ±1e9 mm.')
    for (const t of triangles) {
      if (!Array.isArray(t) || t.length !== 3 || new Set(t).size !== 3 ||
          ![0,1,2].every(j => Number.isInteger(t[j]) && t[j]>=0 && t[j]<vertices.length))
        throw Error('Each triangle needs three distinct vertex indices in range.')
    }
    let result = {vertices:vertices.map(p => p.slice()), triangles:triangles.map(t => t.slice())}
    for (const mod of modifiers) {
      if (mod?.enabled === false) continue
      if (typeof mod?.type !== 'string' || !Object.hasOwn(operations,mod.type))
        throw Error('Unknown mesh modifier.')
      result = operations[mod.type](result,mod)
      if (!result.vertices.every(xyz)) throw Error('Modifier exceeds ±1e9 mm.')
    }
    return result
  }

  const api = {apply}
  if (typeof module !== 'undefined') module.exports = api
  else globalThis.GFEMModifiers = api
})()
