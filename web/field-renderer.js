// Bit k corresponds to the edge between corners k and (k+1) mod nc.
// Compare undeformed tangents at shared edge midpoints. Do not split
// a smooth quadratic face merely because adjacent chords diverge.
function featureEdges(X,skins,lib){
 const edges=new Map(),masks=new Map(),basis=new Map()
 function normal(p,k){
  const ids=p.inds,n=ids.length,key=n*4+k
  let w=basis.get(key)
  if(!w){
   const f=lib.quadFace(p.nc,n),a=f.nodes[k],b=f.nodes[(k+1)%p.nc]
   w=f.eval((a[0]+b[0])/2,(a[1]+b[1])/2,0)
   basis.set(key,w)
  }
  const r=[0,0,0],s=[0,0,0]
  for(let j=1;j<n;j++)for(let d=0;d<3;d++){
   const v=X[ids[j]][d]-X[ids[0]][d]
   r[d]+=w[j][1]*v;s[d]+=w[j][2]*v
  }
  const a=[r[1]*s[2]-r[2]*s[1],r[2]*s[0]-r[0]*s[2],r[0]*s[1]-r[1]*s[0]]
  const len=Math.hypot(...a)||1
  return a.map(x=>x/len)
 }
 for(const p of skins){
  masks.set(p,(1<<p.nc)-1)
  for(let k=0;k<p.nc;k++){
   const a=p.inds[k],b=p.inds[(k+1)%p.nc],key=Math.min(a,b)*X.length+Math.max(a,b)
   if(!edges.has(key))edges.set(key,[])
   edges.get(key).push([p,k])
  }
 }
 const limit=Math.cos(32*Math.PI/180)
 for(const sides of edges.values()){
  if(sides.length!==2)continue
  const [[p,i],[q,j]]=sides
  if(p.inds[p.nc+i]!==q.inds[q.nc+j])continue
  const a=normal(p,i),b=normal(q,j)
  if(Math.abs(a[0]*b[0]+a[1]*b[1]+a[2]*b[2])<limit)continue
  masks.set(p,masks.get(p)&~(1<<i));masks.set(q,masks.get(q)&~(1<<j))
 }
 return masks
}
if(typeof module!=='undefined')module.exports={featureEdges}

