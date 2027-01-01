;(function () {
  'use strict'
  const tau = 2*Math.PI

  // Sample in millimetres. Both seams of a revolved annulus share vertex IDs.
  function sample(name,length,nu,nv,closed,point) {
    const vertices = [], faces = []
    const width = closed ? nu : nu+1
    const id = (i,j) => (j % (closed ? nv : nv+1))*width + i%width
    for (let j=0;j<(closed ? nv : nv+1);j++)
      for (let i=0;i<width;i++) vertices.push(point(i/nu,j))
    const distance = (a,b) => Math.hypot(...vertices[a].map((x,k)=>x-vertices[b][k]))
    for (let j=0;j<nv;j++) for (let i=0;i<nu;i++) {
      const a=id(i,j), b=id(i+1,j), c=id(i+1,j+1), d=id(i,j+1)
      // The shorter diagonal avoids narrow triangles where the saddle twists.
      if (distance(a,c)<=distance(b,d)+1e-10) faces.push([a,b,c],[a,c,d])
      else faces.push([a,b,d],[b,c,d])
    }
    return {name,vertices,faces,length}
  }

  function revolve(name,length,steps,profile) {
    return sample(name,length,steps,profile.length,true,(u,j)=>{
      const [r,z] = profile[j]
      return [r*Math.cos(tau*u),r*Math.sin(tau*u),z]
    })
  }

  function surfaceExamples() {
    const circle = Array.from({length:22},(_,j)=>[
      40+15*Math.cos(tau*j/22),15*Math.sin(tau*j/22)
    ])
    const saddle = sample('Saddle shell',7,40,32,false,(u,j)=>{
      const x = 2*u-1, y = j/16-1
      return [65*x,50*y,38*x*y]
    })
    // Counterclockwise radius-height section. A quarter-round blends the
    // shoulder into the hub while the bore and rim retain sharp edges.
    const profile = [
      [20,0],[24,0],[28,0],[32,0],[36,0],[40,0],[44,0],[48,0],[52,0],
      [52,5],[52,10],[47,10],[42,10],[37,10],
      ...[1,2,3,4].map(i=>[37-9*Math.sin(i*tau/16),19-9*Math.cos(i*tau/16)]),
      [28,24],[28,29],[28,34],[24,34],[20,34],
      [20,30],[20,25],[20,20],[20,15],[20,10],[20,5]
    ]
    return {
      torus: revolve('Toroidal seal',8.5,64,circle),
      saddle,
      flange: revolve('Hub flange',9,48,profile)
    }
  }
  globalThis.surfaceExamples = surfaceExamples
  if (typeof module!=='undefined' && module.exports) module.exports = surfaceExamples
})()
