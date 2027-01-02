// A web is the constant-depth region between mounting pads. All lengths are mm.
// Named pads tie the analysis boundary conditions to the finished interfaces.
;(()=>{
'use strict'
function examples(){
 const circle=(x,y,r)=>({circle:[x,y,r]}),rect=(x,y,w,h)=>({rect:[x,y,w,h]})
 const bar=(x,y,u,v,r)=>({bar:[x,y,u,v,r]})
 const motors={NW:[16,104],NE:[104,104],SW:[16,16],SE:[104,16]}
 const map=fn=>Object.fromEntries(Object.entries(motors).map(([k,p])=>[k,fn(...p)]))
 return {
  Bracket:{
   size:[120,96],thickness:8,cell:3,fraction:.33,minimum:5,radius:4,iterations:26,
   pads:{wall:rect(0,0,8,96),shelf:rect(0,88,120,8)},
   fixed:['wall'],cases:[{forces:{shelf:[0,-150,0]}}],
   domain:[bar(8,12,102,87,15),bar(8,82,85,82,20),bar(8,10,8,90,14),circle(44,56,32)]
  },
  Rotor:{
   size:[120,120],thickness:6,cell:3,fraction:.34,minimum:4,radius:3,iterations:20,symmetry:'xy',
   pads:{hub:rect(44,44,32,32),...map((x,y)=>circle(x,y,10))},
   fixed:['hub'],cases:[{forces:map(()=>[0,0,8])},
    {weight:.5,forces:map((x,y)=>[0,0,x<60?6:-6])}],
   domain:Object.values(map((x,y)=>bar(60,60,x,y,14))),
   voids:[circle(60,60,8),...Object.values(map((x,y)=>circle(x,y,3))),
    ...Object.values(map((x,y)=>circle(60+(x-60)*.54,60+(y-60)*.54,5)))]
  },
  Bridge:{
   size:[144,54],thickness:6,cell:3,fraction:.34,minimum:4,radius:2,iterations:28,symmetry:'x',
   pads:{left:circle(9,9,9),right:circle(135,9,9),deck:rect(57,45,30,9)},
   voids:[circle(9,9,3),circle(135,9,3)],fixed:['left','right'],
   cases:[{forces:{deck:[0,-100,0]}},{weight:.2,forces:{deck:[30,0,0]}}]
  }
 }
}
function check(ok,message){if(!ok)throw RangeError('Web design · '+message)}
function range(v,a,b,label){
 check(Number.isFinite(v)&&v>=a&&v<=b,label+' must be between '+a+' and '+b+'.')
 return v
}
function object(o){return o&&typeof o==='object'&&!Array.isArray(o)}
function keys(o,fields){
 check(object(o),'Expected an object.')
 for(const key of Object.keys(o))check(fields.includes(key),'Unknown field '+key+'.')
}
function shape(s){
 keys(s,['circle','rect','bar'])
 const [kind]=Object.keys(s),a=s[kind]
 check(Object.keys(s).length===1&&Array.isArray(a)&&a.length===({circle:3,rect:4,bar:5})[kind]&&
  a.every(v=>Number.isFinite(v)&&Math.abs(v)<=10000)&&a.at(-1)>0&&(kind!=='rect'||a[2]>0),
  'Use circle [x,y,r], rect [x,y,width,height] or bar [x,y,x2,y2,r].')
}
function inside(s,x,y){
 if(s.rect){
  const [a,b,w,h]=s.rect
  return x>=a&&x<=a+w&&y>=b&&y<=b+h
 }
 const [a,b,c,d,r]=s.circle||s.bar
 if(s.circle)return (x-a)**2+(y-b)**2<=c*c
 const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)))
 return (x-a-u*t)**2+(y-b-v*t)**2<=r*r
}
function prepare(input){
 keys(input,['size','cell','layers','thickness','E','nu','fraction','minimum','radius','iterations','symmetry','pads','domain','voids','fixed','cases'])
 const {size,cell,thickness,layers=1,E=2300,nu=.3,fraction,iterations,minimum,radius,
  symmetry='',pads,domain=[],voids=[],fixed,cases}=input
 check(Array.isArray(size)&&size.length===2,'Set size to [width,height].')
 const [w,h]=size.map(v=>range(v,2,1000,'Span'))
 range(cell,.1,100,'Grid pitch')
 range(thickness,.1,200,'Thickness')
 range(fraction,.05,.95,'Free fraction')
 range(minimum,.1,Math.min(w,h),'Rib width')
 range(radius,0,Math.min(w,h)/4,'Joint radius')
 range(E,.1,1e7,'Elastic modulus')
 range(nu,-.8,.49,'Poisson ratio')
 check(Number.isInteger(layers)&&layers>=1&&layers<=4,'Use 1–4 layers.')
 check(Number.isInteger(iterations)&&iterations>=1&&iterations<=60,'Use 1–60 iterations.')
 check(['','x','y','xy'].includes(symmetry),'Symmetry must be x, y, xy or empty.')
 const nx=Math.round(w/cell),ny=Math.round(h/cell),n=nx*ny,dx=w/nx,dy=h/ny
 check(nx>=4&&ny>=4&&Math.max(nx,ny)<=120&&n*layers<=3600,'Use at least 4 cells per side, at most 120 per side and 3,600 bricks overall. Adjust the grid pitch.')
 check(object(pads)&&Object.keys(pads).length>=2&&Object.keys(pads).length<=64,'Use 2–64 named pads.')
 const names=Object.keys(pads)
 check(names.every(k=>k.trim()&&k.length<=60),'Use short, nonempty pad names.')
 for(const list of [domain,voids,Object.values(pads)]){
  check(Array.isArray(list)&&list.length<=64,'Expected at most 64 regions per list.')
  list.forEach(shape)
 }
 check(Array.isArray(fixed)&&fixed.length>0&&fixed.length<=names.length&&fixed.every(k=>names.includes(k)),'Fix at least one named pad.')
 check(Array.isArray(cases)&&cases.length>0&&cases.length<=8,'Use 1–8 load cases.')
 for(const c of cases){
  keys(c,['forces','weight'])
  range(c.weight===undefined?1:c.weight,1e-6,1e6,'Load weight')
  check(object(c.forces)&&Object.keys(c.forces).length,'Each case needs a force.')
  for(const [name,v] of Object.entries(c.forces)){
   check(names.includes(name)&&!fixed.includes(name),'Unknown or fixed force pad '+name+'.')
   check(Array.isArray(v)&&v.length===3&&v.every(f=>Number.isFinite(f)&&Math.abs(f)<=1e9)&&Math.hypot(...v)>0,'Use a nonzero force [Fx,Fy,Fz] in N.')
  }
 }
 // 0 = air, 1 = free, 2 = protected. Cutouts take precedence over pads.
 const mask=new Uint8Array(n),seats=new Map(names.map(k=>[k,[]]))
 let free=0,solid=0
 for(let i=0;i<n;i++){
  const x=(i%nx+.5)*dx,y=(Math.floor(i/nx)+.5)*dy
  if(voids.some(s=>inside(s,x,y)))continue
  for(const k of names)if(inside(pads[k],x,y)){mask[i]=2;seats.get(k).push(i)}
  if(mask[i])solid++
  else if(!domain.length||domain.some(s=>inside(s,x,y))){mask[i]=1;free++}
 }
 for(const [k,cells] of seats)check(cells.length,'No grid cell on pad '+k+'. Refine the grid or enlarge the pad.')
 check(free>0,'No free design cells.')
 const flips=[]
 if(symmetry.includes('x'))flips.push(i=>i+nx-1-2*(i%nx))
 if(symmetry.includes('y'))flips.push(i=>i+(ny-1-2*Math.floor(i/nx))*nx)
 for(const flip of flips)check(mask.every((v,i)=>v===mask[flip(i)]),'The domain, pads and voids must match the requested symmetry.')
 const info={...input,w,h,nx,ny,dx,dy,n,mask,layers,E,nu,domain,voids,symmetry,flips,free,solid,seats}
 check(connected(info,mask),'The design regions need to connect along cell faces.')
 return info
}
function adjacent({nx,ny},i){
 const a=[]
 if(i%nx)a.push(i-1)
 if(i%nx<nx-1)a.push(i+1)
 if(i>=nx)a.push(i-nx)
 if(i<nx*(ny-1))a.push(i+nx)
 return a
}
function connected(g,mask){
 const visited=new Uint8Array(mask.length),start=mask.findIndex(v=>v>0)
 if(start<0)return false
 const q=[start];visited[start]=1
 for(let k=0;k<q.length;k++)for(const j of adjacent(g,q[k]))if(!visited[j]&&mask[j]){visited[j]=1;q.push(j)}
 return mask.every((v,i)=>!v||visited[i])
}
globalThis.WebDesign={examples,prepare,inside,adjacent,connected}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.WebDesign
})()
