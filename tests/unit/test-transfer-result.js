const {pack,restore}=require('../../src/project/transfer-result')
const assert=require('node:assert/strict')
function roundTrip(original,large){
 const result=structuredClone(original),packed=pack(result)
 assert.equal(!!packed.blocks,large)
 const message=structuredClone({result,...packed},{transfer:large?[packed.blocks.buffer,packed.values.buffer]:[]})
 if(large)assert.equal(packed.values.byteLength,0)
 const received=restore(message)
 if(large)assert.ok(Object.getOwnPropertyDescriptor(received,'U').get)
 assert.deepStrictEqual(received,original)
 assert.strictEqual(received.U,received.U)
 assert.equal(JSON.stringify(received),JSON.stringify(original))
}
roundTrip({U:[[0,1,2]],results:[]},false)
const U=Array.from({length:2000},(_,i)=>[Math.PI*i,-0,Number.MIN_VALUE])
roundTrip({U,applied:U,timeline:[{U,at:1}],results:[{samples:U},
 {samples:[[4],[5,6]]},{samples:[[null,1]]},{samples:[]},{samples:[[NaN,-Infinity]]}]},true)
console.log('Lossless transfer and lazy reconstruction of result tables passed.')
