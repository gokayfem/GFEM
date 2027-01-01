// Small editable verification cases in N, mm, MPa and seconds.
;(()=>{
'use strict'
const node=typeof module!=='undefined'
const example=node?require('./element-examples'):globalThis.elementExample
const shapes=node?require('../mesh/shapes'):globalThis.Shapes
function block(name,notes,props,stress){
 const type=props.mixed?'Hex27':'Hex8',shape=shapes[type]
 const nodes=shape.nodes.map(([x,y,z])=>[(x+1)*20,(y+1)*5,(z+1)*2.5])
 const face=(d,v)=>shape.faceNodes.filter(ids=>ids.every(i=>nodes[i][d]===v))
 // Rollers on three perpendicular planes allow homogeneous Poisson contraction.
 const groups={Root:face(0,0),Base:face(1,0),Back:face(2,0),Tip:face(0,40)}
 const supports=['Root','Base','Back'].map((group,i)=>({group,values:[0,1,2].map(j=>i===j?0:null)}))
 return {name,notes,type,mode:'stress',props,nodes,groups,supports,
  elements:[{type,nodes:nodes.map((_,i)=>i)}],loads:[{kind:'traction',group:'Tip',vector:[stress,0,0]}]}
}
const j2=block('Coupon yield and unload',
 'A 40 mm gauge length reaches 260 MPa then unloads to zero with 0.20 mm permanent extension. Small-strain J2 plasticity with linear isotropic hardening excludes necking.',
 {E:200000,nu:.3,plastic:{yield:250,H:2000}},260)
j2.steps={factors:[.5,250/260,255/260,1,.5,0]}
const neo=block('Rubber stretch',
 'The end moves 20 mm in four increments. Lateral faces contract freely. This single brick uses a compressible neo-Hookean law without viscoelasticity.',
 {E:3,nu:.45,hyperelastic:true},0)
neo.loads=[]
neo.supports.push({group:'Tip',values:[20,null,null]})
neo.steps={factors:[.25,.5,.75,1]}
const ortho=block('Transverse tension',
 'Fibres run along Y. A 10 MPa pull across the fibres extends the patch by 0.040 mm. The axes are uniform and the material remains linearly elastic.',
 {orthotropic:[135000,10000,10000,.28,.4,.28,5000,3500,5000,0,-1,0,1,0,0,0,0,1]},10)
const mixed=block('Mixed brick',
 'At Poisson ratio 0.4999 a 0.03 MPa compressive traction shortens this brick by 0.040 mm. The pressure approximation enforces volume change weakly and needs finite bulk modulus.',
 {E:30,nu:.4999,mixed:true},-.03)
const panel=example('Shell4')
panel.name='Cross-ply panel'
panel.notes='A symmetric 0/90/90/0 stack bends under an edge moment. Each 1 mm layer represents a ply group. Perfect bonding excludes delamination.'
panel.props.layers=[0,90,90,0].map(angle=>({angle,t:1,E1:135000,E2:10000,nu12:.28,G12:5000}))
const pulse=example('Beam2')
pulse.name='Cantilever pulse'
pulse.notes='A 0.20 ms triangular tip force excites free vibration. Density is in tonnes per cubic millimetre. The undamped four-element beam resolves mainly the low modes.'
pulse.props.rho=2.7e-9
pulse.transient={dt:1e-5,factors:Array.from({length:151},(_,i)=>Math.max(0,1-Math.abs(i-10)/10))}
const bond={name:'Bond unloading',type:'Spring2',mode:'stress',
 notes:'A parallel elastic spring stabilizes softening. The axial bond opens 0.20 mm then unloads to 0.10 mm with reduced stiffness. This discrete law omits shear.',
 props:{k:1000},nodes:[[0,0,0],[10,0,0]],groups:{},
 elements:[{type:'Spring2',nodes:[0,1],props:{interface:{kind:'cohesive',onset:.1,failure:.3}}},
  {type:'Ground1',nodes:[1]}],
 supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[1],vector:[250]}],steps:{factors:[.4,.8,1,.75,.5]}}
const torque=example('Hex20')
torque.name='Remote torque'
torque.notes='A 20 N m couple about X acts through distributed end tractions with zero net force. The coarse rectangular section gives approximate warping stresses.'
torque.props.nu=.3
torque.loads=[{kind:'remote',group:'Tip',vector:[0,0,0],moment:[20000,0,0]}]
const arm=example('Frame2')
arm.name='Rigid end arm'
arm.notes='The last 30 mm moves rigidly with the preceding joint. Its lever arm transfers the tip load to the flexible span. The constraint assumes small rotations.'
arm.equations=[{kind:'rigid',master:3,slave:4}]
const tube=example('Beam2')
tube.name='Hollow cantilever'
tube.notes='A 100 N transverse force bends a 20 mm diameter tube with a 2 mm wall. Euler–Bernoulli theory neglects shear deformation and local wall distortion.'
tube.props={E:70000,nu:.3,section:{kind:'circle',diameter:20,inner:16}}
tube.loads[0].vector=[0,0,-100]
const press=(node?require('./driven-example'):drivenBlock)(200)
const bolt={name:'Preloaded joint',type:'Truss2',
 notes:'An axial steel bolt is shortened by 0.05 mm through imposed free strain. A compression-only spring represents the clamped parts. The initial clamp force is 4 kN. Separation starts at 5 kN. Threads, friction and bolt bending are omitted.',
 nodes:[[0,0,0],[100,0,0]],
 elements:[{type:'Truss2',nodes:[0,1],props:{E:200000,area:50,eigen:-.0005}},
 {type:'Spring2',nodes:[0,1],props:{k:400000,interface:{kind:'gap',clearance:0}}}],
 supports:[{nodes:[0],values:[0,0,0]},{nodes:[1],values:[null,0,0]}],
 loads:[{kind:'nodal',nodes:[1],vector:[6000,0,0]}],
 steps:{factors:[0,.5,5/6,1,.5,0]}}
const advancedExamples={press,bolt,j2,neo,ortho,mixed,panel,pulse,bond,torque,arm,tube}
if(node)module.exports=advancedExamples
else globalThis.advancedExamples=advancedExamples
})()
