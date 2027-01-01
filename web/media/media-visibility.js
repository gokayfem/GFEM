;(()=>{
// Immutable Media arrays retain their original order, including the
// correspondence to scalar fields, smooth normals and baked irradiance.
const block=256*3,cache=new WeakMap()
function clusters(a){
 const boxes=new Float32Array(Math.ceil(a.length/(8*block))*12)
 for(let start=0,j=0;start<a.length;start+=8*block,j+=12){
  const end=Math.min(start+8*block,a.length)
  for(let k=0;k<6;k++)boxes[j+k]=boxes[j+6+k]=a[start+k]
  for(let i=start+8;i<end;i+=8)for(let k=0;k<6;k++){
   const x=a[i+k]
   boxes[j+k]=Math.min(boxes[j+k],x)
   boxes[j+6+k]=Math.max(boxes[j+6+k],x)
  }
 }
 cache.set(a,boxes)
 return boxes
}
// Project a box onto a camera or section axis. Round uniforms like
// WebGL and allow slack for shader arithmetic and interpolation.
function outside(axis,c,r,scale,shift,half){
 let mid=shift,span=0
 for(let k=0;k<3;k++){
  const w=axis[k]*scale
  mid+=w*c[k]
  span+=Math.abs(w)*r[k]
 }
 return Math.abs(mid)>half+span+1e-5*(1+Math.abs(shift))
}
function ranges(a,bounds,cam,frame,p,normal,offset){
 const count=a.length/8
 if(count<16384*3)return null
 const boxes=cache.get(a)||clusters(a)
 const center=bounds.center.map(Math.fround),norm=Math.fround(bounds.norm)
 const factor=Math.fround(p.shape)*Math.fround(p.load)
 const [sx,sy,tx,ty]=frame.map(Math.fround)
 const c=[],r=[],runs=[]
 let saved=0
 for(let i=0,j=0;i<count;i+=block,j+=12){
  // Independent position and displacement intervals enclose the
  // deformed box even with reversed or amplified loads.
  for(let k=0;k<3;k++){
   const lo=(boxes[j+k]-center[k])*norm,hi=(boxes[j+6+k]-center[k])*norm
   const u=boxes[j+3+k]*norm*factor,v=boxes[j+9+k]*norm*factor
   c[k]=(lo+hi+u+v)*.5
   r[k]=(hi-lo+Math.abs(v-u))*.5+1e-5*(1+Math.abs(lo)+Math.abs(hi)+Math.abs(u)+Math.abs(v))
  }
  const n=Math.min(block,count-i)
  if(outside(cam[0],c,r,sx,tx,1)||outside(cam[1],c,r,sy,ty,1)||outside(cam[2],c,r,1,0,6)){
   saved+=n
   continue
  }
  if(p.cutting){
   let min=0
   for(let k=0;k<3;k++)min+=normal[k]*c[k]-Math.abs(normal[k])*r[k]
   if(min>offset+1e-5*(1+Math.abs(offset))){saved+=n;continue}
  }
  const last=runs[runs.length-1]
  if(last&&last[0]+last[1]===i)last[1]+=n
  else if(runs.length===64)return null
  else runs.push([i,n])
 }
 // Keep one draw when visibility is scattered or little work is saved.
 return saved>=Math.max(count*.1,(runs.length-1)*block)?runs:null
}
globalThis.GFEMVisibility={ranges}
})()
