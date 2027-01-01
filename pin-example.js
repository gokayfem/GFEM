// A stationary cylinder. Drive the foot down to close clearance at the crown.
function pinLug(lug,yielding=false){
 const m=structuredClone(lug)
 m.name="Lug on rigid pin"
 m.notes="The foot travels down 0.12 mm against a stationary frictionless pin. Nominal radial clearance is 0.10 mm. Linearized normals and coarse bore geometry affect contact area and pressure. The pin has no compliance."
 m.loads=[]
 m.supports[0].values[2]=-.12
 m.steps={factors:[0,.5,.9,1]}
 m.obstacles=['Upper bore','Lower bore'].map(group=>({kind:'pin',group,origin:[0,0,51],axis:[0,1,0],radius:11.9,penalty:20000}))
 if(yielding){
  m.name='Yielding lug on pin'
  m.notes='Illustrative J2 steel with a 140 MPa yield stress. The foot moves down 0.15 mm. Rigid frictionless pin, small sliding and a coarse bore. Check penetration and mesh sensitivity.'
  m.materials.Steel.plastic={yield:140,H:2500}
  m.supports[0].values[2]=-.15
 }
 return m
}
if(typeof module!=='undefined')module.exports=pinLug
