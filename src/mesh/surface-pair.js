;(function () {
  'use strict'
  const sub = (a,b) => [a[0]-b[0],a[1]-b[1],a[2]-b[2]]
  const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
  const xyz = (f,i) => [f[3*i],f[3*i+1],f[3*i+2]]
  const opposite = (face,a,b) => face.find(i=>i!==a && i!==b)
  const warpLimit = Math.cos(20*Math.PI/180)

  function pairQuads(mesh,field,crease=45) {
    const topology = globalThis.SurfaceTopology || require('./surface-topology')
    const {edges,normals,csr,ids} = topology.analyze(mesh,crease)
    const {vertices,faces:tri} = mesh
    if (tri.some(f=>f.length!==3)) throw Error('Pairing requires triangles')
    if (!field || field.length!==vertices.length*3) throw Error('Expected one XYZ direction per vertex')
    const axes = vertices.map((_,i)=>{
      const u = xyz(field,i), v = cross(xyz(normals,i),u)
      if (!(dot(v,v)>0) || !Number.isFinite(dot(v,v))) throw Error('Invalid field at vertex '+i)
      return [u,v]
    })
    // cos²(2 theta) is unchanged by a quarter turn of the tangent frame.
    function alignment(i,e) {
      const [u,v] = axes[i], x = dot(e,u)**2, y = dot(e,v)**2
      return x+y ? ((x-y)/(x+y))**2 : 0
    }
    function adjacent(i,j) {
      if (csr[i+1]-csr[i]>csr[j+1]-csr[j]) [i,j] = [j,i]
      for (let k=csr[i];k<csr[i+1];k++) if (ids[k]===j) return true
      return false
    }

    const candidates = [], incident = tri.map(()=>[])
    for (const edge of edges) {
      const {a,b,faces:[f,g],feature} = edge
      if (g===undefined) continue
      incident[f].push(edge)
      incident[g].push(edge)
      if (feature) continue
      // Retain the original diagonal at 0-2 and the input winding.
      const q = [a,opposite(tri[g],a,b),b,opposite(tri[f],a,b)]
      // An existing opposite diagonal would connect nonadjacent quad corners.
      // On a thin tetrahedron, pairing both diagonals makes duplicate faces.
      if (adjacent(q[1],q[3])) continue
      const side = q.map((i,k)=>sub(vertices[q[(k+1)%4]],vertices[i]))
      const turns = side.map((s,k)=>cross(s,side[(k+1)%4]))
      // Bound the dihedral for both possible triangulations.
      const folded = (s,t)=>dot(s,t)<warpLimit*Math.hypot(...s)*Math.hypot(...t)
      if (folded(turns[0],turns[2]) || folded(turns[1],turns[3])) continue
      const n = turns[0].map((v,j)=>v+turns[2][j])
      const scale = Math.hypot(...n)
      let quality = 1, fit = 0
      for (let k=0;k<4;k++) {
        const j = (k+1)%4, s = side[k], t = side[j]
        // Signed mean ratio penalizes reflex angles, slivers and unequal sides.
        quality = Math.min(quality,2*dot(turns[k],n)/(scale*(dot(s,s)+dot(t,t))))
        fit += alignment(q[k],s)+alignment(q[j],s)
      }
      if (quality>=0.35) candidates.push({f,g,q,normal:n.map(v=>v/scale),score:quality*(0.4+0.6*fit/8)})
    }
    candidates.sort((a,b)=>b.score-a.score)
    // A warped quad uses a single mean normal. Check that all four sides
    // retain their crease classification, including previously paired neighbors.
    const limit = Math.cos(crease*Math.PI/180)-1e-12
    const current = tri.map(([a,b,c])=>{
      const n = cross(sub(vertices[b],vertices[a]),sub(vertices[c],vertices[b]))
      const length = Math.hypot(...n)
      return n.map(v=>v/length)
    })
    function preserves(f,g,normal) {
      for (const {faces:[i,j],feature} of incident[f]) {
        const other = i===f ? j : i
        if (other!==g && (dot(normal,current[other])<limit)!==feature) return false
      }
      return true
    }
    const faces = tri.slice()
    for (const {f,g,q,normal} of candidates) {
      if (faces[f]!==tri[f] || faces[g]!==tri[g]) continue
      if (!preserves(f,g,normal) || !preserves(g,f,normal)) continue
      current[f] = current[g] = normal
      faces[f] = q
      faces[g] = null
    }
    return {vertices,faces:faces.filter(Boolean)}
  }
  globalThis.pairQuads = pairQuads
  if (typeof module!=='undefined' && module.exports) module.exports = pairQuads
})()
