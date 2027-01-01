;(()=>{
'use strict'
// R7 display assembly. X across the engine, Z up, propeller shaft along -Y.
const tau=2*Math.PI,front=[0,-1,0],up=[0,0,1]
const add=(a,b,k=1)=>a.map((x,i)=>x+k*b[i])
const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
const unit=a=>a.map(x=>x/Math.hypot(...a))
const finish=(color,metallic,roughness)=>({color,metallic,roughness})
const steel=finish('#c1d1d9',.84,.27),iron=finish('#354251',.76,.38)
const blue=finish('#105272',.62,.28),gold=finish('#efac50',.83,.26)
const copper=finish('#d77341',.8,.29),black=finish('#202938',.42,.36)
const title='R7 · Radial engine'
function studioRadial(){
 const objects=[]
 function lathe(name,material,profile,angle=null,segments=72){
  objects.push({recipe:{name,kind:'revolve',profile,segments},material,
   rotation:angle===null?[90,0,0]:[0,angle,0]})
 }
 lathe('Crankcase',blue,[[24,-94],[100,-94],[114,-85],[116,-69],[116,58],[112,66],[112,78],[106,84],[99,84],[91,104],[79,119],[65,130],[49,135],[24,135]])
 lathe('Reduction gear flange',steel,[[95,66],[115,66],[118,69],[118,76],[115,79],[95,79]])
 lathe('Bearing collar',gold,[[28,127],[57,127],[59,130],[59,137],[56,140],[45,140],[43,145],[28,145]])
 lathe('Oil seal',black,[[23,140],[40,140],[40,147],[36,151],[23,151]])
 lathe('Propeller shaft',steel,[[15,60],[28,60],[28,154],[36,157],[37,159],[37,167],[35,169],[24,169],[24,192],[21,195],[17,195],[15,193]])
 lathe('Drive nut',gold,[[23,171],[31,171],[34,174],[34,184],[30,188],[23,188]],null,6)
 lathe('Rear housing',iron,[[0,-177],[57,-177],[62,-170],[62,-151],[79,-146],[91,-113],[94,-88],[0,-88]])
 lathe('Accessory band',gold,[[76,-143],[83,-143],[86,-136],[86,-132],[76,-132]])
 lathe('Collector ring',copper,Array.from({length:18},(_,i)=>[179+19*Math.cos(tau*i/18),-105+19*Math.sin(tau*i/18)]),null,96)
 // Separate editable profiles for every barrel and head.
 function fins(r,z,n,pitch,width){
  const profile=[[0,z],[r,z]]
  for(let i=0;i<n;i++){
   const h=z+i*pitch,w=width(i)
   profile.push([r,h+2],[w,h+2],[w,h+4.6],[r,h+4.6])
  }
  profile.push([r,z+n*pitch],[0,z+n*pitch])
  return profile
 }
 for(let i=0;i<7;i++){
  lathe('Barrel '+(i+1),iron,fins(41,119,13,8,j=>j===0?55:52),360*i/7,36)
  lathe('Cylinder head '+(i+1),steel,fins(49,222,8,9,j=>65-Math.max(0,j-4)*3),360*i/7,40)
 }
 let rotate=p=>p
 function group(name,material){
  const vertices=[],triangles=[]
  objects.push({recipe:{kind:'mesh',name,vertices,triangles},material})
  // Stitch parallel or swept sections, closing each end with a fan.
  return function(path,radii,n=12,axis=[1,0,0],aspect=1){
   let previous
   path.forEach((p,i)=>{
    const d=unit(add(path[Math.min(i+1,path.length-1)],path[Math.max(0,i-1)],-1))
    if(Math.hypot(...cross(d,axis))<1e-6)axis=up
    const v=unit(cross(d,axis)),u=unit(cross(v,d))
    axis=u
    const start=vertices.length
    for(let j=0;j<n;j++){
     const a=tau*j/n
     vertices.push(rotate(add(add(p,u,radii[i]*Math.cos(a)),v,radii[i]*aspect*Math.sin(a))))
    }
    const cap=previous==null||i===path.length-1?vertices.push(rotate(p))-1:null
    for(let j=0;j<n;j++){
     const k=(j+1)%n
     if(previous==null)triangles.push([cap,start+k,start+j])
     else triangles.push([previous+j,previous+k,start+k],[previous+j,start+k,start+j])
     if(i===path.length-1)triangles.push([cap,start+j,start+k])
    }
    previous=start
   })
  }
 }
 const bright=group('Pushrods & fasteners',steel),trim=group('Brass fittings',gold)
 const enamel=group('Rocker covers',blue),boots=group('Gaskets & leads',black)
 const pipes=group('Exhaust headers',copper),bases=group('Cylinder mounts',iron)
 const plug=group('Ceramic insulators',finish('#ffefcd',.08,.24))
 function rod(draw,a,b,r,n=12){draw([a,b],[r,r],n)}
 function bolt(p,r){
  rod(boots,p,add(p,front,2),r*1.3)
  rod(bright,add(p,front,1),add(p,front,r+2),r,6)
 }
 function bend(draw,a,b,c,d,r){
  const path=Array.from({length:21},(_,i)=>{
   const t=i/20,s=1-t
   return a.map((x,j)=>s*s*s*x+3*s*s*t*b[j]+3*s*t*t*c[j]+t*t*t*d[j])
  })
  draw(path,path.map(()=>r),12,[0,1,0])
 }
 for(let i=0;i<7;i++){
  const a=tau*i/7,c=Math.cos(a),s=Math.sin(a)
  rotate=([x,y,z])=>[x*c+z*s,y,z*c-x*s]
  for(const x of [-37,-22,22,37])bolt([x,-79,103],5)
  for(const x of [-20,20])rod(trim,[x,-78,88],[x,-94,88],8,6)
  bolt([0,-140,51],4.2)
  rod(bases,[0,0,98],[0,0,120],50,32)
  rod(trim,[0,0,114],[0,0,118],53,32)
  rod(boots,[0,0,216],[0,0,224],51,32)
  rod(enamel,[0,0,293],[0,0,310],52,32)
  for(const side of [-1,1]){
   const x=side*34
   const cover=[-1,1,6,51,56,58].map(h=>[x,-h,312])
   enamel(cover,[31,32,32,32,29,24],24,[1,0,0],.86)
   bright([[x,45,312],[x,-3,312]],[30,30],24,[1,0,0],.87)
   rod(trim,[x,-56,312],[x,-60,312],19,20)
   rod(enamel,[x,-59,312],[x,-62,312],15,20)
   bolt([x,-61.5,312],6)
   const start=[side*14,-88,92],end=[side*44,-61,295]
   const at=t=>add(start,add(end,start,-1),t)
   rod(bright,at(.01),end,5.3)
   for(const t of [0,.82]){
    rod(boots,at(t),at(t+.17),8.5)
    rod(trim,at(t+.03),at(t+.07),9.5,6)
    rod(trim,at(t+.13),at(t+.15),9)
   }
  }
  rod(trim,[0,-47,268],[0,-71,268],12,6)
  rod(plug,[0,-70,268],[0,-87,268],7)
  rod(boots,[0,-85,268],[0,-96,268],8)
  bend(boots,[0,-93,268],[0,-123,262],[31,-114,173],[29,-92,93],3.6)
  bend(pipes,[44,6,260],[123,6,260],[104,108,171],[70,105,155],15)
  rod(trim,[56,6,260],[70,6,260],19,16)
 }
 signature??=objects.map(o=>o.recipe.name)
 return {kind:'scene',name:title,active:0,objects}
}
// Only offer the preset on intact assemblies. Never overwrite manual placement.
function offset(index){
 if(index>=9&&index<23){
  const angle=Math.floor((index-9)/2)*tau/7,r=index%2?232:270
  return [r*Math.sin(angle),0,r*Math.cos(angle)]
 }
 return [0,[0,-42,-95,-133,-195,-235,86,86,86][index]??0,0]
}
let signature
studioRadial.layout=scene=>{
 if(scene.name!==title)return null
 if(!signature)studioRadial()
 const parts=scene.objects
 if(parts.length!==signature.length||parts.some((o,i)=>o.recipe.name!==signature[i]||o.parent!=null))return null
 const matches=spread=>parts.every((o,i)=>offset(i).every((n,j)=>Math.abs((o.position?.[j]??0)-(spread?n:0))<1e-5))
 return matches(false)?'Explode':matches(true)?'Assemble':null
}
studioRadial.toggle=scene=>{
 const action=studioRadial.layout(scene)
 if(!action)throw Error('Open the R7 example to use its assembly views.')
 return {...scene,objects:scene.objects.map((o,i)=>({...o,position:action==='Explode'?offset(i):[0,0,0]}))}
}
globalThis.studioRadial=studioRadial
if(typeof module!=='undefined')module.exports=studioRadial
})()
