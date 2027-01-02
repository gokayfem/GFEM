;globalThis.printPreview=function printPreview(gpu,overlay){
 'use strict'
 const viewer=spatial(gpu,overlay)
 function draw(mesh,{view='solid',wire=false,smooth=false,bed=null,hot=[],stress=null}={}){
  // spatial reserves 7 for the neutral surface and 0–6 for the color ramp.
  const count=mesh.faces.length
  let faceValues
  if(view==='stress'&&stress?.length===count){
   let peak=0
   for(const value of stress)if(Number.isFinite(value))peak=Math.max(peak,value)
   faceValues=Float32Array.from(stress,value=>
    Number.isFinite(value)?6*Math.max(0,value)/(peak||1):7)
  }else if(['overhang','wall','defects'].includes(view)){
   faceValues=new Float32Array(count).fill(7)
   for(const index of hot)faceValues[index]=6
  }
  viewer.mesh(mesh,{wire,bed,faceValues,smooth:smooth&&!wire&&view==='solid'})
 }
 return {draw,fit:viewer.fit,reset:viewer.reset}
}
