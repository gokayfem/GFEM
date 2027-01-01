;(()=>{
'use strict'
// The kingfisher is drawn in millimetres. Keep the pivots at the joints so a
// turn of the head or a tilt of the tail carries its details along with it.
function studioDemo(){
 const objects=[],pivots=[]
 function part(recipe,pivot,parent,color,roughness=.46,metallic=.06){
  const position=pivot.map((v,i)=>v-(pivots[parent]?.[i]??0))
  pivots.push(pivot)
  return objects.push({recipe,position,parent,material:{color,roughness,metallic}})-1
 }
 function group(name,pivot,parent,color,roughness,metallic){
  return part({name,kind:'mesh',vertices:[],triangles:[]},pivot,parent,color,roughness,metallic)
 }
 // Closed rings, with a single vertex at each pole. Map the unit ball
 // into curved feathers, surface markings and the two halves of the bill.
 function form(id,map,n=16,m=14,flip=false){
  const {vertices,triangles}=objects[id].recipe
  const tri=(a,b,c)=>triangles.push(flip?[a,c,b]:[a,b,c])
  let prev=vertices.length
  for(let i=0;i<=m;i++){
   const ring=vertices.length,r=Math.sin(Math.PI*i/m),t=(1-Math.cos(Math.PI*i/m))/2
   for(let j=0;j<(i===0||i===m?1:n);j++){
    const a=j*2*Math.PI/n
    vertices.push(map(t,r*Math.cos(a),r*Math.sin(a)).map((v,k)=>+(v-pivots[id][k]).toFixed(4)))
   }
   if(i)for(let j=0;j<n;j++){
    const k=(j+1)%n
    if(i===1)tri(prev,ring+k,ring+j)
    else if(i===m)tri(prev+j,prev+k,ring)
    else{tri(prev+j,prev+k,ring+k);tri(prev+j,ring+k,ring+j)}
   }
   prev=ring
  }
 }
 function oval(id,[x,y,z],[a,b,c],n=24){
  form(id,(t,u,v)=>[x+a*(2*t-1),y+b*u,z+c*v],n,n/2)
 }
 const body=part({kind:'ellipsoid',name:'Amber breast',radii:[39,21,24],segments:56},[0,0,0],null,'#ed8329',.57)
 // Give the breast an upward tilt, retaining world-aligned child axes.
 objects[body].rotation=[0,-35,0]
 function attach(id){
  const o=objects[id],[x,y,z]=o.position,a=35*Math.PI/180
  o.position=[x*Math.cos(a)+z*Math.sin(a),y,z*Math.cos(a)-x*Math.sin(a)]
  o.rotation=[0,35,0]
  return id
 }
 const bib=attach(group('Ivory throat',[22,0,13],body,'#fff1cf'))
 oval(bib,[22,0,13],[15,17,14],40)
 const head=attach(part({kind:'ellipsoid',name:'Kingfisher • head',radii:[23,20,20],segments:56},[19,0,27],body,'#086d83',.39,.14))
 const mask=group('Midnight eye stripe',[22,0,27],head,'#06283b')
 const cheek=group('Russet cheeks',[16,0,24],head,'#fa9329')
 const collar=group('White ear patches',[8,0,22],head,'#fff4db')
 const crown=group('Crown flecks',[17,0,40],head,'#48d9db',.32,.23)
 const rim=group('Orbital rings',[28,0,29],head,'#be7635',.34,.24)
 const eyes=group('Obsidian eyes',[28,0,29],head,'#071021',.13,.18)
 const gleam=group('Catchlights',[28,0,29],eyes,'#f6ffff',.21)
 for(const s of [-1,1]){
  // Longitude and latitude let the markings follow the dome of the head.
  function streak(id,a,b,h,k,w,d,n=20){
   form(id,(t,u,v)=>{
    const lon=a+(b-a)*t,lat=h+(k-h)*t+v*w
    const r=1+d*u
    return [19+23*r*Math.cos(lat)*Math.sin(lon),s*20*r*Math.cos(lat)*Math.cos(lon),27+20*r*Math.sin(lat)]
   },n,n,s<0)
  }
  streak(collar,-1.42,.27,-.28,-.44,.235,.045,32)
  streak(cheek,-.86,.68,-.16,-.14,.225,.065,32)
  streak(mask,-1.14,1.52,.125,-.036,.164,.082,36)
  for(let row=0;row<4;row++){
   const lat=.37+row*.237
   for(let j=0;j<9-row;j++){
    const a=-1.52+j*(2.65/(9-row))
    streak(crown,a,a+.21,lat,lat+.047,.04,.022,10)
   }
  }
  oval(rim,[28,s*19.4,29],[4.85,2.48,4.9],32)
  oval(eyes,[28.2,s*19.96,29],[4.37,3.16,4.49],36)
  oval(gleam,[27.08,s*22.75,30.75],[.94,.54,.94],16)
  oval(gleam,[29.35,s*22.95,28.58],[.39,.25,.39],12)
 }
 for(const upper of [true,false]){
  const bill=group(upper?'Upper bill':'Lower bill',[35,0,26],head,upper?'#1b3142':'#9c4529',.31,.14)
  form(bill,(t,u,v)=>{
   const w=Math.pow(1-t,.58),h=(upper?3.75:2.55)*w
   return [(upper?31:31.2)+(upper?50:49.5)*t,7.8*u*w,26-4*t+h*(v+(upper?1:-1)*Math.sin(Math.acos(1-2*t)))]
  },24,24)
 }
 const tail=attach(group('Tail fan',[-22,0,-16],body,'#123e61'))
 const rump=group('Azure rump',[-24,0,-14],tail,'#008bb3',.36,.22)
 for(let i=-2;i<=2;i++){
  form(tail,(t,u,v)=>[-19-(49-2*i*i)*t,i*(3+1.6*t)+3.1*u,-16-28*t+2.8*v+1.3*i*i*t],16,18,true)
 }
 form(rump,(t,u,v)=>[-12-54*t,6*u,-5-36*t+4*v],20,20,true)
 const back=attach(group('Turquoise mantle',[-4,0,15],body,'#008caa',.4,.15))
 form(back,(t,u,v)=>[9-51*t,18*u,24-43*t+11*v+24*t*(1-t)],32,32,true)
 const wing=attach(group('Folded wings',[8,0,9],body,'#07466b'))
 const primary=group('Primaries',[-8,0,2],wing,'#112d54')
 const secondary=group('Secondaries',[-3,0,6],wing,'#07568c',.39,.19)
 const cover=group('Greater coverts',[4,0,9],wing,'#008db4',.36,.21)
 const spots=group('Wing jewels',[2,0,8],wing,'#64e9e1',.34,.24)
 const shoulder=group('Shoulder',[9,0,12],wing,'#00a7be',.39,.16)
 for(const s of [-1,1]){
  // The outer vanes tuck back towards the spine at their tapered tips.
  function vane(id,x,z,end,height,y,bend,width,depth,n=16){
   form(id,(t,u,v)=>{
    const f=1.3-.66*t
    return [x+(end-x)*t,s*(y+bend*t+u*depth*f),z+(height-z)*t+v*width*f+4*t*(1-t)]
   },n,n,s>0)
  }
  vane(wing,14,12,-43,-20,14,-8,17,10,36)
  for(let j=0;j<5;j++){
   vane(primary,1,12-j*4,-53+j*3,-23-j*1.4,19,-11+j,5.1,5.75)
   vane(secondary,6,14-j*4.4,-42+j*3,-13-j*3,19,-7+j,4.95,6.05)
   vane(cover,10,16-j*4.1,-29+j*2.6,-4-j*3,18,-3+j,5.1,6.8)
   const x=12+1.3*j-.54*j*j,z=18-j*3.9
   vane(shoulder,x,z,-17+j*2,7-j*4.5,14,6+j*.32,5,8.2)
   vane(spots,-6+j*1.6,13-j*4.3,-10+j*1.6,12-j*4.3,23.85+j*.13,.6,1.25,1.4,12)
  }
 }
 const legs=attach(group('Coral feet',[0,0,-20],body,'#c64d1f'))
 const nails=group('Claws',[7,0,-35],legs,'#442b33',.32)
 const wood=group('Willow perch',[3,0,-42],null,'#714632',.74,0)
 // Oblique perch, with toes following the rounded upper surface.
 form(wood,(t,u,v)=>{
  const y=88*t-44,r=(6+t)*Math.max(.001,1-(2*t-1)**2)**(-.42)
  return [3-.71*y+r*u,y,-42-.13*y+r*v]
 },28,28,true)
 const sprig=group('Willow sprig',[24,-30,-38],wood,'#805139',.69,0)
 form(sprig,(t,u,v)=>[23+32*t,-30+2*t+2.1*u*(1.5-t),-39+15*t*t+2.2*v*(1.5-t)])
 const leaves=group('Sage leaves',[49,-28,-29],sprig,'#498663',.55)
 const bud=group('Spring growth',[53,-28,-26],sprig,'#94b75f',.49)
 function leaf(id,x,z,length,rise,slant){
  form(id,(t,u,v)=>{
   const w=v*4.6*(1.25-t)
   return [x+length*t-rise*w/20,-28+slant*t+u*.69+w*.45+Math.abs(w)*.34,z+rise*t+length*w/20+7*t*(1-t)]
  },20,18)
 }
 leaf(leaves,46,-31,4,18,4)
 leaf(leaves,51,-28,22,-3,-6)
 leaf(bud,54,-25,14,12,1)
 for(const s of [-1,1]){
  const y=s*8,x=3-.71*y,z=-42-.13*y
  form(legs,(t,u,v)=>[x-6+5*t+u*2.36,y+2*v,-19+(z+6+19)*t],16,14,true)
  oval(legs,[x-1,y,z+7],[3,2.8,1.85],16)
  for(let i=-1;i<=1;i++){
   const a=x-1.55*i
   form(legs,(t,u,v)=>[a-2+8.6*t,y+2.05*i+u*1.2,z+7.1-4.7*t*t*t+v*1.52],12,14)
   form(nails,(t,u,v)=>[a+5.65+2.5*t-t*t+1.04*u*(1-t),y+2.05*i+v*.95*(1-t),z+3.8-5*t],12,10,true)
  }
  form(legs,(t,u,v)=>[x-7+7*t,y+u*1.32,z+7-5*(1-t)**3+v*1.6],12,12)
 }
 return {kind:'scene',name:'Common kingfisher',active:0,objects}
}
globalThis.studioDemo=studioDemo
if(typeof module!=='undefined')module.exports=studioDemo
})()
