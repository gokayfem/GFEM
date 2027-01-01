'use strict'
const assert=require('node:assert/strict')
const {example,run}=require('../../src/studies/material-study')
const {model}=example()
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const fit=samples=>run(model,{samples,nu:.3}).material
let seed=2027
const uniform=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
const gauss=()=>Math.sqrt(-2*Math.log(uniform()+1e-12))*Math.cos(2*Math.PI*uniform())
const curve=(n,ratio,noise,knee=.003)=>seq(n,i=>{
 const x=(i+1)/n*.01,y=2e5*Math.min(x,knee)+ratio*2e5*Math.max(0,x-knee)
 return [x,Math.max(0,y+noise*gauss())]
})

// Elastic data with measurement noise has no yield point.
const noise=[.3,-.2,.4,.1,-.1,.2,-.3,-.2,-.4,-.3]
assert.throws(()=>fit(seq(10,i=>[(i+1)*1e-4,20*(i+1)+noise[i]])),/slope drop|elastic slope|yielding/i)
// A clean but negligible kink is not yielding.
assert.throws(()=>fit(curve(20,.95,0)),/slope drop/)
// A large apparent drop inside heavy scatter is not significant.
assert.throws(()=>fit([[.001,110],[.002,190],[.003,320],[.004,380],[.005,520],[.006,560],[.007,700],[.008,690]]),/significantly/)
let accepted=0
for(const n of [6,12,40])for(let k=0;k<40;k++){
 try{fit(curve(n,1,60));accepted++}catch(e){assert.match(e.message,/Material study/)}
}
assert(accepted<=6,accepted+' elastic curves accepted')

// Genuine yielding survives noise, strong hardening and few samples.
for(const [n,ratio,scatter] of [[8,.01,10],[12,.1,25],[20,.6,10],[60,.02,20],[200,.3,15]]){
 const p=fit(curve(n,ratio,scatter,.004))
 assert(Math.abs(p.E/2e5-1)<.08,p.E)
 assert(Math.abs(p.plastic.yield/800-1)<.15,p.plastic.yield)
}
const four=fit([[.001,200],[.002,400],[.003,410],[.004,420]])
assert(Math.abs(four.plastic.yield-400)<1e-6)
const rounded=fit([[.001,200.4],[.002,399.7],[.003,420.3],[.004,439.8]])
assert(Math.abs(rounded.plastic.yield-400)<5)
console.log('Calibration rejects elastic noise and keeps genuine bilinear fits.')
