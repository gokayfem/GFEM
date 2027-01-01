'use strict'
const {featureEdges}=require('../../web/ui/field-renderer')
const assert=require('node:assert/strict'),lib=require('../../src/mechanics/elements')
// Open boundaries, a coplanar diagonal, crease and non-manifold join.
const points=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[1,0,1]]
const f=[[0,1,2],[0,2,3],[1,0,4]].map(inds=>({nc:3,inds}))
function masks(X,F){return [...featureEdges(X,F,lib).values()]}
assert.deepEqual(masks(points,f),[3,6,7])
assert.deepEqual(masks(points,[...f,{nc:3,inds:[2,0,4]}]),[7,7,7,7])
// Two curved Quad8 traces with opposite chord slopes share a smooth tangent.
const X=[],id=new Map()
const wall=[-1,0].map(x=>({nc:4,inds:lib.quadFace(4,8).nodes.map(([r,s])=>{
 const a=x+(r+1)/2,key=[a,s].join()
 if(!id.has(key)){id.set(key,X.length);X.push([a,s,a*a])}
 return id.get(key)
})}))
assert.deepEqual(masks(X,wall),[13,7])
console.log('Feature edges passed open, coplanar, creased, non-manifold and curved joins.')
