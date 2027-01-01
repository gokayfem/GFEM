"use strict";
const assert = require("node:assert/strict");
const {linkMesh} = require("../../src/models/link.js");
const gfem = require("../../src/solver/bridge.js")(require("node:fs").readFileSync(require('node:path').join(__dirname,'../../native/gfem.wasm')));

function near(a,b,scale=1) {
  assert.ok(Math.abs(a-b) <= 2e-11*Math.max(scale,Math.abs(b)), `${a} vs ${b}`);
}
function run(x,faces,f,size=4+x.length+faces.length/4) {
  const out = new Float64Array(size).fill(NaN);
  gfem.call("gfem_bearing",x,faces,Float64Array.from(f),out);
  return out;
}

for (const n of [4,8,12]) {
  const {X,Q} = linkMesh(n), x = Float64Array.from(X.flat());
  for (const side of [0,1]) {
    const [cx,r,h] = side ? [103,7,14] : [24,10,16];
    const N = 4*n, a = Math.PI/N;
    const area = 2*r*Math.sin(a)*h*N;
    // Reverse face order and rotate each corner list without changing winding.
    const qs = Q.filter(q=>q.side===side).reverse();
    const faces = Uint32Array.from(qs.flatMap(({nodes},k)=>
      nodes.map((_,i)=>nodes[(i+k)%4])));
    const grazing = [-Math.sin(a),Math.cos(a)];
    for (const f of [[0,0],[9600,0],[-9600,0],[0,-8500],[267,-501],grazing]) {
      const [fx,fy] = f, mag = Math.hypot(...f);
      const out = run(x,faces,f), pressures = out.subarray(4+x.length);
      near(out[2],area);
      near(out[0],mag ? area*(f===grazing ? .5-1/N : .5) : 0);
      assert.equal(out[1],Math.max(...pressures));
      assert.equal(out[3],0);

      // Independent reference normal from the face center and known bore center.
      const ref = new Float64Array(x.length);
      qs.forEach(({nodes},i)=>{
        let nx=0,ny=0;
        for (const k of nodes) { nx+=X[k][0]-cx; ny+=X[k][1]; }
        const r0 = Math.hypot(nx,ny);
        nx/=r0;
        ny/=r0;
        const p = Math.max(0,4*(fx*nx+fy*ny)/area);
        assert.ok(pressures[i]>=0);
        near(pressures[i],p);
        for (const k of nodes) {
          ref[3*k]   += nx*p*area/(4*qs.length);
          ref[3*k+1] += ny*p*area/(4*qs.length);
        }
      });
      let sx=0,sy=0,mx=0,my=0,mz=0;
      X.forEach(([u,v,w],i)=>{
        const j=3*i,dx=out[4+j],dy=out[5+j];
        near(dx,ref[j]);
        near(dy,ref[j+1]);
        assert.equal(out[6+j],0);
        sx+=dx;
        sy+=dy;
        mx-=w*dy;
        my+=w*dx;
        mz+=u*dy-v*dx;
      });
      near(sx,fx,mag);
      near(sy,fy,mag);
      near(mx,0,mag*h);
      near(my,0,mag*h);
      near(mz,cx*fy,mag*cx);
    }
  }
}

const {X,Q} = linkMesh(4), x = Float64Array.from(X.flat());
const faces = Uint32Array.from(Q.filter(q=>q.side===0).flatMap(q=>q.nodes));
const rejects = (v=x,q=faces,f=[3,4],size)=>assert.throws(()=>run(v,q,f,size),/gfem_bearing failed/);
rejects(x,faces,[0,NaN]);
rejects(x,faces,[1,2,3]);
rejects(x,faces,[1,2],x.length+4);
rejects(x.subarray(1));
rejects(x,faces.subarray(1));
rejects(x,faces.subarray(8));
rejects(x,faces.slice().reverse());
rejects(x,faces.slice().fill(X.length,0,1));
rejects(x,faces.slice().copyWithin(4,0,4));
rejects(x,faces.slice().fill(faces[0],1,2));
const warped = x.slice();
warped[3*faces[0]] += 0.1;
rejects(warped);
warped[3*faces[0]] = Infinity;
rejects(warped);
console.log("Bearing pressure, area, nodal loads, wrench and input guards passed on both link bores.");
