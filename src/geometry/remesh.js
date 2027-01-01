;(() => {
  'use strict'

  const axes = [0,1,2]

  function build(mesh, resolution = 24) {
    if (!Number.isInteger(resolution) || resolution < 8 || resolution > 48)
      throw Error('Remesh resolution must be an integer from 8 to 48.')
    const {vertices: points, triangles: faces} = mesh || {}
    if (!Array.isArray(points) || !points.length || points.length > 120000 ||
        !Array.isArray(faces) || !faces.length || faces.length > 120000)
      throw Error('Remesh requires a triangle mesh with up to 120,000 vertices and triangles.')
    const used = new Uint8Array(points.length)
    for (const f of faces) {
      if (!Array.isArray(f) || f.length !== 3 ||
          !axes.every(i => Number.isInteger(f[i]) && f[i] >= 0 && f[i] < points.length && f[i] !== f[(i+1)%3]))
        throw Error('Invalid remesh triangle.')
      for (const j of f) used[j] = 1
    }
    // An unused import vertex must not set the voxel pitch or grid extent.
    const lo = [Infinity,Infinity,Infinity], hi = lo.map(x => -x)
    for (let j=0; j<points.length; j++) {
      const p = points[j]
      if (!Array.isArray(p) || p.length !== 3) throw Error('Invalid remesh vertex.')
      for (const i of axes) {
        if (!(Number.isFinite(p[i]) && Math.abs(p[i]) <= 1e9)) throw Error('Invalid remesh coordinate.')
        if (!used[j]) continue
        lo[i] = Math.min(lo[i],p[i])
        hi[i] = Math.max(hi[i],p[i])
      }
    }

    const span = hi.map((x,i) => x-lo[i])
    const pitch = Math.max(...span)/resolution
    // Fit whole cells along each extent, including at least one for thin parts.
    const counts = span.map(d => Math.max(1,Math.round(d/pitch)))
    const step = span.map((d,i) => d/counts[i])
    if (axes.some(i => !(step[i] > Math.max(Math.abs(lo[i]),Math.abs(hi[i]))*1e-10)))
      throw Error('Remesh requires a solid with measurable thickness.')
    // Offset rays slightly to avoid shared vertices and symmetry planes.
    const origin = lo.map((x,i) => x-step[i]*(0.5 + [0.000031,0.000073,0.000097][i]))
    const grid = points.map((p,j) => used[j] ? p.map((x,i) => (x-origin[i])/step[i]) : null)
    const [nx,ny,nz] = counts.map(n => n+2)
    const stride = [1,nx,nx*ny], size = nx*ny*nz
    const votes = new Uint8Array(size)
    const first = axes.map(() => new Float32Array(size))
    const last = axes.map(() => new Float32Array(size))
    let budget = 12000000

    // Rasterize projected triangles into parity toggles along all three axes.
    // Retain the fractional edge crossings for smooth surface-net placement.
    for (const d of axes) {
      const u = (d+1)%3, v = (d+2)%3
      const toggle = new Uint8Array(size)
      for (const face of faces) {
        const a = grid[face[0]], b = grid[face[1]], c = grid[face[2]]
        const bx = b[u]-a[u], by = b[v]-a[v], cx = c[u]-a[u], cy = c[v]-a[v]
        const det = bx*cy-by*cx
        if (!det) continue
        const x0 = Math.ceil(Math.min(a[u],b[u],c[u])), x1 = Math.floor(Math.max(a[u],b[u],c[u]))
        const y0 = Math.ceil(Math.min(a[v],b[v],c[v])), y1 = Math.floor(Math.max(a[v],b[v],c[v]))
        budget -= (x1-x0+1)*(y1-y0+1)
        if (budget < 0) throw Error('Reduce mesh complexity or remesh resolution.')
        for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
          const dx = x-a[u], dy = y-a[v]
          const s = (dx*cy-dy*cx)/det, t = (bx*dy-by*dx)/det
          if (s < 0 || t < 0 || s+t > 1) continue
          const z = a[d]+s*(b[d]-a[d])+t*(c[d]-a[d])
          const k = Math.floor(z), index = x*stride[u]+y*stride[v]+k*stride[d]
          toggle[index] ^= 1
          const cut = Math.max(0.001,Math.min(0.999,z-k))
          first[d][index] = Math.min(first[d][index] || 1,cut)
          last[d][index] = Math.max(last[d][index],cut)
        }
      }
      for (let y=1; y<=counts[v]; y++) for (let x=1; x<=counts[u]; x++) {
        const base = x*stride[u]+y*stride[v]
        let parity = 0
        for (let k=0; k<=counts[d]; k++) {
          const i = base+k*stride[d]
          parity ^= toggle[i]
          if (k < counts[d]) votes[i+stride[d]] += parity
        }
        // Discard odd rays through holes or grazing edges.
        if (parity) for (let k=counts[d]; k>=1; k--) {
          const i = base+k*stride[d]
          parity ^= toggle[i]
          votes[i] -= parity
        }
      }
    }

    const inside = votes.map(n => n >= 2 ? 1 : 0)
    const corners = [0,1,nx,nx+1,nx*ny,nx*ny+1,nx*ny+nx,nx*ny+nx+1]
    const sides = [[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]]
    // A single net vertex per cell needs one boundary loop. Fill diagonal
    // contacts on faces and opposite-corner contacts inside cells.
    let changed = true
    for (let pass=0; changed; pass++) {
      if (pass >= 12) throw Error('Ambiguous remesh surface. Try a different resolution.')
      changed = false
      for (let z=0; z<nz-1; z++) for (let y=0; y<ny-1; y++) for (let x=0; x<nx-1; x++) {
        const i = x+y*nx+z*nx*ny
        let mask = 0
        for (let j=0; j<8; j++) mask |= inside[i+corners[j]] << j
        if (!mask || mask === 255) continue
        if ([129,66,36,24,126,189,219,231].includes(mask)) {
          for (const offset of corners) inside[i+offset] = 1
          changed = true
          continue
        }
        for (const [a,b,c,d] of sides) {
          const A = inside[i+corners[a]], B = inside[i+corners[b]]
          if (A !== B && A === inside[i+corners[c]] && B === inside[i+corners[d]]) {
            inside[i+corners[A ? b : a]] = 1
            changed = true
          }
        }
      }
    }

    const vertices = [], triangles = [], ids = new Int32Array(size)
    for (let z=0; z<nz-1; z++) for (let y=0; y<ny-1; y++) for (let x=0; x<nx-1; x++) {
      const i = x+y*nx+z*nx*ny
      if (corners.every(c => inside[i+c] === inside[i])) continue
      const sum = [0,0,0]
      let n = 0
      for (const d of axes) for (let j=0; j<8; j++) {
        if (j & (1<<d)) continue
        const k = i+corners[j]
        if (inside[k] === inside[k+stride[d]]) continue
        for (const axis of axes) sum[axis] += (j>>axis)&1
        // An edge can cross several thin shells. Use the nearest crossing
        // from its occupied end, independent of input triangle order.
        sum[d] += (inside[k] ? first[d][k] : last[d][k]) || 0.5
        n++
      }
      ids[i] = vertices.length
      vertices.push([x,y,z].map((q,d) => origin[d]+step[d]*(q+sum[d]/n)))
      // All four cells incident on an outgoing crossing have now been visited.
      for (const d of axes) {
        if (inside[i] === inside[i+stride[d]]) continue
        const u = stride[(d+1)%3], v = stride[(d+2)%3]
        const a = ids[i], b = ids[i-u], c = ids[i-u-v], e = ids[i-v]
        if (inside[i]) triangles.push([a,b,c],[a,c,e])
        else triangles.push([a,e,c],[a,c,b])
        if (triangles.length > 120000) throw Error('Reduce remesh resolution to stay within 120,000 triangles.')
      }
    }
    if (!triangles.length) throw Error('No solid found. Close the mesh or increase remesh resolution.')
    return {vertices, triangles}
  }

  const api = {build}
  if (typeof module !== 'undefined') module.exports = api
  else globalThis.GFEMSurfaceRemesh = api
})()
