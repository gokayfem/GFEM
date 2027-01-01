"use strict"
const assert = require("node:assert/strict")
const {types, solve} = require("../../src/mechanics/elements")
const E = 70000, nu = .32, stretch = .003, taper = .20
function close(a,b,tol=1e-9) {
  assert.ok(Math.abs(a-b) <= tol*Math.max(1,Math.abs(b)), `${a} vs ${b}`)
}
const trace = s => s[0]+s[1]+s[2]
const work = (u,f) => u.reduce((sum,row,i) =>
  sum + row.reduce((a,x,d)=>a+x*f[i][d],0),0)

for (const type of ["Quad4","Hex8"]) {
  // The affine patch must survive mapping to a trapezoid with det J
  // proportional to 1 + taper * eta. Include a constant thermal strain.
  const nodes = types[type].nodes.map(([r,y,z])=>[r*(1+taper*y),y,z])
  function prescribed(bbar,eigen,fn) {
    const supports = nodes.map((p,i)=>({nodes:[i],values:fn(...p)}))
    return solve({nodes,mode:"strain",elements:[{type,nodes:nodes.map((p,i)=>i)}],
                  supports,props:{E,nu,bbar,eigen}})
  }
  const affine = (x,y,z) => [stretch*x+.001*y,-.002*y,.004*z]
  const patch = prescribed(true,.0004,affine), plain = prescribed(false,.0004,affine)
  close(patch.energy,plain.energy)
  patch.R.flat().forEach((v,i)=>close(v,plain.R.flat()[i]))
  patch.results[0].samples.forEach((s,i)=>s.forEach((v,d)=>close(v,plain.results[0].samples[i][d])))

  // Here du_x/dx = stretch * (eta+taper)/(1+taper*eta).
  // Integration cancels the denominator, so mean dilatation = stretch*taper.
  // The deviator and shear stresses must remain pointwise unchanged.
  const field = (x,y) => [stretch*x*y,0,0]
  const projected = prescribed(true,0,field), full = prescribed(false,0,field)
  const expected = E*stretch*taper/(1-2*nu)
  projected.results[0].samples.forEach((s,i)=>{
    const old = full.results[0].samples[i]
    close(trace(s),expected)
    for (let j=0;j<3;j++) close(s[j]-trace(s)/3,old[j]-trace(old)/3)
    for (const j of [3,4,5,6]) close(s[j],old[j])
  })
  assert.ok(projected.energy < full.energy)
  close(2*projected.energy,work(projected.U,projected.R))
}

// Lamé solution for a cylinder with zero axial strain, internal pressure
// and a traction-free outer wall. Radial and hoop stresses are A - B/r²
// and A + B/r². The plane-strain Hooke law gives hoop strain u(r)/r.
const ri=10, ro=20, height=1, p=10, nearNu=.4999
const A=p*ri**2/(ro**2-ri**2), B=A*ro**2
const exact=r=>(1+nearNu)*((1-2*nearNu)*A*r+B/r)/E
function tube(n,bbar) {
  const nodes=[], elements=[]
  for (let i=0;i<=n;i++) {
    const r=ri+(ro-ri)*i/n, a=2*i
    nodes.push([r,0,0],[r,height,0])
    if (i<n) elements.push({type:"Quad4",nodes:[a,a+2,a+3,a+1]})
  }
  const m={mode:"axisym",nodes,elements,props:{E,nu:nearNu,bbar},
           groups:{bore:[[1,0]]},loads:[{kind:"pressure",group:"bore",value:p}],
           supports:[{nodes:nodes.map((_,i)=>i),values:[null,0]}]}
  const result=solve(m)
  close(result.f[0][0]+result.f[1][0],2*Math.PI*ri*height*p)
  close(2*result.energy,work(result.U,result.f),1e-8)
  if (bbar) for (const {samples} of result.results)
    for (const s of samples) close(trace(s),trace(samples[0]),1e-8)
  const error=Math.max(...nodes.map(([r],i)=>Math.abs(result.U[i][0]/exact(r)-1)))
  return {bore:result.U[0][0],error}
}
const full=tube(8,false), coarse=tube(8,true), fine=tube(16,true)
assert.ok(full.bore < .8*exact(ri),"Fixture should expose locking with full integration")
assert.ok(coarse.error < .01 && coarse.error < full.error/10)
assert.ok(fine.error < coarse.error/2)
console.log("B-bar thermal patch, deviator, weighted trace and energy passed.")
console.log("Axisymmetric tube bore motion (mm)",{exact:exact(ri),full,coarse,fine})
