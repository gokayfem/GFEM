;(function () {
  'use strict'

  function vector(v, label) {
    if (!Array.isArray(v) || v.length !== 3 || ![v[0], v[1], v[2]].every(Number.isFinite))
      throw Error('Expected three finite coordinates for ' + label)
    return v
  }

  function positive(n, label) {
    if (!Number.isFinite(n) || n <= 0) throw Error('Expected positive ' + label)
    return n
  }

  function primitive(shape, index) {
    if (!shape || typeof shape !== 'object') throw Error('Invalid implicit shape')
    const {type, op = 'union', blend = 0} = shape
    if (!['union', 'subtract', 'intersect'].includes(op) || (!index && op !== 'union'))
      throw Error('Use union first, then union, subtract or intersect')
    if (!Number.isFinite(blend) || blend < 0) throw Error('Invalid implicit blend radius')

    let lo, hi, distance, thickness, nearEdge, growth = [1,1,1]
    if (type === 'capsule') {
      const a = vector(shape.a, 'capsule start'), b = vector(shape.b, 'capsule end')
      const r = positive(shape.radius, 'capsule radius')
      thickness = 2*r
      lo = a.map((v, i) => Math.min(v, b[i]) - r)
      hi = a.map((v, i) => Math.max(v, b[i]) + r)
      const [u, v, w] = b.map((n, i) => n - a[i])
      const length2 = u*u + v*v + w*w
      distance = (x, y, z) => {
        x -= a[0]; y -= a[1]; z -= a[2]
        const t = length2 ? Math.max(0, Math.min(1, (x*u + y*v + z*w) / length2)) : 0
        x -= t*u; y -= t*v; z -= t*w
        return Math.sqrt(x*x+y*y+z*z) - r
      }
    } else {
      const center = vector(shape.center === undefined ? [0, 0, 0] : shape.center, 'center')
      const [cx, cy, cz] = center
      let extents
      if (type === 'torus') {
        const r = positive(shape.radius, 'torus radius'), t = positive(shape.tube, 'tube radius')
        if (t >= r) throw Error('Torus tube must be smaller than its major radius')
        extents = [r+t, r+t, t]
        distance = (x, y, z) => {
          x -= cx; y -= cy; z -= cz
          const q = Math.sqrt(x*x+y*y)-r
          return Math.sqrt(q*q+z*z) - t
        }
      } else if (type === 'box' || type === 'ellipsoid') {
        extents = vector(shape.radii, 'radii').map(r => positive(r, 'half extent'))
        const [rx, ry, rz] = extents
        const scale = Math.min(rx, ry, rz)
        if (type === 'box') {
          // A single dominant plane is smooth, including a blended hole
          // through the middle of that face. Protect only competing planes.
          nearEdge = (x,y,z,pad) => {
            x = Math.abs(x-cx)-rx; y = Math.abs(y-cy)-ry; z = Math.abs(z-cz)-rz
            const limit = Math.max(x,y,z)-pad
            return (x >= limit) + (y >= limit) + (z >= limit) >= 2
          }
          distance = (x, y, z) => {
            x = Math.abs(x-cx)-rx; y = Math.abs(y-cy)-ry; z = Math.abs(z-cz)-rz
            const plane = Math.max(x, y, z)
            if (plane <= 0) return plane
            x = Math.max(x,0); y = Math.max(y,0); z = Math.max(z,0)
            return Math.sqrt(x*x+y*y+z*z)
          }
        } else {
          // Clamping against the box planes would crease smooth blends.
          growth = extents.map(r => r/scale)
          distance = (x, y, z) => {
            x = (x-cx)/rx; y = (y-cy)/ry; z = (z-cz)/rz
            return scale*(Math.sqrt(x*x+y*y+z*z) - 1)
          }
        }
      } else throw Error('Unknown implicit primitive')
      thickness = 2*Math.min(...extents)
      lo = center.map((n, i) => n - extents[i])
      hi = center.map((n, i) => n + extents[i])
    }
    return {op, blend, lo, hi, distance, thickness, nearEdge, growth}
  }

  function minimum(a, b, k) {
    const h = k > 0 ? Math.max(0, 1 - Math.abs(a-b)/k) : 0
    return Math.min(a, b) - k*h*h/4
  }

  function build(recipe) { return sample(recipe, true) }

  function sample(recipe, retry) {
    if (!recipe || recipe.kind !== 'implicit') throw Error('Expected an implicit recipe')
    const {resolution = 32, shapes} = recipe
    if (!Number.isInteger(resolution) || resolution < 12 || resolution > 60)
      throw Error('Implicit resolution must be an integer from 12 to 60')
    if (!Array.isArray(shapes) || !shapes.length || shapes.length > 64)
      throw Error('Expected 1 to 64 implicit shapes')
    const parts = Array.from(shapes, primitive)
    // Each smooth union lowers the field by at most blend/4. Walk backwards
    // so each primitive pays only for the unions that can expand it. A scaled
    // ellipsoid's level sets grow faster along its longer axes.
    const lo = [Infinity,Infinity,Infinity], hi = [-Infinity,-Infinity,-Infinity]
    let margin = 0
    for (let i = parts.length-1; i >= 0; i--) {
      const p = parts[i]
      if (p.op !== 'union') continue
      if (i) margin += p.blend/4
      for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], p.lo[j] - p.growth[j]*margin)
        hi[j] = Math.max(hi[j], p.hi[j] + p.growth[j]*margin)
      }
    }
    const spans = hi.map((v, i) => v-lo[i])
    const step = positive(Math.max(...spans)/resolution, 'implicit grid spacing')
    const axes = spans.map((span, i) => {
      if (!(span > 0) || Math.max(Math.abs(lo[i]), Math.abs(hi[i]))*Number.EPSILON > step*1e-7)
        throw Error('Implicit bounds exceed coordinate precision')
      // Offset the lattice so that bounds, which are often flat faces, fall
      // inside cells and leave room to recover their edges.
      const count = Math.ceil(span/step) + 5
      return Array.from({length: count}, (_, j) => lo[i]+span/2+(j-(count-1)/2+0.37)*step)
    })
    const [X, Y, Z] = axes, nx = X.length, ny = Y.length, layer = nx*ny
    const values = new Float64Array(layer*Z.length)
    function field(x,y,z, detect = false) {
      let d = parts[0].distance(x, y, z)
      const pad = 2*step
      let sharp = detect && parts[0].nearEdge?.(x,y,z,pad)
      for (let i = 1; i < parts.length; i++) {
        const p = parts[i], f = p.distance(x, y, z)
        if (detect) {
          // Positive margin favors the previous surface. Keep a crease
          // only while that branch can influence this neighborhood.
          const delta = p.op === 'union' ? f-d : p.op === 'subtract' ? d+f : d-f
          const reach = pad+p.blend
          sharp = (sharp && delta >= -reach) ||
            (delta <= reach && p.nearEdge?.(x,y,z,pad)) ||
            (!p.blend && Math.abs(delta) <= pad)
        }
        d = p.op === 'union' ? minimum(d, f, p.blend)
          : -minimum(-d, p.op === 'subtract' ? f : -f, p.blend)
      }
      if (!Number.isFinite(d)) throw Error('Invalid implicit field value')
      return detect ? !!sharp : d
    }
    let cursor = 0
    for (const z of Z) for (const y of Y) for (const x of X) values[cursor++] = field(x,y,z)

    const vertices = [], triangles = [], edges = new Map(), cells = []
    function cut(a, b) {
      const key = Math.min(a,b)*values.length + Math.max(a,b)
      if (edges.has(key)) return edges.get(key)
      const x0 = X[a%nx], y0 = Y[Math.floor(a/nx)%ny], z0 = Z[Math.floor(a/layer)]
      const dx = X[b%nx]-x0, dy = Y[Math.floor(b/nx)%ny]-y0, dz = Z[Math.floor(b/layer)]-z0
      // Linear interpolation misses the surface where the field bends inside
      // an edge, so refine with safeguarded regula falsi (Illinois variant).
      let t0 = 0, t1 = 1, f0 = values[a], f1 = values[b], side = 0
      let t = f0/(f0-f1)
      for (let i = 0; i < 10; i++) {
        const f = field(x0+dx*t, y0+dy*t, z0+dz*t)
        if (Math.abs(f) <= 1e-4*step || t1-t0 < 1e-5) break
        if ((f < 0) === (values[a] < 0)) {
          t0 = t; f0 = f
          if (side > 0) f1 /= 2
          side = 1
        } else {
          t1 = t; f1 = f
          if (side < 0) f0 /= 2
          side = -1
        }
        t = t0 + (t1-t0)*f0/(f0-f1)
      }
      // Keep exact zeros outside and crossings strictly inside each lattice edge.
      t = Math.max(1e-4, Math.min(1-1e-4, t))
      const id = vertices.length
      if (id >= 200000) throw Error('Implicit surface too large, lower the resolution')
      vertices.push([x0+dx*t, y0+dy*t, z0+dz*t])
      edges.set(key, id)
      return id
    }

    // Six positively oriented tetrahedra sharing the cube body diagonal.
    // The same face diagonals are used by neighboring cells.
    const ring = [1, 1+nx, nx, nx+layer, layer, layer+1, 1]
    const corners = [0, 1, nx, nx+1, layer, layer+1, layer+nx, layer+nx+1]
    for (let k = 0; k < Z.length-1; k++) for (let j = 0; j < ny-1; j++) {
      for (let i = 0; i < nx-1; i++) {
        const base = i+j*nx+k*layer
        if (corners.every(c => (values[base+c] < 0) === (values[base] < 0))) continue
        cells.push(triangles.length)
        for (let s = 0; s < 6; s++) {
          const inside = [], outside = []
          let swaps = 0
          for (const v of [base, base+ring[s], base+ring[s+1], base+corners[7]]) {
            if (values[v] < 0) {
              swaps += outside.length
              inside.push(v)
            } else outside.push(v)
          }
          if (!inside.length || !outside.length) continue
          // Account for permutation parity when grouping negative vertices first.
          const face = (a,b,c) => triangles.push(swaps%2 ? [a,c,b] : [a,b,c])
          const [a,b,c] = inside, [u,v,w] = outside
          const p = cut(a,u)
          if (inside.length === 1) face(p, cut(a,v), cut(a,w))
          else if (inside.length === 3) face(p, cut(b,u), cut(c,u))
          else {
            const q = cut(b,v)
            face(p, cut(a,v), q)
            face(p, q, cut(b,u))
          }
        }
      }
    }
    if (!retry && (!triangles.length || triangles.length > 120000)) return null
    if (!triangles.length) throw Error('Empty implicit surface, check shapes or increase resolution')
    const warnings = []
    parts.forEach((part, i) => {
      if (step > part.thickness)
        warnings.push(`Grid spacing exceeds the thickness of shape ${i+1} (${shapes[i].type}). The mesh may miss this feature. Try increasing resolution.`)
    })
    // A fast change in the field normal alone does not identify a crease.
    // Keep crease recovery local to boxes and unblended Boolean operations.
    const hard = parts.some((p,i) => p.nearEdge || (i && !p.blend))
    const nearHard = ([x,y,z]) => hard && field(x,y,z,true)
    const h = step*0.001
    const gradient = ([x,y,z]) => [
      field(x+h,y,z)-field(x-h,y,z),field(x,y+h,z)-field(x,y-h,z),field(x,y,z+h)-field(x,y,z-h)
    ]
    cells.push(triangles.length)
    const gradients = vertices.map(gradient)
    let surface = hard
      ? restoreCreases(vertices, triangles, gradients, cells, field, gradient, step, nearHard)
      : {vertices, triangles, gradients}
    const mixed = hard && parts.some((p,i) => i && p.blend)
    if (!hard || mixed) {
      const fixed = surface.vertices.map(nearHard)
      const fitted = fitCurves(surface, fixed, field, gradient, h, step)
      if (fitted) surface = fitted
      else {
        if (!retry) return null
        // A coarse cell can span opposite walls. Resample at most once.
        if (!hard && resolution < 60 && triangles.length <= 120000) {
          const finer = Math.min(60, Math.max(32, Math.ceil(resolution*1.5)))
          const next = sample({...recipe, resolution: finer}, false)
          if (next) {
            next.warnings.push('Increased implicit sampling to '+finer+' to resolve tight curvature.')
            return next
          }
        }
        warnings.push('Could not resolve tight curvature. Check the mesh or increase the blend radius.')
      }
    }
    const cornerNormals = hard ? shadeCorners(surface, field, step, nearHard) : []
    return {...surface, cornerNormals, warnings}
  }

  const sub = (a, b) => [a[0]-b[0], a[1]-b[1], a[2]-b[2]]
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
  const norm = a => Math.sqrt(dot(a, a))
  const unit = a => { const d = norm(a); return d > 0 ? [a[0]/d, a[1]/d, a[2]/d] : [0, 0, 0] }
  const along = (a, d, t) => [a[0]+d[0]*t, a[1]+d[1]*t, a[2]+d[2]*t]

  // Marching tetrahedra give consistent connectivity, but crossing positions
  // can cluster on one lattice corner. Redistribute them on the zero set
  // before adding samples where a curved strip turns through a large angle.
  function fitCurves({vertices, triangles}, fixed, field, gradient, h, step) {
    if (triangles.length > 120000) return null
    function project(p, axis) {
      let q = p
      for (let i = 0; i < 5; i++) {
        const f = field(...q)
        if (Math.abs(f) <= step*1e-6) return q
        const g = gradient(q), dir = axis || g, d = dot(g, dir)
        if (d < h*h*1e-6) break
        q = along(q, dir, -2*h*f/d)
        if (norm(sub(q, p)) > step*0.75) break
      }
      return null
    }
    function relax() {
      const sums = vertices.map(() => [0,0,0,0])
      for (const t of triangles) for (let k = 0; k < 3; k++) {
        // In a closed oriented mesh each directed half-edge occurs once.
        const s = sums[t[k]], v = vertices[t[(k+1)%3]]
        s[0] += v[0]; s[1] += v[1]; s[2] += v[2]; s[3]++
      }
      vertices = vertices.map((p, i) => {
        if (fixed[i]) return p
        const s = sums[i], m = [s[0]/s[3], s[1]/s[3], s[2]/s[3]]
        return project(along(p, sub(m, p), 0.62)) || p
      })
    }
    for (let j = 0; j < 4; j++) relax()
    for (let pass = 0; pass < 6; pass++) {
      const ns = vertices.map(p => unit(gradient(p)))
      // One midpoint per undirected edge. Both neighbors must use it to
      // avoid T-junctions. Each split adds two triangles to a closed mesh.
      const count = vertices.length, mid = new Map()
      const key = (a,b) => Math.min(a,b)*count + Math.max(a,b)
      for (const t of triangles) for (let i = 0; i < 3; i++) {
        const a = t[i], b = t[(i+1)%3]
        if (a > b || fixed[a] || fixed[b] || dot(ns[a], ns[b]) > 0.97) continue
        // Follow the bisector so the midpoint stays on the same fillet.
        const axis = unit(along(ns[a], ns[b], 1))
        const p = project(along(vertices[a], sub(vertices[b], vertices[a]), 0.5), axis)
        if (!p) continue
        mid.set(key(a,b), vertices.length)
        vertices.push(p)
      }
      if (!mid.size) break
      if (triangles.length + mid.size*2 > 120000) { vertices.length = count; break }
      const next = []
      const length = (a,b) => norm(sub(vertices[a], vertices[b]))
      for (const t of triangles) {
        const m = t.map((a,i) => mid.get(key(a,t[(i+1)%3])))
        const n = m.filter(Boolean).length
        if (!n) { next.push(t); continue }
        // Rotate cyclically to put the first marked edge at a-b. For two
        // splits, b is the shared corner. Keep the shorter quad diagonal.
        const i = n === 2 ? (m.indexOf(undefined)+1)%3 : m.findIndex(Boolean)
        const a = t[i], b = t[(i+1)%3], c = t[(i+2)%3]
        const u = m[i], v = m[(i+1)%3], w = m[(i+2)%3]
        if (n === 1) next.push([a,u,c], [u,b,c])
        else {
          next.push([u,b,v])
          if (n === 3) next.push([v,c,w], [w,a,u], [u,v,w])
          else if (length(a,v) < length(u,c)) next.push([a,u,v], [a,v,c])
          else next.push([a,u,c], [u,v,c])
        }
      }
      triangles = next
      relax()
      relax()
    }
    // Reject folds and intersections before replacing the sampled surface.
    const gradients = vertices.map(gradient), ns = gradients.map(unit)
    for (const t of triangles) {
      if (t.some(i => fixed[i])) continue
      const [a,b,c] = t.map(i => vertices[i])
      const n = unit(cross(sub(b,a), sub(c,a)))
      if (t.some(i => dot(n, ns[i]) < 0.75)) return null
    }
    const crossings = typeof module !== 'undefined' ? require('../print/intersections') : globalThis.PrintIntersections
    if (!crossings) return null
    const report = crossings.check({vertices, faces: triangles})
    if (!report.complete || report.pairs) return null
    return {vertices, triangles, gradients}
  }

  // Least-squares intersection of tangent planes. Directions the planes leave
  // open, such as along a straight crease, stay at the centroid m.
  function solve(points, normals, m, step) {
    const A = [[0,0,0],[0,0,0],[0,0,0]], r = [0,0,0], E = [[1,0,0],[0,1,0],[0,0,1]]
    points.forEach((p, k) => {
      const n = normals[k], d = dot(n, sub(p, m))
      for (let i = 0; i < 3; i++) {
        r[i] += n[i]*d
        for (let j = 0; j < 3; j++) A[i][j] += n[i]*n[j]
      }
    })
    for (let sweep = 0; sweep < 8; sweep++) for (const [i, j] of [[0,1],[0,2],[1,2]]) {
      if (Math.abs(A[i][j]) < 1e-12) continue
      const theta = (A[j][j]-A[i][i])/(2*A[i][j])
      const t = (theta < 0 ? -1 : 1)/(Math.abs(theta)+Math.sqrt(theta*theta+1))
      const c = 1/Math.sqrt(t*t+1), s = t*c
      for (const M of [A, E]) for (let k = 0; k < 3; k++) {
        const u = M[k][i], v = M[k][j]
        M[k][i] = c*u-s*v; M[k][j] = s*u+c*v
      }
      for (let k = 0; k < 3; k++) {
        const u = A[i][k], v = A[j][k]
        A[i][k] = c*u-s*v; A[j][k] = s*u+c*v
      }
    }
    const top = Math.max(A[0][0], A[1][1], A[2][2])
    let x = [0,0,0]
    for (let i = 0; i < 3; i++) {
      if (A[i][i] < 0.04*top) continue
      const axis = [E[0][i], E[1][i], E[2][i]]
      x = along(x, axis, dot(axis, r)/A[i][i])
    }
    return norm(x) <= 1.2*step ? along(m, x, 1) : null
  }

  // Lattice crossings bevel every sharp edge. Following extended marching
  // cubes, each cell crossed by a crease gets one vertex where its tangent
  // planes meet, and diagonals between such vertices are turned onto the crease.
  function restoreCreases(vertices, triangles, gradients, cells, field, gradient, step, nearHard) {
    const SHARP = 0.82
    const at = q => field(q[0], q[1], q[2])
    // A tight stencil keeps samples beside a crease on their own side.
    const e = 1e-3*step
    const slope = ([x,y,z]) => [(field(x+e,y,z)-field(x-e,y,z))/(2*e), (field(x,y+e,z)-field(x,y-e,z))/(2*e), (field(x,y,z+e)-field(x,y,z-e))/(2*e)]
    const normals = [], coarse = gradients.map(unit)
    const normalAt = i => normals[i] || (normals[i] = unit(slope(vertices[i])))
    function settle(q) {
      for (let i = 0; i < 6; i++) {
        const f = at(q)
        if (Math.abs(f) < 1e-5*step) return q
        const g = slope(q), g2 = dot(g, g)
        if (!(g2 > 1e-6)) return null
        q = along(q, g, -f/g2)
      }
      return Math.abs(at(q)) < 0.01*step ? q : null
    }
    const plain = {vertices, triangles, gradients}
    const patches = [], fans = []
    for (let c = 0; c+1 < cells.length; c++) {
      const patch = triangles.slice(cells[c], cells[c+1])
      patches.push(patch)
      const found = patch.length >= 2 && fan(patch)
      if (found) fans[c] = found
    }
    if (!fans.length) return plain

    function fan(patch) {
      const ids = [...new Set(patch.flat())]
      let spread = 1
      for (let i = 0; i < ids.length; i++) for (let j = i+1; j < ids.length; j++)
        spread = Math.min(spread, dot(coarse[ids[i]], coarse[ids[j]]))
      if (spread > 0.97 || !ids.some(i => nearHard(vertices[i]))) return
      spread = 1
      for (let i = 0; i < ids.length; i++) for (let j = i+1; j < ids.length; j++)
        spread = Math.min(spread, dot(normalAt(ids[i]), normalAt(ids[j])))
      if (spread > SHARP || spread < -0.7) return
      // Only a single disk-shaped patch can become a fan.
      const half = new Set()
      for (const t of patch) for (let k = 0; k < 3; k++) half.add(t[k]+','+t[(k+1)%3])
      const next = new Map()
      for (const t of patch) for (let k = 0; k < 3; k++) {
        const a = t[k], b = t[(k+1)%3]
        if (half.has(b+','+a)) continue
        if (next.has(a)) return
        next.set(a, b)
      }
      if (next.size < 3) return
      const loop = [], start = next.keys().next().value
      let v = start
      do { loop.push(v); v = next.get(v) } while (v !== undefined && v !== start && loop.length <= next.size)
      if (v !== start || loop.length !== next.size) return
      const points = ids.map(i => vertices[i]), ns = ids.map(normalAt)
      const m = [0,1,2].map(k => points.reduce((s, p) => s+p[k], 0)/points.length)
      const raw = solve(points, ns, m, step)
      // On a smoothly curved patch the planes meet away from the surface.
      if (!raw || Math.abs(at(raw)) > 0.12*step) return
      const q = settle(raw)
      if (!q || norm(sub(q, m)) < 0.03*step || norm(sub(q, m)) > 1.3*step) return
      const weak = []
      for (let k = 0; k < loop.length; k++) {
        const i = loop[k], j = loop[(k+1)%loop.length]
        const n = cross(sub(vertices[i], q), sub(vertices[j], q)), size = norm(n)
        if (size <= 1e-7*step*step) return
        if (Math.max(dot(n, normalAt(i)), dot(n, normalAt(j))) > 0.2*size) continue
        // At a corner a fan triangle can straddle two faces until its edge is turned.
        if (dot(normalAt(i), normalAt(j)) > SHARP) return
        weak.push([i, j])
      }
      const id = vertices.length
      vertices.push(q); gradients.push(gradient(q))
      return {id, loop, weak}
    }

    const count = vertices.length, cellOf = new Map()
    fans.forEach(({id}, c) => cellOf.set(id, c))
    const normalOf = (a, b, c) => cross(sub(vertices[b], vertices[a]), sub(vertices[c], vertices[a]))
    function assemble() {
      const out = [], owner = new Map(), joined = new Set()
      for (let c = 0; c < patches.length; c++) {
        if (!fans[c]) { for (const t of patches[c]) out.push(t); continue }
        const {id, loop} = fans[c]
        for (let k = 0; k < loop.length; k++) out.push([id, loop[k], loop[(k+1)%loop.length]])
      }
      const index = (t, f) => { for (let k = 0; k < 3; k++) owner.set(t[k]*count+t[(k+1)%3], f) }
      const drop = t => { for (let k = 0; k < 3; k++) owner.delete(t[k]*count+t[(k+1)%3]) }
      out.forEach((t, f) => { if (cellOf.has(t[0])) index(t, f) })
      for (let f = 0; f < out.length; f++) {
        const [p, a, b] = out[f]
        if (!cellOf.has(p)) continue
        const g = owner.get(b*count+a)
        if (g === undefined) continue
        const [q] = out[g]
        const key = Math.min(p, q)*count+Math.max(p, q)
        if (!cellOf.has(q) || p === q || joined.has(key)) continue
        if (dot(normalAt(a), normalAt(b)) > SHARP) continue
        const one = [p, a, q], two = [q, b, p]
        const n1 = normalOf(...one), n2 = normalOf(...two)
        if (norm(n1) < 1e-7*step*step || norm(n2) < 1e-7*step*step) continue
        if (dot(unit(n1), normalAt(a)) < 0.7 || dot(unit(n2), normalAt(b)) < 0.7) continue
        drop(out[f]); drop(out[g])
        out[f] = one; out[g] = two
        index(one, f); index(two, g)
        joined.add(key)
      }
      return {out, owner}
    }
    function assembleSound() {
      for (;;) {
        const {out, owner} = assemble()
        let changed = false
        fans.forEach(({weak}, c) => {
          if (weak.some(([i, j]) => owner.has(i*count+j))) { delete fans[c]; changed = true }
        })
        if (!changed) return out
      }
    }

    // A crease vertex may reach past its cell. Where that folds the surface
    // through itself, restore the plain patches nearby and try again.
    const crossings = typeof module !== 'undefined' ? require('../print/intersections') : globalThis.PrintIntersections
    const fallback = () => { vertices.length = gradients.length = coarse.length; return plain }
    if (!crossings) return fallback()
    const reach = 3*step
    const origin = [0,1,2].map(k => vertices.reduce((s, p) => Math.min(s, p[k]), Infinity))
    const slot = x => Math.floor(x/step)
    function bins(t, visit) {
      const [a, b, c] = t.map(v => vertices[v]), lo = [], hi = []
      for (let k = 0; k < 3; k++) {
        lo[k] = slot(Math.min(a[k], b[k], c[k])-origin[k])
        hi[k] = slot(Math.max(a[k], b[k], c[k])-origin[k])
      }
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++)
        for (let k = lo[2]; k <= hi[2]; k++) if (visit((i*1024+j)*1024+k)) return true
      return false
    }
    for (let attempt = 0; ; attempt++) {
      const out = assembleSound()
      const near = new Set(), live = []
      fans.forEach((_, c) => live.push(c))
      if (!live.length) return fallback()
      for (const t of out) if (cellOf.has(t[0])) bins(t, key => { near.add(key) })
      const faces = out.filter(t => cellOf.has(t[0]) || bins(t, key => near.has(key)))
      const report = crossings.check({vertices, faces})
      if (!report.complete) return fallback()
      if (!report.pairs) {
        if (out.length > 120000 && triangles.length <= 120000) return fallback()
        // Interior vertices of replaced patches are no longer referenced.
        const remap = new Int32Array(count).fill(-1), V = [], G = []
        const T = out.map(t => t.map(v => {
          if (remap[v] < 0) { remap[v] = V.length; V.push(vertices[v]); G.push(gradients[v]) }
          return remap[v]
        }))
        return {vertices: V, triangles: T, gradients: G}
      }
      if (attempt === 4) return fallback()
      const hit = new Set()
      for (const f of report.badFaces) for (const v of faces[f]) {
        if (cellOf.has(v)) hit.add(cellOf.get(v))
        else hit.add(null)
      }
      // Later rounds clear a wider area, including creases that only touch through plain faces.
      if (attempt || hit.has(null)) {
        const spots = report.badFaces.map(f => vertices[faces[f][0]])
        for (const c of live) {
          const q = vertices[fans[c].id]
          if (spots.some(s => norm(sub(s, q)) < reach)) hit.add(c)
        }
      }
      for (const c of hit) if (c !== null) delete fans[c]
    }
  }

  // Only split normals near a possible hard edge. Adjacent triangles on a
  // smooth fillet must interpolate the same field normal at each vertex.
  function shadeCorners({vertices, triangles, gradients}, field, step, nearHard) {
    const e = 0.01*step
    const shared = gradients.map(unit), corners = []
    triangles.forEach((t, f) => {
      const [a, b, c] = t.map(v => vertices[v])
      const n = unit(cross(sub(b, a), sub(c, a)))
      const g = t.map(v => shared[v])
      if (g.every(u => dot(u, n) > 0.95) || !t.some(i => nearHard(vertices[i]))) return
      const m = [0,1,2].map(k => (a[k]+b[k]+c[k])/3)
      const onField = ([x,y,z]) => {
        let d
        for (let i = 0; i < 2; i++) {
          const f = field(x,y,z)
          d = [field(x+e,y,z)-f, field(x,y+e,z)-f, field(x,y,z+e)-f]
          const d2 = dot(d, d)
          if (!(d2 > 0) || i) break
          const k = e*f/d2
          x -= d[0]*k; y -= d[1]*k; z -= d[2]*k
        }
        return unit(d)
      }
      const mid = onField(m)
      const base = dot(mid, n) > 0.5 ? mid : n
      corners[f] = t.map((v, k) => {
        const near = onField(along(vertices[v], sub(m, vertices[v]), 0.2))
        if (dot(near, base) < 0.8) return base
        return dot(g[k], near) > 0.97 ? g[k] : near
      })
    })
    return corners
  }

  const api = {build}
  if (typeof module !== 'undefined') module.exports = api
  else globalThis.GFEMGeoImplicit = api
})()
