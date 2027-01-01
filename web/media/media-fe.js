// In this subset K is fixed, prescribed displacements vanish and all external
// forces scale together. Thus the stored solution is the unit response.
function gfemCanScaleLoad({study,model:m},r) {
 if(study.kind!=='structural'||study.temperature!=null||study.material!=null||study.options.pressureMaps!=null)return false
 if(!r?.U||!r.applied||!r.results||r.timeline||r.modal||!['band','sparse','pcg'].includes(r.summary?.Solver))return false
 if(m.steps||m.transient||m.modal||m.gravity||m.inertia||m.contact||m.obstacles||m.equations)return false
 if(!m.supports?.length||!m.supports.every(s=>!s.basis&&s.values.every(v=>v===0||v===null)))return false
 if(!m.loads?.length||!m.loads.every(q=>['force','nodal','traction'].includes(q.kind)&&q.vector&&!q.linear&&!q.moment))return false
 const elastic=p=>!p||Object.keys(p).every(k=>['E','nu','rho','catalog','bbar','thickness'].includes(k)||k==='eigen'&&p[k]===0)
 return elastic(m.props)&&Object.values(m.materials||{}).every(elastic)&&
  m.elements.every(e=>['Tet4','Tet10','Hex8','Hex20','Hex27'].includes(e.type)&&elastic(e.props))
}

