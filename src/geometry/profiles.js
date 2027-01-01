;(function () {
  'use strict'

  const same = (a,b) => a[0]===b[0] && a[1]===b[1]
  const turn = (a,b,c) => (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0])
  const between = (a,b,p) => (p[0]-a[0])*(p[0]-b[0])<=0 && (p[1]-a[1])*(p[1]-b[1])<=0

  function intersects(a,b,c,d) {
    const u=turn(a,b,c), v=turn(a,b,d), w=turn(c,d,a), t=turn(c,d,b)
    return (u===0 && between(a,b,c)) || (v===0 && between(a,b,d)) ||
      (w===0 && between(c,d,a)) || (t===0 && between(c,d,b)) ||
      (Math.sign(u)*Math.sign(v)<0 && Math.sign(w)*Math.sign(t)<0)
  }

  function polygon(profile) {
    if (!Array.isArray(profile)) throw Error('Expected a polygon profile')
    for (const p of profile) {
      if (!Array.isArray(p) || p.length!==2 || !Number.isFinite(p[0]) || !Number.isFinite(p[1]))
        throw Error('Expected finite 2D profile points')
    }
    const n=profile.length-(profile.length && same(profile[0],profile[profile.length-1]) ? 1 : 0)
    if (n<3) throw Error('Profile needs at least three points')
    let area=0
    for (let i=0;i<n;i++) {
      const a=profile[i], b=profile[(i+1)%n], c=profile[(i+2)%n]
      if (same(a,b) || (turn(a,b,c)===0 && !between(a,c,b))) throw Error('Duplicate or overlapping profile edges')
      area+=turn(profile[0],a,b)
      for (let j=i+2;j<n;j++) {
        if (i===0 && j===n-1) continue
        if (intersects(a,b,profile[j],profile[(j+1)%n])) throw Error('Self-intersecting profile at edges '+i+'→'+((i+1)%n)+' and '+j+'→'+((j+1)%n)+' (zero-based).')
      }
    }
    if (!Number.isFinite(area) || !area) throw Error('Degenerate profile area')
    // Keep the seam fixed at the first point for section correspondence.
    const indices=Array.from({length:n},(_,i)=>area<0 && i ? n-i : i)
    return {points:indices.map(i=>profile[i]),indices}
  }

  function ears(points) {
    const ring=points.map((_,i)=>i), triangles=[]
    while (ring.length>3) {
      const n=ring.length
      const ear=ring.findIndex((b,i)=>{
        const a=ring[(i+n-1)%n], c=ring[(i+1)%n]
        const p=points[a], q=points[b], r=points[c]
        if (turn(p,q,r)<=0) return false
        // Points on the diagonal also block an ear, preserving collinear rim vertices.
        return !ring.some(k=>k!==a && k!==b && k!==c &&
          turn(p,q,points[k])>=0 && turn(q,r,points[k])>=0 && turn(r,p,points[k])>=0)
      })
      if (ear<0) throw Error('Cannot triangulate profile')
      triangles.push([ring[(ear+n-1)%n],ring[ear],ring[(ear+1)%n]])
      ring.splice(ear,1)
    }
    if (turn(...ring.map(i=>points[i]))<=0) throw Error('Degenerate profile triangle')
    triangles.push(ring)
    return triangles
  }

  function triangulate(profile) {
    const {points,indices}=polygon(profile)
    return ears(points).map(face=>face.map(i=>indices[i]))
  }

  // Project the connecting edge p->q from the opposite triangle apex c
  // onto the plane of its base ab. Interior heights trace the ray
  // p + t*(q-c), t > 0. A hit at t=0 only touches the section rim.
  function hitsWall(p,q,a,b,c) {
    if (q===c) return false
    const dx=q[0]-c[0], dy=q[1]-c[1]
    const u=dx*(a[1]-p[1])-dy*(a[0]-p[0])
    const v=dx*(b[1]-p[1])-dy*(b[0]-p[0])
    if (u===0 && v===0)
      return (a[0]-p[0])*dx+(a[1]-p[1])*dy>0 ||
             (b[0]-p[0])*dx+(b[1]-p[1])*dy>0
    if ((u>0 && v>0) || (u<0 && v<0)) return false
    return turn(a,b,p)/(v-u)>0
  }

  function checkWalls(lower,upper) {
    const n=lower.length
    // Each strip has a seam edge and a diagonal. Test both against
    // triangles based on either rim, including coplanar overlaps.
    for (let i=0;i<n;i++) {
      const next=(i+1)%n
      for (const q of [upper[i],upper[next]]) {
        const p=lower[i]
        for (let j=0;j<n;j++) {
          const k=(j+1)%n
          if (hitsWall(p,q,lower[j],lower[k],upper[k]) ||
              hitsWall(q,p,upper[j],upper[k],lower[j]))
            throw Error('Self-intersecting loft walls. Check section starting points and vertex order.')
        }
      }
    }
  }

  function loft(sections) {
    if (!Array.isArray(sections) || sections.length<2) throw Error('Loft needs at least two sections')
    const vertices=[], triangles=[]
    let n, previousZ, top
    for (const [index,section] of sections.entries()) {
      const z=section?.z
      if (!Number.isFinite(z) || z<=previousZ) throw Error('Section z values must be finite and strictly increasing')
      previousZ=z
      let points
      try{points=polygon(section.profile).points}
      catch(e){throw Error('sections['+index+'] at z='+z+' mm · '+e.message)}
      const offset=vertices.length
      if (!offset) {
        n=points.length
        for (const [a,b,c] of ears(points)) triangles.push([a,c,b])
      } else {
        if (points.length!==n) throw Error('Loft sections need equal point counts')
        checkWalls(top,points)
        for (let i=0;i<n;i++) {
          const a=offset+i, b=offset+(i+1)%n
          triangles.push([a-n,b-n,b],[a-n,b,a])
        }
      }
      for (const [x,y] of points) vertices.push([x,y,z])
      top=points
    }
    for (const face of ears(top)) triangles.push(face.map(i=>vertices.length-n+i))
    return {vertices,triangles}
  }

  function revolve(profile,segments=64) {
    if (!Number.isInteger(segments) || segments<3 || segments>65536) throw Error('Expected 3 to 65536 revolution segments')
    const {points}=polygon(profile)
    const vertices=[], triangles=[], n=points.length
    const rings=points.map(([r,z],i)=>{
      if (r<0) throw Error('Profile radius must be nonnegative')
      if (r===0) {
        const before=points[(i+n-1)%n][0], after=points[(i+1)%n][0]
        if (before && after) throw Error('Isolated contact with the axis creates a nonmanifold vertex')
        if (!before && !after) return null
        return [vertices.push([0,0,z])-1]
      }
      return Array.from({length:segments},(_,j)=>{
        const angle=2*Math.PI*j/segments
        return vertices.push([r*Math.cos(angle),r*Math.sin(angle),z])-1
      })
    })
    for (let i=0;i<n;i++) {
      const a=rings[i], b=rings[(i+1)%n]
      if (!a || !b || (a.length===1 && b.length===1)) continue
      for (let j=0;j<segments;j++) {
        const k=(j+1)%segments
        if (a.length>1) triangles.push([a[j],a[k],b[k%b.length]])
        if (b.length>1) triangles.push([a[j%a.length],b[k],b[j]])
      }
    }
    return {vertices,triangles}
  }

  function build(recipe) {
    switch (recipe?.kind) {
      case 'extrude': {
        const {profile,height}=recipe
        if (!Number.isFinite(height) || height<=0) throw Error('Extrusion height must be positive and finite')
        return loft([{z:0,profile},{z:height,profile}])
      }
      case 'loft': return loft(recipe.sections)
      case 'revolve': return revolve(recipe.profile,recipe.segments)
      default: throw Error('Unknown profile recipe')
    }
  }

  const api={build,triangulate}
  if (typeof module!=='undefined') module.exports=api
  else globalThis.GFEMGeoProfiles=api
})()
