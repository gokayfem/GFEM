;(function () {
  'use strict'

  function vector(value, label) {
    if (!Array.isArray(value) || value.length !== 3 ||
        ![0,1,2].every(i => Number.isFinite(value[i]) && Math.abs(value[i]) <= 1e9))
      throw Error(label+' must contain three finite coordinates within ±1e9 mm')
    return value
  }

  function dimension(value, label) {
    if (!Number.isFinite(value) || value <= 0 || value > 1e9)
      throw Error(label+' must be positive and at most 1e9 mm')
    return value
  }

  function build(recipe) {
    if (!recipe || typeof recipe !== 'object' || Array.isArray(recipe))
      throw Error('Expected a primitive recipe')
    const {kind, segments = 32, center = [0,0,0]} = recipe
    if (!Number.isInteger(segments) || segments < 8 || segments > 128)
      throw Error('segments must be an integer from 8 to 128')
    const [cx,cy,cz] = vector(center, 'center')
    const vertices = [], triangles = []
    const directions = Array.from({length:segments}, (_,i) => {
      const angle = 2*Math.PI*i/segments
      return [Math.cos(angle), Math.sin(angle)]
    })

    function ring(rx, ry, z) {
      const start = vertices.length
      for (const [x,y] of directions) vertices.push([cx+rx*x, cy+ry*y, cz+z])
      return start
    }

    // Follow the meridian from bottom to top on the exterior, then back down the bore.
    function join(a, b) {
      for (let i=0; i<segments; i++) {
        const j = (i+1)%segments
        triangles.push([a+i,a+j,b+j], [a+i,b+j,b+i])
      }
    }

    function cap(start, z, top) {
      const pole = vertices.push([cx,cy,cz+z])-1
      for (let i=0; i<segments; i++) {
        const j = (i+1)%segments
        triangles.push(top ? [pole,start+i,start+j] : [pole,start+j,start+i])
      }
    }

    // Keep adjacent coordinates distinguishable after translation.
    function checkResolution(rx, ry, rz, radialStep, axialStep) {
      const scale = Math.max(1, Math.abs(cx), Math.abs(cy), Math.abs(cz), rx, ry, rz)
      if (Math.min(radialStep,axialStep) <= 1e-12*scale)
        throw Error('Primitive dimensions are too small for this scale and center')
      if (Math.max(Math.abs(cx)+rx, Math.abs(cy)+ry, Math.abs(cz)+rz) > 1e9)
        throw Error('Primitive exceeds ±1e9 mm')
    }

    if (kind === 'cylinder' || kind === 'sleeve') {
      const r = dimension(recipe.radius, 'radius')
      const h = dimension(recipe.height, 'height')/2
      const inner = kind === 'sleeve' ? dimension(recipe.innerRadius, 'innerRadius') : 0
      if (inner >= r) throw Error('innerRadius must be smaller than radius')
      checkResolution(r,r,h,Math.min(r-inner,(inner || r)*Math.sin(2*Math.PI/segments)),h)
      const bottom = ring(r,r,-h), top = ring(r,r,h)
      join(bottom,top)
      if (inner) {
        const upper = ring(inner,inner,h), lower = ring(inner,inner,-h)
        join(top,upper)
        join(upper,lower)
        join(lower,bottom)
      } else {
        cap(bottom,-h,false)
        cap(top,h,true)
      }
    } else if (kind === 'sphere' || kind === 'ellipsoid') {
      const [rx,ry,rz] = kind === 'sphere'
        ? Array(3).fill(dimension(recipe.radius, 'radius'))
        : vector(recipe.radii, 'radii').map(r => dimension(r, 'radii'))
      const bands = 2*Math.round(segments/4)
      const step = Math.PI/bands
      checkResolution(rx,ry,rz,Math.min(rx,ry)*Math.sin(step)*Math.sin(2*Math.PI/segments),
        rz*(1-Math.cos(step)))
      let previous
      for (let i=1; i<bands; i++) {
        const angle = (i-bands/2)*step
        const scale = Math.cos(angle)
        const current = ring(rx*scale,ry*scale,rz*Math.sin(angle))
        if (i === 1) cap(current,-rz,false)
        else join(previous,current)
        previous = current
      }
      cap(previous,rz,true)
      // Analytic ellipsoid normals avoid triangulation bias at the poles.
      const gradients=vertices.map(([x,y,z])=>[(x-cx)/(rx*rx),(y-cy)/(ry*ry),(z-cz)/(rz*rz)])
      return {vertices,triangles,gradients}
    } else {
      throw Error('Unsupported primitive kind')
    }
    return {vertices, triangles}
  }

  const api = {build}
  if (typeof module !== 'undefined') module.exports = api
  else globalThis.GFEMGeoPrimitives = api
})()
