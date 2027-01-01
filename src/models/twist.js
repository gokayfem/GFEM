"use strict";

// T01 coarse model. SI internally. Output trace remains SI, display frames use mm, µm, MPa.
function runTwist(runtime, force = 300, torque = 8, E = 70e9, stop = null) {
  if (![force, torque, E].every(Number.isFinite) || E <= 0)
    throw new RangeError("Expected finite force, torque and positive Young's modulus");
  if (stop !== null && (!Number.isFinite(stop.gap_m) || stop.gap_m < 0 ||
      !Number.isFinite(stop.stiffness_N_m) || stop.stiffness_N_m <= 0))
    throw new RangeError("Expected a nonnegative stop gap and positive spring stiffness");
  const nx = 8, nt = 12, ne = nx * nt, ring = 2 * nt, n = 3 * (nx + 1) * ring;
  const steps = 400, dt = .004 / steps;
  const D = Float64Array, x = new D(n), h = new Uint32Array(8*ne), props = new D(4*ne);
  const faces = [], tip = [];
  const idx = (i,j,k) => ring*k + 2*(j%nt) + i;
  let width = 0;
  for (let k=0; k<=nx; k++) {
    const s=k/nx, c=Math.cos(1.65*s), b=Math.sin(1.65*s);
    for (let j=0; j<nt; j++) {
      const t=j*2*Math.PI/nt;
      for (let i=0; i<2; i++) {
        const r=i ? 1+.09*Math.cos(3*t) : .53;
        const y=.035*(r*Math.cos(t)+.12*(1-i))*(1-.24*s);
        const z=.021*r*Math.sin(t)*(1-.24*s);
        x.set([.18*s, y*c-z*b+.012*Math.sin(Math.PI*s), y*b+z*c], 3*idx(i,j,k));
      }
      if (k===nx) continue;
      const e=k*nt+j;
      // Blood Hex8 bits in radial, angular, axial order.
      const cell=Array.from({length:8}, (_,a)=>idx(a&1,j+((a>>1)&1),k+(a>>2)));
      h.set(cell,8*e);
      width=Math.max(width,3*(1+Math.max(...cell)-Math.min(...cell)));
      props.set([E,.33,0,2700],4*e);
      const face=(...ids)=>faces.push([...ids.map(i=>cell[i]),e]);
      face(0,4,6,2);
      face(1,3,7,5);
      if (k===0) face(0,2,3,1);
      if (k===nx-1) {
        face(4,5,7,6);
        tip.push(...faces.at(-1).slice(0,4));
      }
    }
  }
  const K=new D(n*width), M=new D(n*width), g=new D(200*ne);
  runtime.call("gfem_build",x,h,props,K,M,new D(n),g);
  function unitLoad(mode,tx,fz) {
    const out=new D(4+n);
    runtime.call("gfem_load",x,new Uint32Array(tip),new D([mode,tx,0,fz,0,0,0]),out);
    return out.subarray(4);
  }
  const F=unitLoad(2,0,1), T=unitLoad(4,1,0);
  const pulse=(t,d)=>t>0 && t<d ? Math.sin(Math.PI*t/d)**2 : 0;
  const forces=new D((steps+1)*n), states=new D(3*forces.length);
  const fixed=new Uint32Array(n).fill(1,0,3*ring);
  const loads=[];
  for (let j=0;j<=steps;j++) {
    const t=j*dt, f=force*pulse(t,.001), m=torque*pulse(t-.0004,.0006);
    loads.push([f,m]);
    for (let i=n-3*ring;i<n;i++) forces[j*n+i]=f*F[i]+m*T[i];
  }
  if (stop) {
    const params=new D(n+2);
    params.set(F);
    params.set([stop.gap_m,stop.stiffness_N_m],n);
    runtime.call("gfem_stop",K,M,fixed,forces,dt,params,states);
  } else runtime.call("gfem_dynamic",K,M,fixed,forces,dt,states);

  // Recompute balance and work independently from the returned states and symmetric bands.
  function multiply(A,v,out) {
    out.fill(0);
    for (let i=0;i<n;i++) {
      const row=i*width, end=Math.min(width,i+1);
      let sum=A[row]*v[i];
      for (let d=1;d<end;d++) {
        const a=A[row+d];
        sum+=a*v[i-d];
        out[i-d]+=a*v[i];
      }
      out[i]=sum;
    }
  }
  const ku=new D(n), ma=new D(n), mv=new D(n), samples=new D(64*ne+1);
  const frames=[], trace=[], volumes=new D(ne);
  for (let e=0;e<ne;e++) for (let q=0;q<8;q++) volumes[e]+=g[e*200+25*q+24];
  let work=0, maxErr=0, maxEnergy=0, residual=0, peakZ=0, peakSpin=0;
  let peakReaction=0, firstActive=null;
  for (let j=0;j<=steps;j++) {
    const p=3*j*n, u=states.subarray(p,p+n), v=states.subarray(p+n,p+2*n);
    multiply(K,u,ku);
    multiply(M,v,mv);
    multiply(M,states.subarray(p+2*n,p+3*n),ma);
    let kin=0, strain=0, res2=0, spin=0;
    const mean=[0,0,0];
    for (let i=n-3*ring;i<n;i++) {
      mean[i%3]+=F[i-i%3+2]*u[i];
      spin+=T[i]*u[i];
    }
    const compression=stop ? Math.max(0,mean[2]-stop.gap_m) : 0;
    const reaction=stop ? stop.stiffness_N_m*compression : 0;
    const spring=.5*reaction*compression;
    if (reaction>0 && firstActive===null) firstActive=j;
    peakReaction=Math.max(peakReaction,reaction);
    for (let i=3*ring;i<n;i++) {
      kin+=.5*v[i]*mv[i];
      strain+=.5*u[i]*ku[i];
      res2+=(ma[i]+ku[i]-forces[j*n+i]+reaction*F[i])**2;
      if (i<n-3*ring) continue;
      if (j) work+=.5*(forces[j*n+i]+forces[(j-1)*n+i])*(u[i]-states[p-3*n+i]);
    }
    peakZ=Math.max(peakZ,Math.abs(mean[2])*1e6);
    peakSpin=Math.max(peakSpin,Math.abs(spin)*1e3);
    maxErr=Math.max(maxErr,Math.abs(kin+strain+spring-work));
    maxEnergy=Math.max(maxEnergy,kin+strain+spring);
    residual=Math.max(residual,Math.sqrt(res2));
    if (j%4) continue;
    trace.push([j*dt,...mean,spin,...loads[j],kin,strain,work]);
    if (stop) trace.at(-1).push(reaction,spring); // compressive magnitude (N), stored energy (J)
    runtime.call("gfem_sample",h,props,g,u,ku,samples);
    // Match the reference by averaging stress tensors before forming von Mises.
    const vm=[];
    for (let e=0;e<ne;e++) {
      const avg=[0,0,0,0,0,0];
      for (let q=0;q<8;q++) {
        const a=8*e+q, weight=g[25*a+24]/volumes[e];
        for (let d=0;d<6;d++) avg[d]+=samples[8*a+d]*weight;
      }
      const [xx,yy,zz,xy,yz,xz]=avg;
      vm.push(Math.sqrt(.5*((xx-yy)**2+(yy-zz)**2+(zz-xx)**2)+3*(xy*xy+yz*yz+xz*xz))/1e6);
    }
    frames.push([Array.from(u,d=>d*1e6),vm]);
  }
  const log={n:1,frozen:false,elements:ne,free_dof:n-3*ring,steps,
    volume_m3:volumes.reduce((a,b)=>a+b,0),energy_defect:maxEnergy ? maxErr/maxEnergy : 0,
    max_free_residual_N:residual,peak_abs_tip_z_um:peakZ,peak_abs_spin_mrad:peakSpin};
  if (stop) Object.assign(log,{peak_stop_reaction_N:peakReaction,first_active_step:firstActive});
  return {x:Array.from({length:n/3},(_,i)=>Array.from(x.subarray(3*i,3*i+3),d=>1000*d)),
    faces,frames,trace,log};
}
if (typeof module!=="undefined" && module.exports) {
  module.exports=runTwist;
  module.exports.runTwist=runTwist;
} else globalThis.runTwist=runTwist;
