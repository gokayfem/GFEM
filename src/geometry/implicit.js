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

    let lo, hi, distance, thickness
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
        return Math.hypot(x-t*u, y-t*v, z-t*w) - r
      }
    } else {
      const center = vector(shape.center === undefined ? [0, 0, 0] : shape.center, 'center')
      const [cx, cy, cz] = center
      let extents
      if (type === 'torus') {
        const r = positive(shape.radius, 'torus radius'), t = positive(shape.tube, 'tube radius')
        if (t >= r) throw Error('Torus tube must be smaller than its major radius')
        extents = [r+t, r+t, t]
        distance = (x, y, z) => Math.hypot(Math.hypot(x-cx, y-cy)-r, z-cz) - t
      } else if (type === 'box' || type === 'ellipsoid') {
        extents = vector(shape.radii, 'radii').map(r => positive(r, 'half extent'))
        const [rx, ry, rz] = extents
        const scale = Math.min(rx, ry, rz)
        distance = (x, y, z) => {
          x = Math.abs(x-cx)-rx; y = Math.abs(y-cy)-ry; z = Math.abs(z-cz)-rz
          const plane = Math.max(x, y, z)
          if (type === 'box')
            return plane <= 0 ? plane : Math.hypot(Math.max(x,0), Math.max(y,0), Math.max(z,0))
          // Bound the scaled ellipsoid field below by the enclosing box planes.
          const d = Math.hypot(1+x/rx, 1+y/ry, 1+z/rz) - 1
          return Math.max(plane, scale*d)
        }
      } else throw Error('Unknown implicit primitive')
      thickness = 2*Math.min(...extents)
      lo = center.map((n, i) => n - extents[i])
      hi = center.map((n, i) => n + extents[i])
    }
    return {op, blend, lo, hi, distance, thickness}
  }

  function minimum(a, b, k) {
    const h = k > 0 ? Math.max(0, 1 - Math.abs(a-b)/k) : 0
    return Math.min(a, b) - k*h*h/4
  }

  function build(recipe) {
    if (!recipe || recipe.kind !== 'implicit') throw Error('Expected an implicit recipe')
    const {resolution = 32, shapes} = recipe
    if (!Number.isInteger(resolution) || resolution < 12 || resolution > 60)
      throw Error('Implicit resolution must be an integer from 12 to 60')
    if (!Array.isArray(shapes) || !shapes.length || shapes.length > 64)
      throw Error('Expected 1 to 64 implicit shapes')
    const parts = Array.from(shapes, primitive)
    const lo = parts[0].lo.slice(), hi = parts[0].hi.slice()
    // A smooth minimum can lower the field by at most blend/4.
    for (let i = 1; i < parts.length; i++) {
      const p = parts[i]
      if (p.op === 'union') for (let j = 0; j < 3; j++) {
        lo[j] = Math.min(lo[j], p.lo[j]) - p.blend/4
        hi[j] = Math.max(hi[j], p.hi[j]) + p.blend/4
      }
    }
    const spans = hi.map((v, i) => v-lo[i])
    const step = positive(Math.max(...spans)/resolution, 'implicit grid spacing')
    const axes = spans.map((span, i) => {
      if (!(span > 0) || Math.max(Math.abs(lo[i]), Math.abs(hi[i]))*Number.EPSILON > step*1e-7)
        throw Error('Implicit bounds exceed coordinate precision')
      const count = Math.ceil(span/step) + 4
      return Array.from({length: count}, (_, j) => lo[i]+span/2+(j-(count-1)/2)*step)
    })
    const [X, Y, Z] = axes, nx = X.length, ny = Y.length, layer = nx*ny
    const values = new Float64Array(layer*Z.length)
    function field(x,y,z) {
      let d = parts[0].distance(x, y, z)
      for (let i = 1; i < parts.length; i++) {
        const p = parts[i], f = p.distance(x, y, z)
        d = p.op === 'union' ? minimum(d, f, p.blend)
          : -minimum(-d, p.op === 'subtract' ? f : -f, p.blend)
      }
      if (!Number.isFinite(d)) throw Error('Invalid implicit field value')
      return d
    }
    let cursor = 0
    for (const z of Z) for (const y of Y) for (const x of X) values[cursor++] = field(x,y,z)

    const vertices = [], triangles = [], edges = new Map()
    function cut(a, b) {
      const key = Math.min(a,b)*values.length + Math.max(a,b)
      if (edges.has(key)) return edges.get(key)
      // Keep exact zeros outside and crossings strictly inside each lattice edge.
      const t = Math.max(1e-4, Math.min(1-1e-4, values[a]/(values[a]-values[b])))
      const mix = (p, q) => p + (q-p)*t
      const id = vertices.length
      if (id >= 200000) throw Error('Implicit surface too large, lower the resolution')
      vertices.push([
        mix(X[a%nx], X[b%nx]),
        mix(Y[Math.floor(a/nx)%ny], Y[Math.floor(b/nx)%ny]),
        mix(Z[Math.floor(a/layer)], Z[Math.floor(b/layer)])
      ])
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
    if (!triangles.length) throw Error('Empty implicit surface, check shapes or increase resolution')
    const warnings = []
    parts.forEach((part, i) => {
      if (step > part.thickness)
        warnings.push(`Grid spacing exceeds the thickness of shape ${i+1} (${shapes[i].type}). The mesh may miss this feature. Try increasing resolution.`)
    })
    // Shade the field itself without rounding edges or changing the mesh used for analysis.
    const h=step*.04
    const gradients=vertices.map(([x,y,z])=>[
      field(x+h,y,z)-field(x-h,y,z),field(x,y+h,z)-field(x,y-h,z),field(x,y,z+h)-field(x,y,z-h)
    ])
    return {vertices, triangles, warnings, gradients}
  }

  const api = {build}
  if (typeof module !== 'undefined') module.exports = api
  else globalThis.GFEMGeoImplicit = api
})()
