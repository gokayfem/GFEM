"use strict";
// Unit cube, zero boundary, k = rho*c = 1. Same data as heat3d.py.
// Run with node tests/unit/test-heat.js after building native/gfem.wasm.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const gfem = require("../../src/solver/bridge")(fs.readFileSync(require("node:path").join(__dirname,"../../native/gfem.wasm")));
const F = Float64Array, U = Uint32Array;
const tf = .008;
const modes = [[1,1,1,1],[.3,1,2,3],[-.15,3,2,2]].map(([a,...indices]) =>
  ({a,k:indices.map(i => i*Math.PI)}));
const corners = Array.from({length:8},(_,i)=>[i&1,(i>>1)&1,i>>2]);

function solution(n, steps, theta) {
  // Tensor product of uniform linear elements with consistent capacity.
  const terms = modes.map(({a,k}) => {
    const rate = k.reduce((sum,w) => {
      if (!n) return sum+w*w;
      const c = Math.cos(w/n);
      return sum + 6*n*n*(1-c)/(2+c);
    },0);
    const z = steps ? rate*tf/steps : 0;
    return {k, amplitude:a*(steps ? ((1-(1-theta)*z)/(1+theta*z))**steps : Math.exp(-rate*tf))};
  });
  return (x,y,z) => terms.reduce((v,{k,amplitude}) =>
    v+amplitude*Math.sin(k[0]*x)*Math.sin(k[1]*y)*Math.sin(k[2]*z),0);
}

function cube(n) {
  const m=n+1, size=m**3, id=(x,y,z)=>x+m*(y+m*z);
  const h=new U(8*n**3), g=new F(200*n**3), fix=new U(size), initial=new F(size);
  // All cells are translations of one brick, so build its gradients once.
  const brick = new F(200);
  gfem.call("gfem_build",F.from(corners.flat(),x=>x/n),U.from(corners.keys()),
    F.of(1,.25,0,0),new F(576),new F(0),new F(24),brick);
  let e=0;
  for(let z=0;z<=n;z++) for(let y=0;y<=n;y++) for(let x=0;x<=n;x++) {
    const i=id(x,y,z);
    if (x===0 || y===0 || z===0 || x===n || y===n || z===n) fix[i]=1;
    else for(const {a,k} of modes)
      initial[i]+=a*Math.sin(k[0]*x/n)*Math.sin(k[1]*y/n)*Math.sin(k[2]*z/n);
    if(x<n && y<n && z<n) {
      h.set(corners.map(([a,b,c])=>id(x+a,y+b,z+c)),8*e);
      g.set(brick,200*e++);
    }
  }
  function nodal(fn) {
    return F.from(initial,(_,i)=>fn((i%m)/n,(Math.floor(i/m)%m)/n,Math.floor(i/(m*m))/n));
  }
  function solve(steps,theta) {
    const states=new F(size*(steps+1));
    gfem.call("gfem_thermal",h,g,new F(2*e).fill(1),fix,initial,new F(size),
      F.of(tf/steps,theta),states);
    for(let j=0;j<=steps;j++) for(let i=0;i<size;i++)
      if(fix[i]) assert.equal(states[j*size+i],0);
    const u=states.subarray(steps*size);
    const expected=nodal(solution(n,steps,theta));
    for(let i=0;i<size;i++) assert.ok(Math.abs(u[i]-expected[i])<2e-12,"modal amplification");
    return u;
  }
  // Relative L2 by 3^3 Gauss points. For temporal errors interpolate both
  // nodal fields, which gives exactly the consistent mass norm.
  function error(u,ref) {
    const r=Math.sqrt(.6), rule=[[(1-r)/2,5],[.5,8],[(1+r)/2,5]];
    let err=0, norm=0;
    for(const [a,wa] of rule) for(const [b,wb] of rule) for(const [c,wc] of rule) {
      const shape=corners.map(([x,y,z])=>(x?a:1-a)*(y?b:1-b)*(z?c:1-c));
      const weight=wa*wb*wc;
      let p=0;
      for(let z=0;z<n;z++) for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
        let value=0, target=0;
        for(let i=0;i<8;i++) {
          const j=h[p++];
          value+=shape[i]*u[j];
          if(ref instanceof F) target+=shape[i]*ref[j];
        }
        if(typeof ref==="function") target=ref((x+a)/n,(y+b)/n,(z+c)/n);
        err+=weight*(value-target)**2;
        norm+=weight*target**2;
      }
    }
    return Math.sqrt(err/norm);
  }
  return {solve,error,nodal};
}

function check(label,levels,errors,order,tolerance=.07) {
  const rates=errors.slice(1).map((v,i)=>Math.log(errors[i]/v)/Math.log(levels[i+1]/levels[i]));
  console.log(label,{levels,errors,rates});
  assert.ok(rates.every(r=>r>0) && Math.abs(rates.at(-1)-order)<tolerance);
}
const ns=[4,6,8], steps=[4,8,16,32];
const fine=cube(8), exactTime=fine.nodal(solution(8));
for(const theta of [1,.5]) {
  const errors=steps.map(count=>fine.error(fine.solve(count,theta),exactTime));
  check(theta===1?"Backward Euler steps":"Crank-Nicolson steps",steps,errors,theta===1?1:2);
}
const exactSpace=solution();
check("Cells per axis, Crank-Nicolson 64 steps",ns,ns.map(n=>{
  const mesh=cube(n);
  const measured=mesh.error(mesh.solve(64,.5),exactSpace);
  const spatial=mesh.error(mesh.nodal(solution(n)),exactSpace);
  console.log("Exact semidiscrete spatial error",n,spatial);
  assert.ok(Math.abs(measured-spatial)<1e-5);
  return measured;
}),2,.2); // High modes are under-resolved on these small grids.

