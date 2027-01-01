"use strict"
const assert=require('node:assert/strict')
const projectSurface=require('../../src/mesh/surface-project')
assert.equal(globalThis.projectSurface,projectSurface)
function check(actual,expected){
  assert.ok(Math.hypot(...actual.map((v,i)=>v-expected[i]))<1e-10,actual+' vs '+expected)
}
const vertices=[[1,0,0],[0,1,0],[0,0,1]]
const tri=projectSurface({vertices,faces:[[0,2,1]]})
vertices[0][0]=8
check(tri([1,1,1]),[1/3,1/3,1/3])
check(tri([.5,.5,-2]),[.5,.5,0])
check(tri([3,0,0]),[1,0,0])
const line=projectSurface({vertices:[[0,0,0],[2,0,0],[1,0,0]],faces:[[0,0,0],[0,1,2]]})
check(line([1.25,3,-1]),[1.25,0,0])

// Tessellated rectangle exercises both children at multiple BVH levels.
const grid={vertices:[],faces:[]}
for(let j=0;j<=8;j++) for(let i=0;i<=8;i++){
  const n=grid.vertices.push([i,j,2])-1
  if(i && j) grid.faces.push([n-10,n-9,n],[n,n-1,n-10])
}
const rect=projectSurface(grid), clamp=x=>Math.min(8,Math.max(0,x))
for(let i=0;i<101;i++){
  const x=i/8-2, y=5+6*Math.sin(i)
  check(rect([x,y,i%9-4]),[clamp(x),clamp(y),2])
}
assert.throws(()=>rect([NaN,0,0]),TypeError)
assert.throws(()=>projectSurface({vertices,faces:[]}),RangeError)
console.log('Surface projection passed')
