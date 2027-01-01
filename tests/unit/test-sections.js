'use strict'
const assert=require('node:assert/strict')
const S=require('../../src/solver/structural')
const {solve}=require('../../src/mechanics/elements')
const close=(a,b)=>assert(Math.abs(a-b)<1e-10*Math.max(1,Math.abs(b)),a+' != '+b)
const L=120,E=70000,nu=.3,G=E/(2*(1+nu)),R=10
const nodes=[[0,0,0],[L,0,0]],base={kind:'circle',diameter:2*R}
for(const type of ['Frame2','Beam2','BeamT2']){
 const make=props=>S[type].make(nodes,{E,...props})
 assert.deepEqual(make({}).k,make({width:10,height:10}).k)
 assert.equal(make({}).sample(new Float64Array(12)).length,8)
 for(const section of [null,[],false,'circle',{}, {...base,kind:'ellipse'}, {...base,wall:1},
  ...[null,NaN,Infinity,'20',-1,0].map(diameter=>({...base,diameter})),
  ...[null,NaN,Infinity,'2',-1,20,21].map(inner=>({...base,inner}))]){
  assert.throws(()=>make({section}),/section/i)
 }
 for(const field of ['width','height'])assert.throws(()=>make({section:base,[field]:5}),/width or height/)
 for(const r of [0,8]){
  const section=r?{...base,inner:2*r}:base
  const props={E,nu,section,shear:.85}
  const A=Math.PI*(R**2-r**2),I=Math.PI*(R**4-r**4)/4,J=2*I
  const q=make(props).section
  close(q.A,A);close(q.Iy,I);close(q.Iz,I);close(q.J,J)
  const plane=type==='Frame2',N=-500,Fy=30,Fz=plane?0:40,T=plane?0:-2400
  const s=solve({nodes,props,elements:[{type,nodes:[0,1]}],
   supports:[{nodes:[0],values:[0,0,0,0,0,0]}],
   loads:[{kind:'nodal',nodes:[1],vector:[N,Fy,Fz,T,0,0]}]})
  const tip=s.U[1],e=s.results[0],F=Math.hypot(Fy,Fz)
  const compliance=L**3/(3*E*I)+(type==='BeamT2'?L/(props.shear*G*A):0)
  close(tip[0],N*L/(E*A))
  close(tip[1],Fy*compliance)
  if(!plane){
   close(tip[2],Fz*compliance)
   close(tip[3],T*L/(G*J))
  }
  close(e.resultants[0].T,T)
  close(e.resultants[0].My,-Fz*L)
  close(e.resultants[0].Mz,Fy*L)
  assert.equal(e.samples.length,4)
  const tau=T*R/J
  for(const [j,sign] of [-1,1].entries()){
   const a=e.samples[j],b=e.samples[j+2]
   const sigma=N/A+sign*F*L*R/I
   close(a[0],sigma)
   close(a[3],sign*tau*Fz/F)
   close(a[5],-sign*tau*Fy/F)
   close(a[6],Math.sqrt(sigma**2+3*tau**2))
   close(b[0],N/A)
   close(b[6],Math.sqrt((N/A)**2+3*tau**2))
  }
  close(e.peak,e.samples[0][6])
 }
}
console.log('Circular and tube beam sections passed.')
