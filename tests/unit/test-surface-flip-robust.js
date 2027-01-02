'use strict'
const assert=require('node:assert/strict')
const flip=require('../../src/mesh/surface-flip')
const {analyze}=require('../../src/mesh/surface-topology')

// Changing a diagonal rotates the faces on its perimeter. A ridge on
// edge 0-1 must not disappear, nor may a smooth edge become a ridge.
const top=[[0,0,0],[3,0,0],[3,2,0],[0,1,.1]]
const faces=[[0,1,2],[0,2,3],[1,0,4]]
const ridge=(mesh,crease)=>analyze(mesh,crease).edges.find(e=>Math.min(e.a,e.b)===0&&Math.max(e.a,e.b)===1).feature
for(const [z,expected] of [[-1.1,true],[.95,false]]){
 const mesh={vertices:[...top,[0,-1,z]],faces}
 assert.equal(ridge(mesh,45),expected)
 assert.equal(ridge(flip(mesh,45),45),expected)
}

// Both patches can improve in isolation. Together they would turn their
// common edge from a 12 degree bend into a 23 degree crease in one sweep.
const angle=12*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle)
const vertices=[...top,[0,-2*c,2*s],[3,-c+.1*s,s+.1*c]]
const strips={vertices,faces:[...faces,[1,4,5]]}
assert(!ridge(strips,20))
const result=flip(strips,20)
assert(!ridge(result,20))
const diagonal=(a,b)=>result.faces.some(f=>f.includes(a)&&f.includes(b))
assert.notEqual(diagonal(1,3),diagonal(0,5),'exactly one patch should flip')
console.log('Edge flips preserve neighboring crease classifications')
