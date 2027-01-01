// Unit-thickness plane stress. The thicker extruded surface is for display only.
;(function topologyModule(inWorker) {
 'use strict'
 const nx = 80, ny = 32, count = nx*ny, steps = 48
 const zeros = n => new Float64Array(n)
 const cell = (x,y) => x*ny+y

 function cantilever([fx,fy]) {
  const rt = getGFEM()
  const {k} = ElementLibrary.prepare({
   nodes:[[0,0,0],[1,0,0],[1,1,0],[0,1,0]], elements:[{type:'Quad4',nodes:[0,1,2,3]}],
   props:{E:1,nu:.3}, mode:'stress', supports:[], loads:[]
  },rt).cells[0].local
  // Negative indices eliminate the entire fixed left edge.
  const nd = 2*nx*(ny+1), load = nd-ny-1
  const blocks = Array.from({length:count},(_,i) => {
   const a = 2*(i+Math.floor(i/ny)-ny-1), b = a+2*(ny+1)
   return [a,a+1,b,b+1,b+2,b+3,a+2,a+3]
  })
  const {ptr,col,perm,L,add} = makeSparse(nd,blocks.map(b=>b.filter(i=>i>=0)))
  const rhs = zeros(nd), work = zeros(nd), u = zeros(8)
  return (density,benefit) => {
   L.fill(0)
   blocks.forEach((ids,e) => {
    const stiffness = 1e-6 + (1-1e-6)*density[e]**3
    for(let i=0;i<8;i++) if(ids[i]>=0)
     for(let j=0;j<=i;j++) if(ids[j]>=0) add(ids[i],ids[j],stiffness*k[8*i+j])
   })
   rhs.fill(0)
   rhs[perm[load-1]] = fx
   rhs[perm[load]] = fy
   rt.call('gfem_sparse_factor',ptr,col,L,work)
   rt.call('gfem_sparse_solve',ptr,col,L,rhs)
   blocks.forEach((ids,e) => {
    for(let i=0;i<8;i++) u[i] = ids[i]<0 ? 0 : rhs[perm[ids[i]]]
    let energy = 0
    for(let i=0;i<8;i++) for(let j=0;j<8;j++) energy += u[i]*k[8*i+j]*u[j]
    benefit[e] = 3*(1-1e-6)*density[e]**2*Math.max(0,energy)
   })
   return fx*rhs[perm[load-1]] + fy*rhs[perm[load]]
  }
 }

 // Row-normalized cone filter H. Both OC gradients require its transpose,
 // including the nonuniform volume derivative at free boundaries.
 function filterRows() {
  return Array.from({length:count},(_,i) => {
   const x = Math.floor(i/ny), y = i%ny, row = []
   let sum = 0
   for(let a=Math.max(0,x-2);a<=Math.min(nx-1,x+2);a++)
    for(let b=Math.max(0,y-2);b<=Math.min(ny-1,y+2);b++) {
     const w = 2.1-Math.hypot(a-x,b-y)
     if(w>0) { row.push([cell(a,b),w]); sum+=w }
    }
   for(const item of row) item[1] /= sum
   return row
  })
 }
 function update(design,rows,benefit,volumeGradient,fraction) {
  const gain = zeros(count)
  rows.forEach((row,i) => {
   for(const [j,w] of row) gain[j] += w*benefit[i]
  })
  let lo=0, hi=0
  for(let i=0;i<count;i++) {
   gain[i] = design[i]*Math.sqrt(gain[i]/volumeGradient[i])
   hi = Math.max(hi,gain[i]/.001)
  }
  const next = zeros(count)
  // Bisect on the square root of the Lagrange multiplier with a 0.2 move limit.
  for(let iter=0;iter<50;iter++) {
   const mid = (lo+hi)/2
   let sum = 0
   for(let i=0;i<count;i++) {
    next[i] = Math.max(.001,design[i]-.2,Math.min(1,design[i]+.2,gain[i]/mid))
    sum += next[i]*volumeGradient[i]
   }
   if(sum>count*fraction) lo=mid
   else hi=mid
  }
  return next
 }

 // Interpolate cell centers to corners, clip CCW triangles, extrude only
 // contour and outer boundary edges. Shared cuts use a canonical endpoint.
 function surface(density,threshold) {
  const node = (x,y) => x*(ny+1)+y
  function point(x,y,d) {
   const delta = d-threshold
   return [x,y,Math.abs(delta)<.0002 ? threshold+(delta<0?-.0002:.0002) : d]
  }
  const vertices = Array.from({length:(nx+1)*(ny+1)},(_,i) => {
   const x=Math.floor(i/(ny+1)), y=i%(ny+1)
   let sum=0,n=0
   for(let a=Math.max(0,x-1);a<=Math.min(nx-1,x);a++)
    for(let b=Math.max(0,y-1);b<=Math.min(ny-1,y);b++) { sum+=density[cell(a,b)]; n++ }
   return point(x,y,sum/n)
  })
  const out = []
  function put(p,z) { out.push(p[0],p[1],z,0,0,0,p[2],0) }
  function clip(input) {
   const polygon = []
   let prev = input[2]
   for(const p of input) {
    if((prev[2]>threshold)!==(p[2]>threshold)) {
     const [a,b] = p[2]<threshold ? [p,prev] : [prev,p]
     const t = (threshold-a[2])/(b[2]-a[2])
     polygon.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),threshold])
    }
    if(p[2]>threshold) polygon.push(p)
    prev = p
   }
   for(let i=2;i<polygon.length;i++) {
    put(polygon[0],3); put(polygon[i-1],3); put(polygon[i],3)
    put(polygon[0],-3); put(polygon[i],-3); put(polygon[i-1],-3)
   }
   for(let i=0;i<polygon.length;i++) {
    const a=polygon[i], b=polygon[(i+1)%polygon.length]
    if((a[2]===threshold && b[2]===threshold) ||
       (a[0]===b[0] && (a[0]===0 || a[0]===nx)) ||
       (a[1]===b[1] && (a[1]===0 || a[1]===ny))) {
     put(a,-3); put(b,-3); put(b,3)
     put(a,-3); put(b,3); put(a,3)
    }
   }
  }
  for(let x=0;x<nx;x++) for(let y=0;y<ny;y++) {
   const a=vertices[node(x,y)], b=vertices[node(x+1,y)], c=vertices[node(x+1,y+1)], d=vertices[node(x,y+1)]
   if(Math.max(a[2],b[2],c[2],d[2])<threshold) continue
   if(Math.min(a[2],b[2],c[2],d[2])>threshold) {
    clip([a,b,c]); clip([a,c,d])
   } else {
    const m=point(x+.5,y+.5,(a[2]+b[2]+c[2]+d[2])/4)
    clip([a,b,m]); clip([b,c,m]); clip([c,d,m]); clip([d,a,m])
   }
  }
  return new Float32Array(out)
 }

 // Let the browser paint the preview before the next solve. The timeout
 // also lets cancellation proceed when animation frames are suspended.
 function yieldPreview(resolve) {
  if(!globalThis.requestAnimationFrame || globalThis.document?.hidden) return setTimeout(resolve,0)
  const id = requestAnimationFrame(()=>{
   clearTimeout(timer)
   setTimeout(resolve,0)
  })
  const timer = setTimeout(()=>{
   cancelAnimationFrame(id)
   resolve()
  },150)
 }

 function tipForce(fraction,angle) {
  if(!Number.isFinite(fraction) || fraction<.25 || fraction>.70) throw RangeError('Choose 25–70% material.')
  if(!Number.isFinite(angle) || Math.abs(angle)>60) throw RangeError('Choose an angle from −60° to 60°.')
  const radians = angle*Math.PI/180
  return [Math.sin(radians),-Math.cos(radians),0]
 }
 function* iterations(fraction,force) {
  const solve = cantilever(force), rows = filterRows()
  const volumeGradient = zeros(count), benefit = zeros(count)
  for(const row of rows) for(const [j,w] of row) volumeGradient[j]+=w
  let design = zeros(count).fill(fraction)
  for(let i=0;i<=steps;i++) {
   const density = zeros(count)
   rows.forEach((row,e) => {
    for(const [j,w] of row) density[e] += w*design[j]
   })
   const compliance = solve(density,benefit)
   const volume = density.reduce((a,b)=>a+b,0)/count
   if(!(compliance>0 && Number.isFinite(compliance)) || Math.abs(volume-fraction)>1e-6)
    throw Error('Topology solve failed compliance or volume checks.')
   // The next update uses only design and benefit. The worker can transfer
   // this entire density buffer immediately without retaining a second copy.
   yield {density,compliance,volume}
   if(i<steps) design = update(design,rows,benefit,volumeGradient,fraction)
  }
 }
 if(inWorker) {
  self.onmessage=({data:{fraction,force}})=>{
   try {
    let index=0
    for(const frame of iterations(fraction,force))
     self.postMessage({index:index++,frame},[frame.density.buffer])
   } catch(error) { self.postMessage({error:error.message}) }
  }
  return
 }

 const message=i=>'Optimizing cantilever · '+i+' / '+steps
 globalThis.makeGFEMTopology = async (fraction,progress,signal,live,angle=0) => {
  const force=tipForce(fraction,angle), history=[], solver=iterations(fraction,force)
  signal?.throwIfAborted()
  for(let i=0;i<=steps;i++){
   progress?.(message(i))
   await new Promise(live ? yieldPreview : resolve=>setTimeout(resolve,0))
   signal?.throwIfAborted()
   history.push(solver.next().value)
   if(live || i===steps) {
    const source = snapshot(history.slice(),fraction,angle,force)
    if(live) await live(source)
    signal?.throwIfAborted()
    if(i===steps) return source
   }
  }
 }

 // One dedicated Blood instance per run. Worker messages contain only the
 // new iteration. Progress and retention never wait for a preview callback.
 globalThis.runMediaTopology = async (fraction,progress,signal,live,angle=0) => {
  const force=tipForce(fraction,angle), history=[]
  signal?.throwIfAborted()
  const engine=document.getElementById('elengine').textContent
  const script=new Blob([engine,'\n;(',topologyModule.toString(),')(true)'],{type:'text/javascript'})
  const url=URL.createObjectURL(script)
  let worker
  try { worker=new Worker(url) } finally { URL.revokeObjectURL(url) }
  return new Promise((resolve,reject)=>{
   let finished=false,painting=false,presented=-1,raf,timer
   function close(){
    finished=true
    worker.terminate()
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    signal?.removeEventListener('abort',abort)
   }
   function fail(error){close();reject(error)}
   function abort(){fail(signal.reason)}
   function complete(source){close();resolve(source)}
   function schedule(){
    if(finished||painting||presented===history.length-1||raf!=null)return
    // A hidden tab may suspend animation frames even after scheduling.
    raf=requestAnimationFrame(present)
    timer=setTimeout(present,150)
   }
   async function present(){
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    raf=null
    if(finished||painting)return
    painting=true
    try {
     const source=snapshot(history.slice(),fraction,angle,force)
     presented=source.frame
     await live(source)
     if(finished)return
     painting=false
     if(presented===steps)complete(source)
     else schedule()
    } catch(error){fail(error)}
   }
   signal?.addEventListener('abort',abort,{once:true})
   worker.onerror=event=>{event.preventDefault();fail(Error(event.message||'Topology worker failed.'))}
   worker.onmessageerror=()=>fail(Error('Could not read topology iteration.'))
   worker.onmessage=({data})=>{
    if(finished)return
    try {
     if(data.error)throw Error(data.error)
     if(data.index!==history.length)throw Error('Unexpected topology iteration order.')
     history.push(data.frame)
     progress?.(message(data.index))
     if(!live){
      if(data.index===steps)complete(snapshot(history,fraction,angle,force))
     }else if(data.index===0)present()
     else schedule()
    }catch(error){fail(error)}
   }
   try {worker.postMessage({fraction,force})}catch(error){fail(error)}
  })
 }
 function snapshot(history,fraction,angle,force) {
  const frame = history.length-1
  const direction = angle ? Math.abs(angle)+'° from −Y toward '+(angle>0?'+X':'−X') : 'downward'
  return {
   title:'Cantilever · '+Number((fraction*100).toFixed(2))+'% material'+(angle?' · '+angle+'°':''),field:'Relative density',unit:'',
   lo:0,hi:1,factor:0,frames:history.length,frame,closed:true,bounds:[[0,0,-3],[nx,ny,3]],history,angle,force,
   note:'SIMP · 80 × 32 plane stress · left clamp, tip load '+direction+' · display extrusion only, threshold ramps to 0.5',
   get(index=frame) {
    if(!history[index]) throw RangeError('Missing topology iteration.')
    const {density,compliance} = history[index]
    const threshold = .5-(.5-Math.min(.45,.8*fraction))*Math.max(0,1-index/12)
    return {triangles:surface(density,threshold),time:'Iteration '+index+' · compliance '+compliance.toFixed(2)}
   }
  }
 }
})()
