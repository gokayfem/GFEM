// End-of-build screen. Dimensions in mm, seconds per layer, temperatures in °C,
// diffusivity in mm²/s and linear expansion coefficient in µm/(m K).
;(()=>{
'use strict'
function run({layers,layer,seconds,nozzle,bed,air,diffusivity,alpha,length}){
 if(!Number.isSafeInteger(layers)||layers<1)throw RangeError('Expected a positive whole layer count.')
 if(![layer,seconds,diffusivity,length].every(x=>Number.isFinite(x)&&x>0)||
    ![nozzle,bed,air,alpha].every(Number.isFinite)||alpha<0)
  throw RangeError('Use positive dimensions, time and diffusivity, finite temperatures and nonnegative expansion.')
 const group=Math.ceil(layers/128),n=Math.ceil(layers/group),height=layers*layer
 const h=new Float64Array(n),t=new Float64Array(n)
 const upper=new Float64Array(n),rhs=new Float64Array(n)
 // Activate whole groups at nozzle temperature. The final group may be
 // thinner. Integrate each dwell with eight implicit finite-volume steps.
 for(let last=0;last<n;last++){
  const count=Math.min(group,layers-last*group)
  h[last]=layer*count
  t[last]=nozzle
  const scale=diffusivity*seconds*count/8
  for(let step=0;step<8;step++){
   // Thomas sweep. Shared face flux uses centre distance. The prescribed
   // bed touches the bottom face. Air film resistance assumes k/h_air=20 mm.
   for(let i=0;i<=last;i++){
    const a=scale/h[i]
    const left=a/(i?(h[i-1]+h[i])/2:h[i]/2)
    const right=a/(i<last?(h[i]+h[i+1])/2:h[i]/2+20)
    const pivot=1+left+right-(i?left*upper[i-1]:0)
    upper[i]=right/pivot
    rhs[i]=(t[i]+left*(i?rhs[i-1]:bed)+(i===last?right*air:0))/pivot
   }
   t[last]=rhs[last]
   for(let i=last-1;i>=0;i--)t[i]=rhs[i]+upper[i]*t[i+1]
  }
 }
 // Uniform stiffness, free plate. Integrate the zeroth and first moments of
 // piecewise constant cooling strain. Small-slope midspan sag = |κ| L²/8.
 let z=0,mean=0,moment=0
 for(let i=0;i<n;i++){
  const fraction=h[i]/height
  const strain=alpha*1e-6*(nozzle-t[i])
  mean+=fraction*strain
  moment+=fraction*strain*(z+fraction/2-0.5)
  z+=fraction
 }
 const bottom=t[0],top=t[n-1],contraction=length*mean,bow=1.5*Math.abs(moment)*length*length/height
 if(![height,bottom,top,contraction,bow].every(Number.isFinite))
  throw RangeError('Deposition inputs exceed numeric limits.')
 let warning='Screening only. End-of-build cell temperatures assume 1D conduction, a fixed bed and a 20 mm equivalent air film. Free contraction from nozzle temperature and small-slope bow ignore restraint, relaxation and post-build cooling.'
 if(group>1)warning+=' Up to '+group+' layers activated together per cell.'
 return {bottom,top,contraction,bow,warning}
}
globalThis.PrintDeposition={run}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintDeposition
})()
