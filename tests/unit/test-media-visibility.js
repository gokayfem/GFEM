'use strict'
const assert=require('node:assert/strict')
require('../../web/media/media-visibility')
const camera=[[1,0,0],[0,1,0],[0,0,1]],bounds={center:[0,0,0],norm:1}
const block=256*3
function mesh(n,coords){
 const a=new Float32Array(n*8)
 for(let i=0;i<n;i++)a.set(coords(Math.floor(i/block),i),8*i)
 return a
}
const ranges=(a,load=0,x=0,cutting=false)=>GFEMVisibility.ranges(
 a,bounds,camera,[1,1,x,0],{load,shape:2,cutting},[1,0,0],0)
const n=block*64+3
const a=mesh(n,j=>[j<32?2:.5,0,0,1,0,0])
assert.equal(ranges(a.subarray(0,block*8)),null)
assert.deepEqual(ranges(a),[[32*block,32*block+3]])
assert.deepEqual(ranges(a,-1),[[0,32*block]])
assert.deepEqual(ranges(a,1),[])
assert.deepEqual(ranges(a,0,0,true),[])
assert.equal(ranges(a,0,-1),null)
// One vertex on the clip plane keeps the whole cluster visible.
const edge=mesh(n,(j,i)=>[i===block?1:3,0,0,0,0,0])
assert.deepEqual(ranges(edge),[[block,block]])
assert.equal(ranges(mesh(132*block,j=>[j%2*2,0,0])),null)
assert.equal(ranges(mesh(n,j=>[j===0?2:0,0,0])),null)
console.log('Media cluster visibility passed')
