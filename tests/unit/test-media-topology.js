'use strict'
const assert = require('node:assert/strict')
globalThis.ElementLibrary = require('../../src/mechanics/elements')
globalThis.makeSparse = require('../../src/solver/sparse')
globalThis.getGFEM = require('../../src/models/model').getGFEM
require('../../web/media/media-topology')

// Assemble the entire model through the general element library, using the
// band solver instead of the demo's repeated stencil and sparse factorization.
function verifyCompliance({density,compliance},fx=0,fy=-1) {
 const nodes = Array.from({length:81*33},(_,i)=>[Math.floor(i/33),i%33,0])
 const elements = Array.from(density,(rho,i)=>{
  const a=i+Math.floor(i/32)
  return {type:'Quad4',nodes:[a,a+33,a+34,a+1],props:{E:.000001+.999999*rho**3}}
 })
 const tip=80*33+16
 const result = ElementLibrary.solve({
  nodes,elements,mode:'stress',solver:'band',props:{E:1,nu:.3},
  supports:[{nodes:Array.from({length:33},(_,i)=>i),values:[0,0]}],
  loads:[{kind:'nodal',nodes:[tip],vector:[fx,fy,0]}]
 })
 assert.equal(result.solver.method,'band')
 assert.ok(Math.abs(fx*result.U[tip][0]+fy*result.U[tip][1]-compliance)<1e-6)
 assert.ok(Math.abs(result.energy*2-compliance)<1e-6)
}
function checkSurface({triangles:t}) {
 assert.ok(t.length && t.length%24===0)
 const vertices=new Map(), edges=new Map()
 let volume=0
 function vertex(i) {
  const key=t[i]+','+t[i+1]+','+t[i+2]
  if(!vertices.has(key))vertices.set(key,vertices.size)
  assert.ok(t[i+6]>=0 && t[i+6]<=1)
  return vertices.get(key)
 }
 for(let i=0;i<t.length;i+=24) {
  const a=vertex(i), b=vertex(i+8), c=vertex(i+16)
  for(const [u,v] of [[a,b],[b,c],[c,a]]) {
   assert.notEqual(u,v)
   const key = Math.min(u,v)*1e6+Math.max(u,v)
   const mask = u<v?1:2
   assert.equal(edges.get(key)&mask,0)
   edges.set(key,edges.get(key)|mask)
  }
  const cross=(t[i+8]-t[i])*(t[i+17]-t[i+1])-(t[i+9]-t[i+1])*(t[i+16]-t[i])
  volume += cross*t[i+2]/2
 }
 for(const mask of edges.values())assert.equal(mask,3)
 assert.ok(volume>0)
 return {volume,euler:vertices.size-edges.size+t.length/24}
}
async function run(){
 await assert.rejects(makeGFEMTopology(.1),RangeError)
 for(const angle of [-61,61,NaN]) await assert.rejects(makeGFEMTopology(.42,null,null,null,angle),RangeError)
 const stop = new AbortController()
 await assert.rejects(makeGFEMTopology(.4,()=>stop.abort(),stop.signal),{name:'AbortError'})
 const cancel = new AbortController()
 await assert.rejects(makeGFEMTopology(.42,null,cancel.signal,()=>cancel.abort()),{name:'AbortError'})
 const snapshots=[]
 const angled=await makeGFEMTopology(.42,null,null,async source=>{
  assert.equal(source.frame,snapshots.length)
  assert.equal(source.frames,source.frame+1)
  assert.equal(source.history.length,source.frames)
  assert.equal(source.angle,60)
  assert.ok(Math.abs(source.force[0]-Math.sqrt(.75))<1e-12)
  assert.ok(Math.abs(source.force[1]+.5)<1e-12)
  assert.throws(()=>source.get(source.frames),RangeError)
  await new Promise(resolve=>setTimeout(resolve,1))
  snapshots.push(source)
 },60)
 assert.equal(snapshots.length,49)
 assert.equal(snapshots.at(-1),angled)
 for(const i of [0,12,48]) {
  assert.equal(snapshots[i].history.length,i+1)
  assert.deepEqual(snapshots[i].get(),angled.get(i))
 }
 const opposite=await makeGFEMTopology(.42,null,null,null,-60)
 verifyCompliance(angled.history.at(-1),Math.sqrt(.75),-.5)
 verifyCompliance(opposite.history.at(-1),-Math.sqrt(.75),-.5)
 assert.notDeepEqual(angled.history.at(-1).density,opposite.history.at(-1).density)
 assert.ok(Math.abs(angled.history.at(-1).compliance-opposite.history.at(-1).compliance)<1e-6)
 for(const fraction of [.25,.42,.7]) {
  const source=await makeGFEMTopology(fraction)
  assert.equal(source.frame,48)
  assert.equal(source.frames,49)
  const first=source.history[0],last=source.history.at(-1)
  for(const frame of source.history) {
   assert.ok(frame.density.every(d=>d>=.000999 && d<=1.000001))
   assert.ok(Math.abs(frame.density.reduce((a,b)=>a+b,0)/2560-fraction)<1e-7)
  }
  assert.ok(last.compliance<first.compliance*.85)
  const start=checkSurface(source.get(0))
  assert.equal(start.volume,80*32*6)
  assert.equal(start.euler,2)
  const end=checkSurface(source.get())
  assert.ok(end.volume<start.volume)
  assert.ok(end.euler<=0)
  if(fraction===.42) {
   verifyCompliance(first)
   verifyCompliance(last)
   for(let i=1;i<48;i++)checkSurface(source.get(i))
  }
  console.log('Topology target',fraction,'compliance',first.compliance,'to',last.compliance,'Euler',end.euler)
 }
}
run().catch(e=>{console.error(e);process.exitCode=1})
