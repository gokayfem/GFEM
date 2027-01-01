// Editable examples for the static element library. Geometry in mm.
;(()=>{
'use strict'
const shapes=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const E=70000,L=120,kappa=2*.1/(L*L)
const nodal=(id,vector)=>({nodes:[id],kind:'nodal',vector})
const hold=(nodes,values)=>({nodes,values})
function continuum(type,s,mode){
 const volume=s.dim===3,axisym=!volume&&mode==='axisym'
 const nodes=[],elements=[],ids=new Map(),groups={Root:[],Tip:[]}
 // Coordinates are integers or exact dyadic fractions. New midside, face
 // and cell interior nodes reuse the same lookup as the vertices.
 function vertex(xyz){
  const key=xyz.join(',')
  if(!ids.has(key))ids.set(key,nodes.push(xyz)-1)
  return ids.get(key)
 }
 function center(indices){
  return vertex(list(3,d=>indices.reduce((a,i)=>a+nodes[i][d],0)/indices.length))
 }
 function cell(h){
  if(s.order===2){
   for(const [i,j,mid] of s.edges)h[mid]=center([h[i],h[j]])
   for(const face of s.faceNodes)if(face.length===9)
    h[face[8]]=center(face.slice(0,4).map(i=>h[i]))
   if(type==='Hex27')h[26]=center(h.slice(0,8))
  }
  elements.push({type,nodes:h})
  for(const g of volume?s.faceNodes:s.edges){
   const f=g.map(i=>h[i]),direction=axisym?1:0
   if(f.every(i=>nodes[i][direction]===0))groups.Root.push(f)
   if(f.every(i=>nodes[i][direction]===L))groups.Tip.push(f)
  }
 }
 for(let i=0;i<4;i++){
  const a=i*L/4,b=(i+1)*L/4
  const rectangle=axisym?[[12,a],[36,a],[36,b],[12,b]]:
   [[a,-1],[b,-1],[b,1],[a,1]].map(([x,y])=>[x,y*(volume?20:12)])
  const ring=z=>rectangle.map(([x,y])=>vertex([x,y,z]))
  if(!volume){
   const g=ring(0)
   if(type.startsWith('Tri')){
    cell([g[0],g[1],g[2]])
    cell([g[2],g[3],g[0]])
   }else cell(g)
   continue
  }
  const h=[...ring(-12),...ring(12)]
  if(type.startsWith('Tet')){
   const edge=[1,2,3,7,4,5]
   for(let t=0;t<6;t++)cell([h[0],h[edge[t]],h[edge[(t+1)%6]],h[6]])
  }else if(type.startsWith('Wedge')){
   for(const g of [[0,1,2,4,5,6],[2,3,0,6,7,4]])cell(g.map(i=>h[i]))
  }else if(type.startsWith('Pyramid')){
   const apex=center(h)
   for(const face of shapes.Hex8.faces)cell([...face.map(i=>h[i]).reverse(),apex])
  }else cell(h)
 }
 const support={group:'Root',values:volume?[0,0,0]:[0,0]}
 const load={kind:'traction',group:'Tip',vector:axisym?[0,E*.001,0]:[1,0,0]}
 if(!axisym)load.linear=volume?[0,0,0,-E*kappa]:[0,0,-E*kappa,0]
 const name=axisym?'Axial extension of a tube':'Pure bending'
 const notes=axisym?
  'X is radius, Y is axial. At the preset values the exact tip displacement is 0.12 mm along Y and axial stress is 70 MPa.':
  'Tip traction varies linearly through the depth. At the preset values the exact '+(volume?'Z':'Y')+
  ' tip displacement is 0.100 mm at every point on the end. Compare low-order and quadratic elements on this coarse mesh.'
 return {type,name,notes,nodes,elements,groups,props:volume||axisym?{E,nu:0}:{E,nu:0,thickness:40},
  mode:volume?'stress':mode,supports:[support],loads:[load]}
}
function elementExample(type,mode='stress'){
 const s=type==='Hex8I'?shapes.Hex8:shapes[type]
 if(s)return continuum(type,s,mode)
 if(/^Mem[34689]$/.test(type)){
  const name=(type==='Mem3'||type==='Mem6'?'Tri':'Quad')+type.slice(3)
  const m=continuum(name,shapes[name],'stress')
  m.type=type
  m.name='Membrane in tension'
  m.notes='All nodes lie in XZ with Y motion suppressed. A membrane has no bending or transverse stiffness. The preset tension gives 70 MPa axial stress and 0.12 mm tip extension.'
  m.props.thickness=2
  m.elements.forEach(e=>{e.type=type})
  m.nodes=m.nodes.map(([x,y])=>[x,0,y])
  m.supports=[{group:'Root',values:[0,0,0]},hold(m.nodes.map((_,i)=>i),[null,0])]
  m.loads=m.groups.Tip.flatMap(edge=>{
   const F=m.props.thickness*24*70
   const weights=edge.length===2?[.5,.5]:[1/6,1/6,2/3]
   return edge.map((id,i)=>nodal(id,[F*weights[i]]))
  })
  return m
 }
 const example={type,name:type,notes:'',mode:'stress',props:{E,nu:.3},
  nodes:[],elements:[],groups:{},supports:[],loads:[]}
 const {props,nodes,elements,groups,supports,loads}=example
 const add=(ids,kind=type)=>elements.push({type:kind,nodes:ids})
 if(type==='Truss2'){
  example.name='Warren truss'
  example.notes='Seven pin-jointed bars lie in XY. All Z motion is restrained. The left pin and right roller support a 1 kN midspan load.'
  nodes.push([0,0,0],[30,30,0],[60,0,0],[90,30,0],[120,0,0])
  for(const q of [[0,1],[1,2],[2,3],[3,4],[0,2],[1,3],[2,4]])add(q)
  props.area=60
  supports.push(hold([0],[0,0,0]),hold([4],[null,0,0]),hold([1,2,3],[null,null,0]))
  loads.push(nodal(2,[0,-1000,0]))
 }else if(type==='Truss3'){
  example.name='Bar with distributed axial load'
  example.notes='Three nodal forces represent a uniform axial load of 35 N/mm. All transverse motions are restrained. At the preset values the axial force falls from 4.2 kN to zero. The midpoint moves 0.045 mm and the free end moves 0.060 mm.'
  nodes.push([0,0,0],[L,0,0],[L/2,0,0])
  add([0,1,2])
  props.area=60
  supports.push(hold([0],[0,0,0]),hold([1,2],[null,0,0]))
  for(const [i,w] of [1,1,4].entries())loads.push(nodal(i,[35*L*w/6]))
 }else if(type==='Beam2'||type==='BeamT2'||type==='Frame2'){
  const plane=type==='Frame2'
  props.width=plane?24:40
  props.height=plane?40:24
  example.name='Cantilever with end force'
  example.notes='The preset Euler–Bernoulli tip deflection is 0.100 mm. Timoshenko shear flexibility adds 0.00312 mm. Stress samples cover axial and bending stress at the four corners of each end.'
  nodes.push(...list(5,j=>[L*j/4,0,0]))
  for(let i=0;i<4;i++)add([i,i+1])
  supports.push(hold([0],plane?[0,0,null,null,null,0]:[0,0,0,0,0,0]))
  const f=.1*3*E*(40*24**3/12)/L**3
  loads.push(nodal(4,plane?[0,f]:[0,0,f]))
 }else if(type==='Bushing2'){
  example.name='Offset bushing under shear'
  example.notes='A 100 N transverse force acts 10 mm from the bushing center. The tip moves 0.10 mm from shear and another 0.10 mm from rotation. The center carries 1,000 N mm about Z.'
  example.props={kt:[2000,1000,1500],kr:[200000,150000,100000]}
  nodes.push([0,0,0],[20,0,0])
  add([0,1])
  supports.push(hold([0],[0,0,0,0,0,0]))
  loads.push(nodal(1,[0,100,0]))
 }else if(type==='Spring2'||type==='Ground1'){
  const ground=type==='Ground1'
  example.name=ground?'Grounded spring chain':'Axial springs in series'
  example.notes='The preset spring stiffness is 1,000 N/mm. A 50 N pull extends each spring by 0.050 mm. A discrete spring has no stress-bearing area.'
  props.k=1000
  nodes.push([0,0,0],[40,0,0],[80,0,0])
  if(ground)add([0])
  add([0,1],'Spring2')
  add([1,2],'Spring2')
  supports.push(hold([0],[ground?null:0,0,0]),hold([1,2],[null,0,0]))
  loads.push(nodal(2,[50]))
 }else if(type==='Shell3'||type==='Shell4'){
  example.name='Plate under an edge moment'
  example.notes='A distributed bending moment about Y gives an exact preset tip displacement of 0.100 mm along Z. Stress samples alternate between the lower and upper faces in local facet axes.'
  const t=4
  props.thickness=t
  props.nu=0
  nodes.push(...list(15,j=>[Math.floor(j/3)*L/4,(j%3-1)*20,0]))
  for(let i=0;i<12;i++)if(i%3<2){
   if(type==='Shell3'){add([i,i+3,i+4]);add([i+4,i+1,i])}
   else add([i,i+3,i+4,i+1])
  }
  groups.Root=[[2,1],[1,0]]
  groups.Tip=[[12,13],[13,14]]
  supports.push(hold([0,1,2],[0,0,0,0,0,0]))
  for(let j=0;j<3;j++)loads.push(nodal(12+j,[0,0,0,0,-E*(j===1?20:10)*t**3*kappa/12]))
 }else if(type==='Mixed'){
  example.name='Braced portal frame'
  example.notes='A pin-jointed truss braces three rigidly connected XY frame members. Loads act at the upper right joint. Both feet are fixed. The brace transmits only axial force.'
  nodes.push([0,0,0],[0,80,0],[120,80,0],[120,0,0])
  props.width=10;props.height=8;props.area=24
  for(const h of [[0,1],[1,2],[2,3]])add(h,'Frame2')
  add([0,2],'Truss2')
  supports.push(hold([0],[0,0,0,null,null,0]),hold([3],[0,0,null,null,null,0]),hold([2],[null,null,0]))
  loads.push(nodal(2,[600,-400]))
 }else throw Error('Unknown element example '+type)
 return example
}
if(typeof module!=='undefined')module.exports=elementExample
else globalThis.elementExample=elementExample
})()
