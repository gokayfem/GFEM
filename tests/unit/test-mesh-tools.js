'use strict'
const assert=require('node:assert/strict')
const f=require('../../src/mesh/mesh-tools'),lib=require('../../src/mechanics/elements')
const seed=f.example(),snapshot=structuredClone(seed),m=f.create(seed)
assert.deepEqual(seed,snapshot)
assert.deepEqual(f.create(seed),m)
const top=lib.topology(m)
assert.equal(top.bounds.size,Object.values(m.groups).flat().length)
assert.equal(new Set(m.nodes.map(p=>p.join())).size,m.nodes.length)
for(const q of Object.values(m.groups).flat()){
 const key=q.slice().sort((a,b)=>a-b).join(',')
 assert.deepEqual(q,top.bounds.get(key).inds)
}
assert.equal(lib.preview(m).n,m.nodes.length*3)
let volume=0
for(const e of m.elements){
 const [x,y,z]=m.nodes[e.nodes[0]], [u,v,w]=m.nodes[e.nodes[6]]
 volume+=(u-x)*(v-y)*(w-z)
 if(x>=30&&u<=50)assert(u-x<=2.5)
}
assert.equal(volume,60*30*10+10*30*30-10*10*10)
const cube=(id,x,y=0,z=0)=>({id,min:[x,y,z],max:[x+1,y+1,z+1]})
// Every nonempty occupancy around a grid vertex. A checkerboard on any
// slice meets along an edge. Opposite occupied (or void) octants alone
// produce two separate surface fans at the shared point.
for(let mask=1;mask<256;mask++){
 const boxes=[]
 for(let i=0;i<8;i++)if(mask&(1<<i))boxes.push(cube('B'+i,i&1,(i>>1)&1,i>>2))
 const make=()=>f.create({size:1,boxes})
 const edge=[0x0f,0xf0,0x33,0xcc,0x55,0xaa].some(slice=>{
  const occupied=mask&slice
  // 0x69 selects the four octants whose coordinate sum is even.
  return occupied===(slice&0x69)||occupied===(slice&0x96)
 })
 if(edge)assert.throws(make,/Non-manifold edge/)
 else if([0x81,0x42,0x24,0x18].includes(boxes.length===6?255-mask:mask))
  assert.throws(make,/Non-manifold point/)
 else assert.equal(make().elements.length,boxes.length)
}
const config={boxes:[cube('A',0),cube('B',1)],size:1}
const pair=f.create(config)
assert.equal(pair.nodes.length,12)
assert.equal(pair.groups.A_Xmax,undefined)
assert.equal(pair.groups.B_Xmin,undefined)
assert.equal(Object.keys(pair.groups).length,10)
assert.equal(f.create({...config,planes:[[.25],[],[]]}).elements.length,3)
const gap=f.create({boxes:[cube('A',0),cube('B',100000)],size:1})
assert.equal(gap.nodes.length,16)
const orphan=structuredClone(pair)
orphan.nodes.unshift([0,0,0])
for(const q of [...orphan.elements.map(e=>e.nodes),...Object.values(orphan.groups).flat()])q.forEach((n,i)=>q[i]++)
const repair=f.repair(orphan)
assert.equal(repair.removed,1)
assert.deepEqual(repair.model,pair)
assert.equal(orphan.nodes.length,13)
orphan.groups.A_Xmin[0][0]=0
assert.throws(()=>f.repair(orphan),/unused/)
pair.supports.push({group:'A_Xmin',values:[0,0,0]})
pair.loads.push({group:'B_Xmax',kind:'pressure',value:2})
assert.throws(()=>f.repair(pair),/supports/)
const solve=lib.solve(pair)
assert(Math.abs(solve.R.reduce((s,p)=>s+p[0],0)-2)<1e-9)
assert(solve.U.some(u=>u[0]<0))
for(const patch of [
 {boxes:[]},{boxes:[cube('constructor',0)]},{boxes:[cube('A',0),cube('A',1)]},
 {boxes:[cube('A',0),cube('B',.5)]},{boxes:[cube('A',0),cube('B',1,1)]},
 {boxes:[cube('A',0),cube('B',1,1,1)]},{size:0},{size:NaN},{size:1e-100},
 {size:.01},{size:1/20},{size:1/18},{planes:[[1e-14],[],[]]},{planes:null},
 {cuts:[{min:[0,0,0],max:[1,1,1]}]},{cuts:[{min:[4,0,0],max:[5,1,1]}]},
 {refinements:[{min:[0,0,0],max:[1,1,1],size:5}]},{foo:true}
])assert.throws(()=>f.create({...config,...patch}),/Mesh:/)
console.log('Mesh tools checks passed')


