"use strict";
const assert = require("node:assert/strict");
const file = process.argv[2] || require("node:path").join(__dirname, "../../native/gfem.wasm");
const gfem = require("../../src/solver/bridge.js")(require("node:fs").readFileSync(file));
function evaluate(p,x) {
  const y=new Float64Array(42);
  gfem.call("gfem_ortho",Float64Array.from(p),Float64Array.from(x),y);
  return y;
}
const Q=[[.36,-.8,.48],[.48,.6,.64],[-.8,0,.6]];
const p=[140,60,30,.25,.2,-.1,16,10,13,...Q.flat()];
// Rotate local symmetric tensors independently of the kernel's engineering map.
function rotate([a,b,c,d,e,f],strain) {
  const h=strain ? .5 : 1;
  const tensor=[[a,h*d,h*f],[h*d,b,h*e],[h*f,h*e,c]];
  function component(i,j) {
    let x=0;
    for(let r=0;r<3;r++) for(let s=0;s<3;s++) x+=Q[i][r]*tensor[r][s]*Q[j][s];
    return x;
  }
  return [component(0,0),component(1,1),component(2,2),
          component(0,1)/h,component(1,2)/h,component(0,2)/h];
}
let error=0;
for(let m=0;m<6;m++) {
  const stress=Array.from({length:6},(_,i)=>+(i===m));
  const [a,b,c,d,e,f]=stress;
  const local=[(a-.25*b+.1*c)/140, b/60-.25*a/140-.2*c/60,
               c/30+.1*a/140-.2*b/60, d/16,e/10,f/13];
  const x=rotate(local,true), expected=rotate(stress,false), y=evaluate(p,x);
  for(let i=0;i<6;i++) {
    error=Math.max(error,Math.abs(y[i]-expected[i]));
    const delta=x.slice();
    delta[i]+=1e-5;
    const yp=evaluate(p,delta);
    for(let j=0;j<6;j++) {
      assert(Math.abs(y[6+i*6+j]-y[6+j*6+i])<1e-12);
      assert(Math.abs((yp[j]-y[j])/1e-5-y[6+j*6+i])<1e-8);
    }
  }
}
assert(error<1e-12);
const zero=Array(6).fill(0);
for(const [i,v] of [[0,0],[2,NaN],[3,5],[4,Infinity],[6,-1],[10,.8],[17,.601]]) {
  const bad=p.slice();
  bad[i]=v;
  assert.throws(()=>evaluate(bad,zero),/gfem_ortho failed/);
}
assert.throws(()=>evaluate(p,[0,0,0,NaN,0,0]),/gfem_ortho failed/);
console.log("Orthotropy checks passed. Maximum rotated unit stress error",error);