// One tessellation per reference face type, instanced over the active skin.
// Only node data and changed face values cross the CPU/GPU boundary per frame.
function fieldRenderer(gl,sources){
 const prog=gl.createProgram()
 for(const [i,src] of sources.entries()){
  const shader=gl.createShader(i?gl.FRAGMENT_SHADER:gl.VERTEX_SHADER)
  gl.shaderSource(shader,src);gl.compileShader(shader)
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
  gl.attachShader(prog,shader);gl.deleteShader(shader)
 }
 gl.linkProgram(prog)
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog)
 const loc=Object.fromEntries('a b c scale offset nodes count pixelRatio lit wire feature isolines colors'.split(' ').map(k=>[k,gl.getUniformLocation(prog,k)]))
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL)
 const tex=gl.createTexture()
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex)
 for(const filter of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,filter,gl.NEAREST)
 gl.uniform1i(loc.nodes,0)
 let batches=[],previous,size=0,level,original,masked,pixels,width,height,lastPalette
 function geometry(skins,fine,grid){
  if(previous===skins&&level===fine)return
  for(const b of batches){
   gl.deleteVertexArray(b.vao)
   b.buffers.forEach(x=>gl.deleteBuffer(x))
  }
  batches=[]
  const types=new Map()
  for(const patch of skins){
   const n=patch.inds.length
   if(!types.has(n))types.set(n,[])
   types.get(n).push(patch)
  }
  for(const [n,patches] of types){
   const nc=patches[0].nc,layout=grid(nc,n,n>nc?fine:1)
   const vao=gl.createVertexArray(),buffers=[]
   gl.bindVertexArray(vao)
   function buffer(data,type=gl.ARRAY_BUFFER,usage=gl.STATIC_DRAW){
    const x=gl.createBuffer();buffers.push(x)
    gl.bindBuffer(type,x);gl.bufferData(type,data,usage)
    return x
   }
   const basis=new Float32Array(layout.q.length*29)
   layout.uv.forEach(([r,s],j)=>{
    const i=j*29
    basis[i]=r;basis[i+1]=s
    for(let k=0;k<n;k++)for(let d=0;d<3;d++)basis[i+2+9*d+k]=layout.shape[j][k][d]
   })
   buffer(basis)
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,116,0)
   for(let i=0;i<9;i++){
    gl.enableVertexAttribArray(1+i)
    gl.vertexAttribPointer(1+i,3,gl.FLOAT,false,116,8+i*12)
   }
   const ids=new Uint16Array(patches.length*9)
   patches.forEach((p,i)=>ids.set(p.inds,i*9))
   buffer(ids)
   for(let j=0;j<3;j++){
    gl.enableVertexAttribArray(10+j)
    gl.vertexAttribIPointer(10+j,3,gl.UNSIGNED_SHORT,18,6*j)
    gl.vertexAttribDivisor(10+j,1)
   }
   const shades=new Float32Array(patches.length).fill(NaN)
   const field=buffer(shades.byteLength,gl.ARRAY_BUFFER,gl.DYNAMIC_DRAW)
   gl.enableVertexAttribArray(13);gl.vertexAttribPointer(13,1,gl.FLOAT,false,4,0);gl.vertexAttribDivisor(13,1)
   buffer(new Uint16Array(layout.tri.flat()),gl.ELEMENT_ARRAY_BUFFER)
   batches.push({n,patches,vao,buffers,field,shades,tri:layout.tri.length})
  }
  previous=skins;level=fine;masked=false
 }
 function update(X,points,center,scalar,range,shade){
  original=X
  if(size!==X.length){
   size=X.length;width=Math.min(256,size);height=Math.ceil(size/256)
   pixels=new Float32Array(width*height*4)
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,width,height,0,gl.RGBA,gl.FLOAT,null)
  }
  const k=range&&range[1]>range[0]?8/(range[1]-range[0]):0
  for(let i=0;i<size;i++){
   const j=4*i,p=points[i]
   pixels[j]=p[0]-center[0];pixels[j+1]=p[1]-center[1];pixels[j+2]=p[2]-center[2]
   pixels[j+3]=scalar&&k?(scalar[i]-range[0])*k:0
  }
  gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,width,height,gl.RGBA,gl.FLOAT,pixels)
  for(const b of batches){
   if(!shade&&b.allNodal)continue
   b.allNodal=!shade
   let dirty=false
   for(let i=0;i<b.patches.length;i++){
    const v=shade?Math.fround(shade(b.patches[i])):-1
    if(v!==b.shades[i]){dirty=true;b.shades[i]=v}
   }
   if(dirty){
    gl.bindBuffer(gl.ARRAY_BUFFER,b.field)
    gl.bufferSubData(gl.ARRAY_BUFFER,0,b.shades)
   }
  }
 }
 function draw({a,b,c,s,span,ox,oy,w,h},style,palette,wire){
  gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.uniform3fv(loc.a,a);gl.uniform3fv(loc.b,b);gl.uniform3fv(loc.c,c)
  gl.uniform3f(loc.scale,2*s/w,2*s/h,-1/(2*span))
  gl.uniform2f(loc.offset,2*ox/w-1,1-2*oy/h)
  gl.uniform1f(loc.pixelRatio,gl.drawingBufferWidth/w)
  const features=!wire&&!!style.features?.checked
  if(features&&!masked){
   const masks=featureEdges(original,previous,ElementLibrary)
   for(const b of batches){
    gl.bindVertexArray(b.vao)
    const buf=gl.createBuffer()
    b.buffers.push(buf);gl.bindBuffer(gl.ARRAY_BUFFER,buf)
    gl.bufferData(gl.ARRAY_BUFFER,Uint8Array.from(b.patches,p=>masks.get(p)),gl.STATIC_DRAW)
    gl.enableVertexAttribArray(14)
    gl.vertexAttribPointer(14,1,gl.UNSIGNED_BYTE,false,1,0);gl.vertexAttribDivisor(14,1)
   }
   masked=true
  }
  gl.uniform1i(loc.feature,features)
  gl.uniform1i(loc.wire,wire)
  gl.uniform1i(loc.lit,style.light.checked)
  gl.uniform1i(loc.isolines,style.contours.checked)
  if(lastPalette!==palette){
   gl.uniform3fv(loc.colors,palette.flat())
   lastPalette=palette
  }
  for(const {n,patches,vao,tri} of batches){
   gl.bindVertexArray(vao)
   gl.uniform1i(loc.count,n)
   gl.drawElementsInstanced(gl.TRIANGLES,tri*3,gl.UNSIGNED_SHORT,0,patches.length)
  }
 }
 return {geometry,update,draw}
}
