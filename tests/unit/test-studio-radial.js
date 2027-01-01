'use strict'
const assert=require('node:assert/strict')
const radial=require('../../web/ui/studio-radial')
const {build}=require('../../src/geometry/engine')
const assembled=radial()
const spread=radial.toggle(assembled)
assert.equal(radial.layout(assembled),'Explode')
assert.equal(radial.layout(spread),'Assemble')
assert.equal(assembled.objects.filter(o=>o.recipe.name.startsWith('Barrel ')).length,7)
const base=build(assembled)
const expanded=build(spread)
for(const mesh of [base,expanded]){
 assert.deepEqual(mesh.report.errors,[])
 assert.equal(mesh.report.openEdges,0)
 assert.equal(mesh.report.ok,true)
}
assert.ok(expanded.dimensions[0]>base.dimensions[0])
assert.deepEqual(build(radial.toggle(spread)).vertices,base.vertices)
assembled.objects[3].position=[1,2,3]
assert.equal(radial.layout(assembled),null)
assert.throws(()=>radial.toggle(assembled),/R7/)
console.log('R7 closed shells, assembly placement and manual edit protection passed')
