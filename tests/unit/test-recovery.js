'use strict'
const {recover,stressValue}=require('../../src/solver/recovery')
const assert=require('node:assert/strict')
const close=(a,b)=>assert(Math.abs(a-b)<1e-10*Math.max(1,Math.abs(b)),a+' != '+b)
const components=['xx','yy','zz','xy','yz','xz']
const tensor=[1,-2,3,-4,5,-6]
components.forEach((key,i)=>close(stressValue(tensor,key),tensor[i]))
assert.throws(()=>stressValue(tensor,'unknown'),/Unknown stress field/)

// Rotate known principal stresses about two axes. Include repeated,
// nearly repeated, hydrostatic, mixed and purely compressive stresses.
for(const values of [[90,10,-65],[0,0,0],[17,17,17],[42,42,-30],
 [90,2,2+1e-8],[-50,-10,-40],[4,4,0]]){
 const sorted=values.slice().sort((a,b)=>b-a)
 for(let j=0;j<13;j++){
  const a=j*.23,b=j*.31,c=Math.cos(a),s=Math.sin(a),C=Math.cos(b),S=Math.sin(b)
  const R=[[c*C,-s,c*S],[s*C,c,s*S],[-S,0,C]]
  const at=(i,k)=>values.reduce((sum,v,l)=>sum+R[i][l]*v*R[k][l],0)
  const v=[at(0,0),at(1,1),at(2,2),at(0,1),at(1,2),at(0,2)]
  sorted.forEach((sigma,i)=>close(stressValue(v,'s'+(i+1)),sigma))
  close(stressValue(v,'tau'),(sorted[0]-sorted[2])/2)
  close(stressValue(v),stressValue([...values,0,0,0]))
 }
}
close(stressValue([1e14,1e14,1e14,0,.003,0],'tau'),.003)
const h=[0,1,2,3,4,5,6,7]
const props=[1000,.25,0,0]
const samples=new Float64Array(129)
const m={H:[h],material:[props]}
const s={m,samples}
const poly=(x,y,z)=>70+2*x+3*y+5*z+7*x*y+11*x*z+13*y*z+17*x*y*z
const q=1/Math.sqrt(3)
for(let i=0;i<8;i++)samples[8*i]=poly((i&4)?q:-q,(i&2)?q:-q,(i&1)?q:-q)
recover(s)[0].forEach((a,i)=>close(a,poly((i&1)?1:-1,(i&2)?1:-1,(i&4)?1:-1)))
m.H.push([1,8,3,9,5,10,7,11])
m.material.push(props.slice())
for(let i=0;i<8;i++){
 samples[8*i]=30
 samples[64+8*i]=-10
}
// Opposite signs: average axial stress +10 MPa. Averaging von Mises directly would give 20.
let result=recover(s)
close(result[0][0],30)
close(result[0][1],10)
close(result[1][0],10)
close(recover(s,'s1')[0][1],10)
close(recover(s,'s3')[0][1],0)
close(recover(s,'tau')[0][1],5)
m.material[1][0]=2000
result=recover(s)
close(result[0][1],30)
close(result[1][0],10)
close(recover(s,'xx')[1][0],-10)
close(recover(s,'s3')[1][0],-10)
m.material[1][0]=1000
m.regions=['Core','Skin']
close(recover(s)[0][1],30)

// Independent order and shear check against the compiled Hex8 on a unit cube.
// u_x = 0.001*y*z implies pure shear tau_xy = 0.4*z, tau_xz = 0.4*y.
const runtime=require('../../src/solver/bridge')(require('node:fs').readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')))
const f=n=>new Float64Array(n)
const X=h.map(i=>[i&1,(i>>1)&1,(i>>2)&1])
const u=f(X.flatMap(([,y,z])=>[.001*y*z,0,0]))
const H=new Uint32Array(h),g=f(200),gp=f(65)
runtime.call('gfem_build',f(X.flat()),H,f(props),f(576),f(0),f(24),g)
runtime.call('gfem_sample',H,f(props),g,u,f(24),gp)
const original=gp.slice()
const shear={m:{H:[h],material:[props]},samples:gp}
const vm=recover(shear)[0]
X.forEach(([,y,z],i)=>close(vm[i],.4*Math.sqrt(3)*Math.hypot(y,z)))
components.forEach((key,k)=>recover(shear,key)[0].forEach((v,i)=>
 close(v,k===3?.4*X[i][2]:k===5?.4*X[i][1]:0)))
recover(shear,'s3')[0].forEach((v,i)=>close(v,-vm[i]/Math.sqrt(3)))
assert.deepEqual(gp,original)
console.log('Recovered stress checks passed')

