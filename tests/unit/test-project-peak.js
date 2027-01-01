'use strict'
const assert=require('node:assert/strict')
const P=require('../../src/project/project')
const agent=require('../../src/project/agent-results')
const {solve}=require('../../src/mechanics/elements')
const impact=require('../../examples/impact.json')
const run=m=>{const p=P.empty();return P.execute(p,P.addModel(p,m))}
const peak=r=>r.summary['Peak translation · mm']
const largest=U=>Math.max(...U.map(x=>Math.hypot(x[0],x[1],x[2])))
const near=(a,b)=>assert(Math.abs(a-b)<=1e-9*Math.max(1,Math.abs(b)),a+' != '+b)

const beam={nodes:[[0,0,0],[100,0,0]],elements:[{type:'Beam2',nodes:[0,1]}],props:{E:2e5},
 supports:[{nodes:[0],values:[0,0,0,0,0,0]}],loads:[{kind:'nodal',nodes:[1],vector:[0,-1000,0]}]}
const still=run(beam)
near(peak(still),2)
assert(!('Relative energy residual' in still.summary)&&!('warning' in still))

// Loading and full unloading. The final frame returns to zero.
const cycle=run({...beam,steps:{factors:[1,0]}})
near(largest(cycle.U),0)
near(peak(cycle),2)
near(peak(agent.query(cycle)),2)

// The peak frame falls between the frames kept for playback.
const factors=Array(301).fill(0)
factors[151]=1
const spike=run({...beam,steps:{factors}})
assert(spike.timeline.every(f=>largest(f.U)<1))
near(peak(spike),2)

// Transient histories use every frame as well.
const pulse={...beam,props:{E:2e5,rho:7.8e-9},transient:{dt:1e-4,factors:Array.from({length:60},(_,i)=>i<8?1:0)}}
const frames=solve(pulse).transient.frames
const top=Math.max(...frames.map(f=>largest(f.U)))
assert(top>1.01*largest(frames.at(-1).U))
near(peak(run(pulse)),top)

const fine=run(impact)
assert(fine.summary['Relative energy residual']>0&&fine.summary['Relative energy residual']<.01)
assert(!('warning' in fine))
assert.equal(agent.query(fine).review,false)
const coarse=run({...impact,transient:{...impact.transient,dt:.07,factors:Array(10).fill(0)}})
assert(coarse.summary['Relative energy residual']>.3)
assert.match(coarse.warning,/Energy residual.*Reduce the time step/)
const seen=agent.query(coarse)
assert.equal(seen.warning,coarse.warning)
assert.equal(seen.review,true)
assert.equal(seen.summary['Relative energy residual'],coarse.summary['Relative energy residual'])
console.log('Project peak translation covers all frames and coarse transient runs warn.')
