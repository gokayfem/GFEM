;(function () {
  'use strict'

  // Keep the first vertex on +X so all loft sections share the same seam.
  function oval(rx, ry, count = 24) {
    return Array.from({length:count}, (_,i) => {
      const angle = 2*Math.PI*i/count
      return [rx*Math.cos(angle), ry*Math.sin(angle)].map(x => +x.toFixed(3))
    })
  }

  const bird = {
    kind:'implicit', resolution:56,
    shapes:[
      {type:'ellipsoid', center:[-3,0,0], radii:[31,21,20]},
      {type:'ellipsoid', center:[17,0,21], radii:[16,15,16], blend:8},
      // Raised tail and paired folded wings.
      {type:'capsule', a:[-23,0,3], b:[-40,0,14], radius:5, blend:6},
      ...[-1,1].map(side => ({
        type:'ellipsoid', center:[-9,18*side,2], radii:[20,6,11], blend:2
      })),
      // Broad, flattened bill and recessed eyes.
      {type:'ellipsoid', center:[35,0,19], radii:[11,9,3.8], blend:1.5},
      ...[-1,1].map(side => ({
        type:'ellipsoid', op:'subtract', center:[26,12*side,26], radii:[3,3,3], blend:0.8
      }))
    ]
  }

  globalThis.GFEMGeometryExamples = {
    cylinder:{kind:'cylinder', radius:20, height:50, segments:48},
    sleeve:{kind:'sleeve', radius:24, innerRadius:16, height:36, segments:48},
    sphere:{kind:'sphere', radius:25, segments:48},
    ellipsoid:{kind:'ellipsoid', radii:[36,22,16], segments:48},
    bezier:{
      kind:'bezier', segments:64,
      points:[[-45,0,0],[-25,45,60],[25,-45,-20],[45,0,40]]
    },
    spline:{
      kind:'spline', segments:80,
      points:[[-50,0,0],[-32,14,25],[-10,8,10],[10,-8,32],[32,-14,18],[50,0,40]]
    },
    extrude:{
      kind:'extrude', height:60,
      profile:[[-20,-24],[20,-24],[20,-18],[4,-18],[4,18],[20,18],
        [20,24],[-20,24],[-20,18],[-4,18],[-4,-18],[-20,-18]]
    },
    revolve:{
      kind:'revolve', segments:64,
      profile:[[10,0],[30,0],[32,2],[32,7],[30,9],[20,9],[17,12],
        [17,30],[15,32],[11,32],[10,31]]
    },
    loft:{
      kind:'loft',
      sections:[
        [0,21,13],[3,24,16],[36,24,16],[42,22,15],[48,16,12],
        [52,10,9],[55,8,8],[66,8,8],[67,10,10],[71,10,10],[72,9,9]
      ].map(([z,rx,ry]) => ({z,profile:oval(rx,ry)}))
    },
    sweep:{
      kind:'sweep', curve:'spline', segments:60, profile:oval(6,6,16),
      points:[[-42,-15,0],[-42,-15,24],[-30,-10,42],[0,0,48],
        [30,10,42],[42,15,24],[42,15,0]]
    },
    mesh:{
      kind:'mesh',
      vertices:[[-30,-18,0],[30,-18,0],[30,18,0],[-30,18,0],
        [-30,-18,12],[30,-18,36],[30,18,36],[-30,18,12]],
      triangles:[[0,2,1],[0,3,2],[4,5,6],[4,6,7],[0,1,5],[0,5,4],
        [1,2,6],[1,6,5],[2,3,7],[2,7,6],[3,0,4],[3,4,7]]
    },
    implicit:{
      kind:'implicit', resolution:48,
      shapes:[
        {type:'ellipsoid', center:[-24,0,0], radii:[20,20,11]},
        {type:'capsule', a:[-24,0,0], b:[28,0,0], radius:8, blend:8},
        {type:'ellipsoid', center:[28,0,0], radii:[15,15,10], blend:6},
        {type:'capsule', op:'subtract', a:[-24,0,-16], b:[-24,0,16], radius:10, blend:2},
        {type:'capsule', op:'subtract', a:[28,0,-16], b:[28,0,16], radius:7, blend:2}
      ]
    },
    bird
  }
})()
