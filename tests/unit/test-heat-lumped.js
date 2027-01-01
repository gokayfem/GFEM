'use strict'
const assert=require('node:assert/strict')
const bar=require('../../web/ui/heat')
const rt=require('../../src/models/model').getGFEM()
const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' != '+b)
// Independent sine expansion of the backward Euler recurrence on 12 intervals.
// Remove the steady ramp so both end values of the remaining field are zero.
for(const [hot,k,rho,cp] of [[120,.24,1300,1000],[120,170,2700,900],[180,105,8700,380],[30,401,8960,385]]){
 const capacity=rho*cp*1e-9
 const r=k/(rho*cp*.01**2)
 const x=bar(rt,hot,k,capacity)
 const steady=i=>20+(hot-20)*(1-i/12)
 const modes=[]
 for(let j=1;j<12;j++){
  const phase=Math.PI*j/12
  let start=0
  for(let i=1;i<12;i++)start+=(20-steady(i))*Math.sin(i*phase)/6
  modes.push({start,phase,ratio:1/(1+4*r*Math.sin(phase/2)**2)})
 }
 for(let t=0;t<=180;t++)for(let i=0;i<=12;i++){
  const expected=modes.reduce((s,m)=>s+m.start*m.ratio**t*Math.sin(i*m.phase),steady(i))
  const v=x[13*t+i]
  near(v,expected)
  assert(v>=20-1e-10&&v<=hot+1e-10)
  if(i>0)assert(v<=x[13*t+i-1]+1e-10)
 }
 if(k===.24)near(x[55*13+2],20.45764713709119)
}
// Steady uniform temperature stays unchanged, including all nodal endpoints.
for(const value of bar(rt,20,170,.00243))near(value,20)
console.log('Lumped thermal bar passed discrete sine histories and bounds at all 13 sections × 181 frames. Regression at 20 mm and 55 s is 20.457647 °C.')