// Swept pipe. Use oriented boundary integration for volume, independent
// of the radial-sector Jacobian formula used in generation.
{
 const P=require('../../src/project/project'),R=require('../../src/project/project-remesh')
 const sub=(x,y)=>x.map((v,j)=>v-y[j])
 const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
 const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0)
 const near=(x,y)=>assert(Math.abs(x-y)<=1e-9*Math.max(1,Math.abs(y)),x+' vs '+y)
 for(const c of [f.pipeExample(),{...f.pipeExample(),hoop:9,radial:1,axial:1}]){
  const m=f.create(c),top=lib.topology(m)
  const {hoop:h,radial:r,axial:z,innerRadius:a,outerRadius:b,length:L}=c
  assert.deepEqual(m,f.create(c))
  assert.equal(m.nodes.length,h*(r+1)*(z+1))
  assert.equal(new Set(m.nodes.map(x=>x.join(','))).size,m.nodes.length)
  assert.equal(m.elements.length,h*r*z)
  assert.equal(top.bounds.size,2*h*(r+z))
  const seen=new Set()
  let volume=0
  for(const [name,list] of Object.entries(m.groups)){
   const end=name==='Start'||name==='End'
   assert.equal(list.length,h*(end?r:z))
   for(const q of list){
    const id=q.slice().sort((x,y)=>x-y).join(',')
    assert(!seen.has(id));seen.add(id)
    assert.deepEqual(q,top.bounds.get(id).inds)
    const [x,y,u,v]=q.map(i=>m.nodes[i])
    for(const [p,t] of [[y,u],[u,v]]){
     const normal=cross(sub(p,x),sub(t,x))
     if(end)assert((name==='Start'?-1:1)*normal[2]>0)
     else assert((name==='Bore'?-1:1)*(normal[0]*x[0]+normal[1]*x[1])>0)
     volume+=dot(x,normal)/6
    }
   }
  }
  assert.equal(seen.size,top.bounds.size)
  const area=.5*h*(b*b-a*a)*Math.sin(2*Math.PI/h)
  near(volume,area*L)
  // End pressure and the three-dimensional element kernels test orientation.
  m.loads=[{group:'End',kind:'pressure',value:1}]
  m.supports=[{group:'Start',values:[0,0,0]}]
  m.materials.Pipe.nu=0
  const prep=lib.prepare(m)
  near(prep.patches[0].area,area)
  if(h===9){
   const result=lib.solve(m)
   near(result.R.reduce((s,v)=>s+v[2],0),area)
   for(const i of m.groups.End.flat())near(result.U[i][2],-L/m.materials.Pipe.E)
   m.loads=[{group:'Bore',kind:'pressure',value:1}]
   const pressure=lib.preview(m)
   for(const i of m.groups.Bore.flat())assert(dot(m.nodes[i],pressure.f[i])>0)
  }
 }
 const c=f.pipeExample(),m=f.create(c)
 for(const patch of [{hoop:7},{hoop:8.2},{hoop:1e6},{axial:0},{radial:1.2},{length:-1},{length:NaN},
  {innerRadius:0},{outerRadius:c.innerRadius},{outerRadius:c.innerRadius+1e-14},
  {hoop:3001,axial:1,radial:1},{size:1},{boxes:[]}])
  assert.throws(()=>f.create({...c,...patch}),/Mesh:/)
 const doc=P.empty(),id=P.addModel(doc,m,'structural',{},c)
 const d={...c,radial:3,axial:12}
 const next=R.plan(doc,id,f.create(d),d).project
 assert.deepEqual(next.parts[0].geometry,d)
 assert.equal(next.parts[0].model.elements.length,1152)
 for(const patch of [{length:c.length+.001},{outerRadius:c.outerRadius+.0001},{innerRadius:c.innerRadius-.001},{hoop:c.hoop*2}]){
  const changed={...c,...patch}
  assert.throws(()=>R.plan(doc,id,f.create(changed),changed),/dimensions|hoop/)
 }
 console.log('Swept pipe seam, positive volume, four oriented groups, pressure and remesh checks passed')
}
