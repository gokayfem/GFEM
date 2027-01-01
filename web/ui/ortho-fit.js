// Measure projected extents in the axes of the last explicit fit.
// Drawing can change the viewing axes without changing pixels per model unit.
// Keep the pivot at the 3D bounds center, including for asymmetric parts.
function orthoFit(){
 let axes,cached,shape
 function reset(){axes=cached=shape=undefined}
 function measure(points,x,y,center){
  if(points===cached)return shape
  if(!axes)axes=[x,y]
  if(!center){
   const lo=points[0].slice(),hi=lo.slice()
   for(const p of points)for(let k=0;k<3;k++){
    lo[k]=Math.min(lo[k],p[k]);hi[k]=Math.max(hi[k],p[k])
   }
   center=lo.map((v,k)=>(v+hi[k])/2)
  }
  const [a,b]=axes
  let rx=0,ry=0,r2=0
  for(const p of points){
   const u=p[0]-center[0],v=p[1]-center[1],w=p[2]-center[2]
   rx=Math.max(rx,Math.abs(a[0]*u+a[1]*v+a[2]*w))
   ry=Math.max(ry,Math.abs(b[0]*u+b[1]*v+b[2]*w))
   r2=Math.max(r2,u*u+v*v+w*w)
  }
  // Bound end-on magnification for rods and degenerate point models.
  const floor=.2*(Math.sqrt(r2)||.5)
  cached=points
  return shape={center,width:2*Math.max(rx,floor),height:2*Math.max(ry,floor)}
 }
 function box(extent,x,y){
  if(!axes)axes=[x,y]
  const floor=.2*(Math.hypot(...extent)||1)
  const size=a=>Math.max(floor,extent.reduce((s,l,k)=>s+l*Math.abs(a[k]),0))
  return {width:size(axes[0]),height:size(axes[1])}
 }
 return {reset,measure,box}
}

// Normalize pixel, line and page deltas. A trackpad tick should not
// trigger a full wheel notch. Zoom around the cursor in CSS pixels.
function orthoWheel(e){
 const pixels=e.deltaY*(e.deltaMode===1?32:e.deltaMode===2?240:1)
 return Math.exp(-.0013*Math.min(240,Math.max(-240,pixels)))
}
function orthoZoomPan(pan,ratio,x,y){
 return [x+(pan[0]-x)*ratio,y+(pan[1]-y)*ratio]
}
