'use strict'
const assert=require('node:assert/strict')
const hertzModel=require('../../src/models/hertz'),{solve}=require('../../src/mechanics/elements')

// Hertz line contact, rigid cylinder on elastic half-space.
// https://mooseframework.inl.gov/bison/verification/Contact/contact_index.html
// Use the measured line load. A finite slab's approach is not a half-space
// load law and depends on depth and the remote boundary conditions.
function benchmark(level,hard){
 const m=hertzModel(level)
 if(!hard)delete m.contact
 const r=solve(m),p=r.results.flatMap(e=>e.contact??[])
 const {E,nu}=m.props,R=m.obstacles[0].radius,h=1.6/m.groups.Surface.length
 const P=2*r.R.reduce((s,x)=>s+x[2],0)
 const force=q=>-2*q.reaction[2]
 const integral=p.reduce((s,q)=>s+force(q),0)
 assert(P>0&&Math.abs(integral/P-1)<1e-7,'contact / base reaction balance')
 assert(p.length===4*m.groups.Surface.length&&p.every(q=>q.pressure>=0))
 const a=Math.sqrt(4*P*R*(1-nu*nu)/(Math.PI*E)),peak=2*P/(Math.PI*a)
 // For a semi-elliptic pressure profile the load-weighted mean x² is a²/4.
 // The outermost active point is a separate mesh-resolution check.
 const width=2*Math.sqrt(p.reduce((s,q)=>s+force(q)*q.point[0]**2,0)/integral)
 const edge=Math.max(...p.filter(q=>force(q)>1e-9*P).map(q=>q.point[0]))
 // Integrate over whole faces. Individual Gauss multipliers can oscillate.
 let maxError=0,central
 for(let i=1;i<=m.groups.Surface.length;i++){
  const x=i*h,u=Math.min(x/a,1)
  const mass=p.reduce((s,q)=>q.point[0]<x?s+force(q):s,0)
  const expected=a*peak*(Math.asin(u)+u*Math.sqrt(1-u*u))
  maxError=Math.max(maxError,Math.abs(mass-expected)/P)
  if(Math.abs(x-.32)<1e-10)central=mass/expected
 }
 const stats={method:hard?'hard':'penalty',level,cells:m.elements.length,points:p.length,
  lineLoad:P,hertzHalfWidth:a,momentHalfWidth:width,edge,hertzPeak:peak,
  centralRatio:central,maxCumulativeError:maxError,minGap:Math.min(...p.map(q=>q.gap))}
 console.log(stats)
 assert(Math.abs(edge-a)<1.5*h&&edge<1.6-h,'contact extent')
 assert(Math.abs(width/a-1)<.02,'second moment width')
 assert(Math.abs(central-1)<.02,'mean pressure in central 0.32 mm')
 assert(maxError<.02,'cumulative line load')
 assert(stats.minGap>=-(hard?1.1e-8:1e-4),'excess penetration')
 return stats
}
for(const hard of [false,true]){
 const coarse=benchmark(0,hard),fine=benchmark(1,hard)
 assert(Math.abs(coarse.lineLoad/fine.lineLoad-1)<.01,'mesh sensitivity')
}



