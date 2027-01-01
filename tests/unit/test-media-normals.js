const assert=require('node:assert/strict')
require('../../web/media/media-render.js')

// Lists run in reverse insertion order. The YZ corner comes last at the
// origin, behind XY corners that all fail its crease test.
for(const count of [63,64,65]){
 const data=new Float32Array((count+1)*24)
 data.set([0,1,0],8)
 data.set([0,0,1,1,0,0],16) // Move the Z vertex along X.
 for(let i=1;i<=count;i++){
  data.set([i,0,0],24*i+8)
  data.set([0,i,0],24*i+16)
 }
 const result=GFEMStage.normals(data,true)
 const s=Math.fround(Math.SQRT1_2)
 assert.deepEqual([...result.slice(0,6)],[1,0,0,s,0,-s],count+' XY faces')
 assert.deepEqual([...result.slice(18,24)],[0,0,1,0,0,1])
}
console.log('Media corner normals passed')
