// Conforming, piecewise conical shaft with a through bore. Dimensions in mm.
;(()=>{
'use strict'

// Local corner bits from low to high are axial, radial and angular.
const faces=[[0,4,6,2],[1,3,7,5],[0,1,5,4],[2,6,7,3]]
function shaftMesh({shaft,n}){
 if(![4,8,12].includes(n))throw Error('Select a supported shaft mesh.')
 const {length:L,outer:D,inner:d,seat:S}=shaft||{}
 if(![L,D,d,S].every(v=>Number.isFinite(v)&&v>=.1&&v<=10000))
  throw Error('Shaft dimensions must be between 0.1 and 10000 mm.')
 if(S>D||d>=S)throw Error('Use bore diameter < journal diameter ≤ outer diameter.')
 if(d<D*.01||S<d+D*.01)
  throw Error('Bore diameter and journal minus bore diameter must each be at least 1% of outer diameter.')
 if(L<D*.1||L>D*100)throw Error('Shaft length must be between 0.1 and 100 outer diameters.')

 const X=[],H=[],Q=[]
 const nx=n+4,nt=4*n,journal=n/4
 // Fold the angular index back on itself so the periodic seam never spans
 // a whole revolution in the stiffness matrix. Use the shorter band order.
 function id(i,r,j){
  const t=j===0||j===nt?0:j<=nt/2?2*j-1:2*(nt-j)
  return 3*(nt<2*(nx+1)?i*nt+t:t*(nx+1)+i)+r
 }
 for(let i=0;i<=nx;i++){
  const k=Math.min(i,nx-i)
  // A straight journal, one tapered cell row, then half the barrel.
  const frac=k<=journal?3*k/(16*journal):.25+(k-journal-1)/nx
  const x=L*(i<=nx/2?frac:1-frac)
  const od=k<=journal?S:D
  for(let j=0;j<nt;j++){
   const angle=2*Math.PI*j/nt,c=Math.cos(angle),s=Math.sin(angle)
   for(let r=0;r<3;r++){
    const radius=(d*(2-r)+r*od)/4
    X[id(i,r,j)]=[x,radius*c,radius*s]
   }
  }
 }
 function surface(elem,face,side){
  const nodes=faces[face].map(k=>H[elem][k])
  const [a,b,c,d]=nodes.map(k=>X[k])
  // Half the cross product of diagonals gives the oriented area for both
  // the trapezoids at the shoulders and the annular sectors on the ends.
  const u=c.map((x,i)=>x-a[i]),v=d.map((x,i)=>x-b[i])
  const areaVec=[(u[1]*v[2]-u[2]*v[1])/2,(u[2]*v[0]-u[0]*v[2])/2,(u[0]*v[1]-u[1]*v[0])/2]
  Q.push({nodes,elem,side,areaVec,area:Math.hypot(...areaVec)})
 }
 // Axial order puts the material split exactly halfway through H.
 for(let i=0;i<nx;i++){
  const k=Math.min(i,nx-1-i)
  const outside=k<journal?3:k===journal?4:5
  for(let j=0;j<nt;j++)for(let r=0;r<2;r++){
   const elem=H.length
   H.push(Array.from({length:8},(_,b)=>id(i+(b&1),r+((b>>1)&1),j+(b>>2))))
   if(i===0)surface(elem,0,0)
   if(i===nx-1)surface(elem,1,1)
   if(r===0)surface(elem,2,2)
   else surface(elem,3,outside)
  }
 }
 return {X,H,Q}
}
if(typeof module!=='undefined')module.exports={shaftMesh}
else globalThis.shaftMesh=shaftMesh
})()
