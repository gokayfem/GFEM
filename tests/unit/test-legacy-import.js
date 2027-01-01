'use strict'
// Metadata migration only. This check never runs a solve or creates a worker.
const assert=require('node:assert/strict'), P=require('../../src/project/project')
const parse=input=>P.parse(JSON.stringify(input))
const model={
 name:'forge-si',nodes:[[0,0,0],[.04,0,0],[0,.04,0],[0,0,.06]],
 props:{E:70e9,nu:.28},elements:[{type:'Tet4',nodes:[0,1,2,3]}],
 supports:[],loads:[]
}
const si={format:'forge-si',version:1,model}
const converted=parse(si)
assert.deepEqual(converted,parse({...si,format:'gfem-si'}))
assert.equal(converted.parts[0].model.nodes[1][0],40)
assert.equal(converted.parts[0].model.name,model.name)
const legacy={...converted,format:'forge-project'}
assert.equal(converted.format,'gfem-project')
assert.deepEqual(parse(legacy),converted)
assert.deepEqual(parse(converted),converted)
assert.throws(()=>parse({...si,version:2}))
assert.throws(()=>parse({...legacy,version:2}))
assert.throws(()=>parse({...legacy,format:'forge-custom'}))
assert.throws(()=>parse({...legacy,units:'m'}))
assert.equal(P.canonicalFormat('forge-shot'),'gfem-shot')
assert.equal(P.canonicalFormat('gfem-shot'),'gfem-shot')

for(const suffix of ['project-v1','rotor-demo-v1','materials-1','project-split-width','project-split-height']){
 const key='gfem-'+suffix, old='forge-'+suffix
 const data=new Map(), store={getItem:k=>data.get(k)??null}
 assert.equal(P.storedValue(store,key),null)
 data.set(old,'prior')
 assert.equal(P.storedValue(store,key),'prior')
 data.set(key,'current')
 assert.equal(P.storedValue(store,key),'current')
 data.set(key,'')
 assert.equal(P.storedValue(store,key),'')
 assert.equal(data.get(old),'prior')
}
console.log('Legacy imports and same-origin storage checks passed.')
