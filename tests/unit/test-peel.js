'use strict'
const assert=require('node:assert/strict')
const peel=require('../../web/ui/element-view')
const example=require('../../src/models/element-examples')
const lib=require('../../src/mechanics/elements')
for(const shape of Object.keys(lib.types).filter(t=>lib.types[t].dim===3)){
 const model=example(shape),top=lib.topology(model)
 const original=structuredClone(model)
 const key=f=>f.inds.slice().sort((a,b)=>a-b).join(',')
 const left=peel(top,0,60,false),right=peel(top,0,60,true)
 for(const part of [left,right]){
  assert.equal(part.kept,model.elements.length/2)
  assert(part.internal>0)
  assert.equal(part.skins.length,new Set(part.skins.map(key)).size)
  for(const s of part.skins){
   assert.equal(!!s.internal,!top.bounds.has(key(s)))
   assert(s.inds.every(i=>part.nodes.has(i)))
   if(s.internal){
    assert(s.inds.every(i=>model.nodes[i][0]===60))
    if(s.e.t.order===2)assert(s.inds.length>=s.nc*2)
   }
  }
 }
 assert.deepEqual(left.skins.filter(s=>s.internal).map(key).sort(),right.skins.filter(s=>s.internal).map(key).sort())
 assert.deepEqual(new Set([...left.skins,...right.skins].filter(s=>!s.internal).map(key)),new Set(top.bounds.keys()))
 assert.equal(peel(top,0,120,true).nodes.size,0)
 assert.equal(peel(top,0,0,true).skins.length,top.bounds.size)
 assert.deepEqual(model,original)
}
console.log('Whole-cell peel passed on all 12 solid types · paired interface cancellation, internal faces, midsides, exterior identity, empty and full selections.')
