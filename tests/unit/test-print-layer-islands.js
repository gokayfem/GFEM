'use strict'
const assert=require('node:assert/strict')
const {slice}=require('../../src/print/layers')
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b)),a+' != '+b)
function prism(mesh,outline){
 const base=mesh.vertices.length,n=outline.length
 for(const [x,y] of outline)mesh.vertices.push([x,y,0],[x,y,2])
 for(let i=0;i<n;i++){
  const p=base+2*i,q=base+2*((i+1)%n)
  mesh.faces.push([p,q,q+1],[p,q+1,p+1])
 }
 let twice=0
 outline.forEach(([x,y],i)=>{const [u,v]=outline[(i+1)%n];twice+=x*v-u*y})
 return Math.abs(twice)/2
}
const ring=(cx,cy,r,n)=>Array.from({length:n},(_,i)=>[cx+r*Math.cos(2*Math.PI*i/n),cy+r*Math.sin(2*Math.PI*i/n)])
const empty=()=>({vertices:[],faces:[]})

// 400 islands of 32 points exceeded the former all-pairs budget.
const pins=empty()
let expected=0
for(let i=0;i<400;i++)expected+=prism(pins,ring(3*(i%40),3*Math.floor(i/40),1,32))
near(slice(pins,1).area,expected)

// A finely sampled plate with many holes, some holding nested islands.
const plate=empty()
expected=prism(plate,ring(0,0,60,2000))
for(let i=-10;i<=10;i++)for(let j=-10;j<=10;j++){
 const x=3.5*i,y=3.5*j
 if(Math.hypot(x,y)>55)continue
 expected-=prism(plate,ring(x,y,1.2,16))
 if((i+j)%5===0)expected+=prism(plate,ring(x,y,.5,40))
}
near(slice(plate,1).area,expected)

// Overlapping bounds without containment, for short and long outlines.
for(const n of [3,60]){
 const mesh=empty(),outer=[[0,0],[10,0],[10,2]]
 for(let i=0;i<=n;i++)outer.push([10-8*i/n,2])
 outer.push([2,10],[0,10])
 const total=prism(mesh,outer)+prism(mesh,[[5,5],[8,5],[8,8],[5,8]])
 near(slice(mesh,1).area,total)
}

// Long parallel strips and a single column exercise degenerate grids.
const strips=empty()
expected=0
for(let i=0;i<600;i++)expected+=prism(strips,[[0,i],[100,i],[100,i+.5],[0,i+.5]])
near(slice(strips,1).area,expected)