// Freeze the displayed choices at capture time. Sample saved results directly
// so seeking in Media never dispatches a UI event or mutates a solver frame.
function gfemFiniteElementSource({title,field,unit,limits,X,skins,rodcells,cut,grid,fine,extent,
 qty,res,range,faceValues,closed,factor,U,scalar,noStream=false}){
 const history=res?.mediaHistory
 const saved=history?.frames??res?.steps?.frames??res?.transient?.frames
 const frames=['u','fluidP','meanP'].includes(qty)&&saved?.length?saved:null
 // The final solve may contain a copy of the final frame's displacements.
 const selected=frames?.findIndex(f=>f.U===U)
 const frame=history?.index??(frames?(selected<0?frames.length-1:selected):0)
 const note=[]
 if(cut)note.push('Peeled solid · full mesh color range')
 if(saved&&!frames&&qty!=='bc')note.push('Final result only')
 if(!range&&qty!=='bc')note.push('No scalar values for this field')
 if(res?.modal)note.push('Relative mode shape')
 const normalized=v=>!range||!Number.isFinite(v)?-1:Math.max(0,Math.min(1,(v-range[0])/(range[1]-range[0]||1)))
 const length=Math.max(...extent.map(([a,b])=>b-a))||1
 let lines=0,points=0
 for(const e of rodcells){
  if(e.ns.length===1)points++
  else lines+=e.ns.length===3?24:2
 }
 // Limit expanded data to 48 MB per sample. Lower the order of the
 // tessellation uniformly so adjacent quadratic patches still meet.
 let steps=fine,vertices
 for(;;){
  vertices=0
  for(const {inds,nc} of skins)vertices+=(nc===3?3:6)*(inds.length>nc?steps*steps:1)
  if(vertices+lines+points<=1500000)break
  if(steps<=2)throw Error('Mesh exceeds the media vertex limit. Peel the solid or choose a smaller mesh.')
  steps/=2
 }
 if(steps<fine)note.push('Curved face subdivision reduced to '+steps)
 let bounds
 if(frames){
  const low=[Infinity,Infinity,Infinity],high=low.map(()=>-Infinity)
  function include(u){
   for(let n=0;n<X.length;n++){
    if(cut&&!cut.nodes.has(n))continue
    for(let d=0;d<3;d++){
     const p=X[n][d]+(u?factor*u[n][d]:0)
     low[d]=Math.min(low[d],p);high[d]=Math.max(high[d],p)
    }
   }
  }
  include()
  if(factor)for(const f of frames)include(f.U)
  bounds=[low,high]
 }
 // For fixed linear thermal skins every displayed vertex is a single node.
 // Record its ID once. Keep the existing expansion for curved patches,
 // members and large skins (the additional persistent storage is <=10.8 MB).
 function thermalSkin(){
  if(!history||!frames||frames.length<2||qty!=='u'||!res.field||factor!==0||!vertices||
     vertices>300000||lines||points||!frames.every(f=>f.temperature?.length===X.length)||
     !skins.every(({inds,nc})=>inds.length===nc&&(nc===3||nc===4)))return null
  const geometry=new Float32Array(vertices*8),nodes=new Uint32Array(vertices)
  const order=new Map()
  let offset=0
  for(const {inds,nc} of skins){
   if(!order.has(nc)){
    const {tri,q}=grid(nc,nc,1)
    const local=[]
    for(const indices of tri)for(const i of indices){
     const j=q[i].indexOf(1)
     if(j<0||q[i].some((w,k)=>k!==j&&w!==0))return null
     local.push(j)
    }
    order.set(nc,local)
   }
   for(const j of order.get(nc)){
    const id=inds[j]
    nodes[offset]=id
    for(let d=0;d<3;d++)geometry[8*offset+d]=0+X[id][d]
    offset++
   }
  }
  return {geometry,nodes}
 }
 // One interpolation table per face type, shared by every face of that
 // type. Keep local order (including negative weights) and double precision
 // through each sum. Only the expanded GPU records round to float32.
 function movingSkin(){
  if(!frames||frames.length<2||res.field||!vertices||vertices>300000||lines||points||
     !frames.every(f=>f.U?.length===X.length))return null
  const tables=[],types=new Uint8Array(skins.length)
  let count=0
  for(let i=0;i<skins.length;i++){
   const {inds,nc}=skins[i],n=inds.length
   if(!(nc===3&&[3,6].includes(n)||nc===4&&[4,8,9].includes(n)))return null
   if(!tables[n]){
    const {q,tri}=grid(nc,n,n>nc?steps:1)
    if(q.length>81||tri.length!==(nc===3?1:2)*(n>nc?steps*steps:1))return null
    tables[n]={weights:Float64Array.from(q.flat()),order:Uint8Array.from(tri.flat())}
   }
   types[i]=n
   count+=n
  }
  // At most one node index per expanded vertex and one type per face.
  const nodes=new Uint32Array(count),geometry=new Float32Array(vertices*8)
  const xyz=new Float64Array(81*3)
  let base=0,out=0
  for(let i=0;i<skins.length;i++){
   const n=types[i],{weights,order}=tables[n]
   nodes.set(skins[i].inds,base)
   xyz.fill(0,0,3*weights.length/n)
   for(let j=0,p=0;j<weights.length;j+=n,p+=3)for(let k=0;k<n;k++){
    const a=weights[j+k]
    if(!a)continue
    const x=X[nodes[base+k]]
    for(let d=0;d<3;d++)xyz[p+d]+=a*x[d]
   }
   for(const id of order){
    for(let d=0;d<3;d++)geometry[out+d]=xyz[id*3+d]
    out+=8
   }
   base+=n
  }
  return function sampleMotion(u,values,faces){
   const motion=new Float32Array(vertices*(factor?4:1)),dv=new Float64Array(81*4)
   let base=0,out=0
   for(let i=0;i<skins.length;i++){
    const n=types[i],{weights,order}=tables[n]
    const cell=qty==='u'?0:normalized(faces?faces.get(skins[i].inds.join(',')):values[skins[i].e.id])
    for(let j=0,p=0;j<weights.length;j+=n,p+=4){
     let dx=0,dy=0,dz=0,value=0
     for(let k=0;k<n;k++){
      const a=weights[j+k]
      if(!a)continue
      const id=nodes[base+k]
      if(factor){
       const w=a*factor,v=u[id]
       dx+=w*v[0];dy+=w*v[1];dz+=w*v[2]
      }
      if(qty==='u')value+=a*values[id]
     }
     dv[p]=dx;dv[p+1]=dy;dv[p+2]=dz
     dv[p+3]=qty==='u'?normalized(value):cell
    }
    if(factor)for(const id of order)for(let d=0;d<4;d++)motion[out++]=dv[4*id+d]
    else for(const id of order)motion[out++]=dv[4*id+3]
    base+=n
   }
   return {geometry,motion}
  }
 }
 const fixed=!noStream&&thermalSkin(),moving=!noStream&&movingSkin()
 function get(index=frame){
  const f=frames?.[index],u=f?.U??U
  if(frames&&!f)throw RangeError('Missing saved frame')
  let values=qty==='fluidP'?f?.cellPressure??scalar:res?.field?f?.temperature??scalar:scalar
  if(f&&qty==='u'&&!res.field)values=Float64Array.from(u,q=>Math.hypot(q[0],q[1],q[2]))
  let faces=faceValues
  if(f&&qty==='meanP'){
   faces=new Map()
   for(const {face,value} of f.contact?.faceMean??[])if(value>0)faces.set(face.join(','),value)
  }
  const result={}
  if(f){
   const fmt=n=>Number(n.toPrecision(6))
   result.time=history?history.axis+' · '+fmt(f.at):f.time!=null?fmt(f.time)+' s':
    res.steps?.independent||f.factor==null?'Step '+(index+1):'Load × '+fmt(f.factor)
  }
  const sampleStream=moving&&moving(u,values,faces)
  if(sampleStream&&factor)return gfemMotionSample(result,sampleStream)
  if(fixed||sampleStream){
   const {geometry,nodes}=fixed||sampleStream
   const field=fixed?new Float32Array(vertices):sampleStream.motion
   if(fixed)for(let i=0;i<vertices;i++)field[i]=normalized(values[nodes[i]])
   // Only the rasterizer needs the split stream. Photo, GLB, capture and
   // callers copying the frame still get a private interleaved array.
   let expanded
   Object.defineProperties(result,{
    scalarSkin:{value:{geometry,field}},
    triangles:{enumerable:true,get(){
     if(!expanded){
      expanded=geometry.slice()
      for(let i=0;i<vertices;i++)expanded[i*8+6]=field[i]
     }
     return expanded
    }}
   })
   return result
  }
  // Evaluate X and U independently to preserve small displacements.
  const scratch=new Float64Array(8*81)
  function sample(offset,ns,w,v,r=0,truss=false){
   scratch.fill(0,offset,offset+8)
   let value=0
   for(let k=0;k<ns.length;k++){
    const a=w[k],n=ns[k]
    if(!a)continue
    for(let d=0;d<3;d++){
     scratch[offset+d]+=a*X[n][d]
     if(factor)scratch[offset+3+d]+=a*factor*u[n][d]
    }
    if(qty==='u')value+=a*values[n]
   }
   // Quadratic members show the magnitude of the interpolated vector.
   // Solid faces interpolate the nodal scalar, as in the field shader.
   if(truss&&qty==='u'){
    const component=d=>ns.reduce((s,n,i)=>s+w[i]*u[n][d],0)
    value=Math.hypot(component(0),component(1),component(2))
   }
   scratch[offset+6]=normalized(qty==='u'?value:v)
   scratch[offset+7]=r
  }
  function copy(target,offset,i){
   for(let d=0;d<8;d++)target[offset+d]=scratch[8*i+d]
   return offset+8
  }
  if(vertices){
   const data=result.triangles=new Float32Array(8*vertices)
   let offset=0
   for(const {inds,nc,e} of skins){
    const patch=grid(nc,inds.length,inds.length>nc?steps:1)
    const v=faces?faces.get(inds.join(',')):values[e.id]
    for(let i=0;i<patch.q.length;i++)sample(8*i,inds,patch.q[i],v)
    for(const tri of patch.tri)for(const i of tri)offset=copy(data,offset,i)
   }
  }
  if(lines)result.lines=new Float32Array(8*lines)
  if(points)result.points=new Float32Array(8*points)
  let l=0,p=0
  for(const {ns,id} of rodcells){
   if(ns.length===1){
    sample(0,ns,[1],values[id],length*.012)
    p=copy(result.points,p,0)
    continue
   }
   const count=ns.length===3?12:1
   const forces=qty==='axial'&&count>1?res.results[id].resultants:null
   for(let i=0;i<=count;i++){
    const t=i/count,w=count===1?[1-t,t]:[(1-t)*(1-2*t),t*(2*t-1),4*t*(1-t)]
    const v=forces?(1-t)*forces[0].force+t*forces[1].force:values[id]
    sample(0,ns,w,v,0,count>1)
    if(i)l=copy(result.lines,l,0)
    if(i<count)l=copy(result.lines,l,0)
   }
  }
  return result
 }
 const liveLoad=!!res?.liveLoad&&qty==='u'&&!frames&&!res.field&&limits[1]>0
 return {fixedSkin:factor===0,title,field,unit,lo:limits[0],hi:limits[1],factor,frames:frames?.length??1,frame,closed,bounds,liveLoad,note:note.join(' · '),get}
}

// Raster playback consumes a private frame stream and shared geometry.
// Exporters and CPU consumers can still request a writable full sample.
function gfemMotionSample(result,{geometry,motion}){
 let expanded
 return Object.defineProperties(result,{
  motionSkin:{value:{geometry,motion}},
  triangles:{enumerable:true,get(){
   if(!expanded){
    expanded=geometry.slice()
    for(let i=0;i<motion.length;i+=4)for(let d=0;d<4;d++)expanded[2*i+3+d]=motion[i+d]
   }
   return expanded
  }}
 })
}
