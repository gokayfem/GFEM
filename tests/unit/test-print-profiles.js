'use strict'
const assert=require('node:assert/strict')
const profiles=require('../../src/print/profiles')
const {printers,materials,estimate}=profiles
assert.equal(globalThis.PrintProfiles,profiles)
assert.deepEqual(printers[0].bed,[220,220,250])
assert.equal(printers[0].nozzle,0.4)
assert.equal(printers[0].layer,0.2)
for(const p of printers)assert.ok(p.bed.length===3&&p.bed.every(x=>x>0)&&p.nozzle>p.layer&&p.layer>0)
for(const m of materials)assert.ok(m.name&&m.density>0)
const base={volume:1000,area:600,nozzle:0.4,layer:0.2,walls:2,fill:25,density:1.2}
const result=estimate(base)
// 400 mm³ of shell plus one quarter of the remaining 600 mm³.
assert.ok(Math.abs(result.grams-0.66)<1e-12)
assert.ok(Math.abs(result.metres*Math.PI*0.875**2-0.55)<1e-12)
assert.equal(result.solidGrams,1.2)
assert.match(result.warning,/1\.75 mm/)
assert.equal(estimate({...base,walls:0,fill:0}).grams,0)
assert.equal(estimate({...base,fill:100}).grams,1.2)
assert.equal(estimate({...base,walls:8}).grams,1.2)
assert.equal(estimate({...base,volume:0}).metres,0)
assert.match(estimate({...base,layer:0.5}).warning,/nozzle/)
for(const change of [{volume:-1},{area:NaN},{layer:0},{nozzle:0},{density:Infinity},
 {walls:-1},{walls:1.5},{fill:-1},{fill:101},{volume:Number.MAX_VALUE,density:1e6}])
 assert.throws(()=>estimate({...base,...change}),RangeError)
