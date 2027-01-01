'use strict'
const assert=require('node:assert/strict')
const {place,analyze,rank}=require('../../src/print/pose')
const bed=[20,20,10],options={bed}
const part={name:'wedge',vertices:[[1,2,3],[7,2,3],[1,6,3],[1,2,5]],
 faces:[[0,2,1],[0,1,3],[0,3,2],[1,2,3]]}
const saved=structuredClone(part)
const placed=place(part,'+Z',bed)
assert.deepEqual(placed.vertices,[[7,8,0],[13,8,0],[7,12,0],[7,8,2]])
assert.deepEqual(analyze(placed,options),{
 size:[6,4,2],fits:true,height:2,layers:10,contactArea:12,
 overhangs:[],overhangArea:0,supportVolume:0
})
const flipped=analyze(place(part,'-Z',bed),options)
assert.deepEqual(flipped.overhangs,[3])
assert.equal(flipped.contactArea,0)
assert.equal(flipped.overhangArea,14)
assert.equal(flipped.supportVolume,16)
const poses=rank(part,options)
assert.deepEqual(poses.map(p=>p.up).sort(),['+X','+Y','+Z','-X','-Y','-Z'])
assert.equal(poses[0].up,'+Z')
for(const pose of poses){
 const {overhangs,...metrics}=analyze(place(part,pose.up,bed),options)
 assert.deepEqual(pose,{up:pose.up,...metrics})
}
const narrow=rank(part,{bed:[3,5,7]})
assert.equal(narrow[0].up,'+X')
assert.equal(narrow.filter(p=>p.fits).length,2)
assert.deepEqual(part,saved)

const slope={vertices:[[0,0,0],[0,1,0],[1,0,1]],faces:[[0,1,2]]}
assert.deepEqual(analyze(slope,options).overhangs,[])
assert.deepEqual(analyze(slope,{bed,angle:46}).overhangs,[0])
assert.equal(analyze(slope,{bed,layer:0.3}).layers,4)
assert.throws(()=>place(part,'toString',bed))
assert.throws(()=>rank(part,{bed:[10,0,5]}))
assert.throws(()=>analyze(part,{bed,layer:0}))
assert.throws(()=>analyze(part,{bed,angle:91}))
assert.throws(()=>rank({...part,faces:[[0,1,4]]},options))
assert.throws(()=>rank({...part,vertices:Array(100001)},options))
