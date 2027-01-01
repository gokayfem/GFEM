;(()=>{
'use strict'
const node=typeof module!=='undefined'
function hardPin(lug){
 const m=(node?require('./pin-example'):pinLug)(lug)
 m.name='Rigid pin · hard contact'
 m.notes='Elastic lug driven down 0.12 mm. The initial gap uses a 12 mm coaxial bore. Inspect the vertical obstacle force and compare meshes. Local pressure is mesh-sensitive, particularly near the ends of the pin.'
 m.contact={method:'hard',tolerance:1e-8}
 m.obstacles.forEach(o=>o.boreRadius=12)
 m.steps={factors:[0,.5,.8,.84,.86,.88,.90,.92,.94,.96,.98,1]}
 return m
}
function twoLoads(){
 const m=structuredClone((node?require('./advanced-examples'):advancedExamples).tube)
 m.name='Tube under two pulses'
 m.notes='A steel tube with a rigid end segment. The lateral and vertical tip loads peak 0.5 ms apart. Edit the separate load factors to change their timing. Linear elastic, undamped motion.'
 m.props.E=210000
 m.props.rho=7.85e-9
 m.equations=[{kind:'rigid',master:3,slave:4}]
 m.loads=[[0,220,0],[0,0,-300]].map(vector=>({nodes:[4],kind:'nodal',vector}))
 const pulse=c=>Array.from({length:161},(_,j)=>Math.abs(j-c)>16?0:.5*(1+Math.cos((j-c)*Math.PI/16)))
 m.transient={dt:.0000125,factors:Array(161).fill(1),loadFactors:[pulse(24),pulse(64)]}
 return m
}
const api={hardPin,twoLoads}
if(node)module.exports=api
else globalThis.contactExamples=api
})()
