// node tools/validation/compare-cubic.cjs PATH_TO_SPLISHSPLASH_CHECKOUT PATH_TO_CLANG++
'use strict'
const fs=require('node:fs'),path=require('node:path')
const run=require('node:child_process').execFileSync
const assert=require('node:assert/strict')
const header=fs.readFileSync(path.join(process.argv[2],'SPlisHSPlasH','SPHKernels.h'),'utf8').replace(/\r/g,'')
const body=header.match(/class CubicKernel\s*\{[^]*?\n\s*\};/)?.[0]
assert(body,'Expected CubicKernel')
const dir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'gfem-cubic-'))
const cc=process.argv[3]||'clang++'
// Isolate the original header's class without building the upstream application.
// A radial vector shim suffices to evaluate the kernel along positive X.
const probe=`
#include <cmath>
#include <cstdio>
#ifndef M_PI
#define M_PI 3.141592653589793
#endif
using Real=double;
struct Vector3r{
 double x;
 double norm()const{return std::abs(x);}
 static Vector3r Zero(){return {0};}
 Vector3r operator/(double r)const{return {x/r};}
 void operator/=(double r){x/=r;}
 void setZero(){x=0;}
};
Vector3r operator*(double a,Vector3r b){return {a*b.x};}
${body}
Real CubicKernel::m_radius, CubicKernel::m_h, CubicKernel::m_k, CubicKernel::m_W_zero;
int main(){
 double hs[]={.01,.13333333333333333,1.0,2.0};
 for(double h:hs){
  CubicKernel::setRadius(h);
  for(int i=-1;i<=1001;i++){
   double x=i<0?1e-6:h*i/1000.0;
   std::printf("%.17g %.17g %.17g %.17g %.17g\\n",
    h,x,CubicKernel::W_zero(),CubicKernel::W(x),CubicKernel::gradW(Vector3r{x}).x);
  }
 }
}`
try{
 const file=path.join(dir,'probe.cpp'),exe=path.join(dir,'probe.exe')
 fs.writeFileSync(file,probe)
 run(cc,['-std=c++17','-O2','-static',file,'-o',exe])
 const samples=run(exe,[],{encoding:'utf8'}).trim().split(/\r?\n/)
 const rt=require('../../src/solver/bridge')(fs.readFileSync(path.join(__dirname,'../../native/gfem.wasm')))
 const F=Float64Array,csr=Uint32Array.of(0,1,2),ids=Uint32Array.of(1,0)
 let wErr=0,gErr=0
 for(const line of samples){
  const [h,x,zero,w,grad]=line.split(' ').map(Number)
  const pts=F.of(x,0,0,0,0,0),params=F.of(h,1,1,1),rho=new F(2),p=new F(2),acc=new F(6)
  rt.call('gfem_sph_density',pts,csr,ids,params,rho)
  wErr=Math.max(wErr,Math.abs(rho[0]-zero-w)*h**3)
  // Unit mass, uniform rho=2 and p=(2^7-1)/7 imply ax = -(p/2) gradW.
  rt.call('gfem_sph_pressure',pts,csr,ids,params,F.of(2,2),p,acc)
  gErr=Math.max(gErr,Math.abs(-acc[0]*14/127-grad)*h**4)
 }
 assert(samples.length===4012&&wErr<1e-12&&gErr<1e-12)
 console.log('Upstream CubicKernel · '+samples.length+' samples, max abs errors scaled by h^3 and h^4: '+wErr+', '+gErr)
}finally{fs.rmSync(dir,{recursive:true,force:true})}
