;(()=>{
'use strict'
function sphScene(name,resolution=12){
 if(!Number.isInteger(resolution)||resolution<8||resolution>20)
  throw new RangeError('Use an integer resolution from 8 to 20')
 if(!['dam','collision','drop'].includes(name))throw new RangeError('Unknown SPH scene: '+name)
 const d=.8/resolution,nx=Math.round(1.5*resolution),ny=Math.round(.5625*resolution),nz=resolution
 const x=[],v=[],box=[[0,0,0],[nx*d,ny*d,nz*d]]
 function particle(i,j,k,vx=0,vz=0){
  x.push((i+.5)*d,(j+.5)*d,(k+.5)*d)
  v.push(vx,0,vz)
 }
 for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){
  const z=(k+.5)*d
  if(name==='dam'){
   if((i+.5)*d<.4 && z<.66)particle(i,j,k)
  }else if(name==='collision'){
   // Two equal sheets rush towards the central gap.
   if((Math.min(i,nx-1-i)+.5)*d<.34 && z<.43)
    particle(i,j,k,i<nx/2?1.5:-1.5)
  }else{
   const dx=(i+.5-nx/2)*d,dy=(j+.5-ny/2)*d
   if(z<.2)particle(i,j,k)
   else if(dx*dx+dy*dy+(z-.59)**2<=.18**2)particle(i,j,k,0,-.8)
  }
 }
 const fluid=x.length/3
 // Continue the cell-centred lattice two cells beyond every face. Each
 // edge and corner cell belongs to the shell only once.
 for(let k=-2;k<nz+2;k++)for(let j=-2;j<ny+2;j++)for(let i=-2;i<nx+2;i++){
  if(i<0||j<0||k<0||i>=nx||j>=ny||k>=nz)particle(i,j,k)
 }
 return {x,v,fluid,box,spacing:d,rho0:1000,soundSpeed:18,nu:.002,gravity:[0,0,-9.81],
  scheme:'WCSPH',dt:.005,iterations:5}
}
if(typeof module!=='undefined')module.exports=sphScene
else globalThis.sphScene=sphScene
})()
