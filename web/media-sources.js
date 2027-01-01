// Convert an indexed surface into independent vertices for the media renderer.
// Cell-local values preserve discontinuities even where adjacent cells share nodes.
globalThis.GFEMSources??={}
globalThis.GFEMSkin=function(X,faces,value=()=>-1,U=null,factor=0){
 const count=faces.reduce((n,f)=>n+f.length-2,0)
 if(count>1000000)throw Error('Media supports up to one million surface triangles.')
 const out=new Float32Array(count*24)
 let offset=0
 faces.forEach((face,i)=>{
  function put(j){
   const id=face[j]
   out.set(X[id],offset)
   if(U&&factor)for(let k=0;k<3;k++)out[offset+3+k]=U[id][k]*factor
   const v=value(id,i,j)
   out[offset+6]=Number.isFinite(v)&&v>=0?Math.min(v,1):-1
   offset+=8
  }
  for(let j=2;j<face.length;j++){put(0);put(j-1);put(j)}
 })
 return out
}
