// Scalar isoparametric reference elements. Local indices are zero-based
// in Gmsh order, including edge, face and interior nodes. This differs
// from the binary corner order used by the older Hex8 solver.
//
// nodes: [r,s,t], with t=0 in 2D. faces: outward corner cycles in 3D,
// one CCW cycle in 2D. faceNodes: the same cycles with midside nodes
// in cycle order, then a face center if present. edges: [a,b,mid?].
// eval(r,s,t): [N,dN/dr,dN/ds,dN/dt] per node. Interpolate coordinates
// and displacements with the same N, including on curved elements.
// quad: [r,s,t,weight] in reference measure. Multiply by the physical
// Jacobian determinant exactly once. Curved-cell integration is approximate.
;(()=>{
'use strict'
const Shapes={}
const seq=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const tri=[[0,0,0],[1,0,0],[0,1,0]]
const square=[[-1,-1,0],[1,-1,0],[1,1,0],[-1,1,0]]
const stack=points=>[-1,1].flatMap(z=>points.map(([x,y])=>[x,y,z]))

// Positive symmetric simplex rules, exact through degrees 2/4 (triangle)
// and 2/5 (tetrahedron). Each orbit permutes barycentric coordinates.
function orbit(d,a,w){
 return seq(d+1,i=>[...seq(3,j=>j>=d?0:i===j?1-d*a:a),w])
}
const tri1=orbit(2,1/6,1/6)
const tri2=[...orbit(2,.445948490915965,.1116907948390055),
            ...orbit(2,.091576213509771,.054975871827661)]
const tet1=orbit(3,(5-Math.sqrt(5))/20,1/24)
const tet2=[...orbit(3,.09273525031089123,.01224884051939366),
            ...orbit(3,.3108859192633006,.01878132095300264)]
for(let i=0;i<3;i++)for(let j=i+1;j<4;j++){
 const a=.04550370412564965
 tet2.push([...seq(3,k=>k===i||k===j?a:.5-a),.007091003462846911])
}
const g1=[[-1/Math.sqrt(3),1],[1/Math.sqrt(3),1]]
const g2=[[-Math.sqrt(.6),5/9],[0,8/9],[Math.sqrt(.6),5/9]]
// Gauss-Jacobi in t on [0,1] with the collapse factor (1-t)^2
// absorbed into the weights. No quadrature point lies at the apex.
const h1=[[.122514822655441,.232547451253508],[.5441518440112253,.1007858820798253]]
const h2=[[.07299402407314973,.1571363610648866],[.3470037660383519,.146246269259866],
          [.7050022098884984,.02995070300858066]]
function quadrature(kind,order){
 const high=order===2,g=high?g2:g1,T=high?tri2:tri1
 if(kind==='Tri')return T
 if(kind==='Tet')return high?tet2:tet1
 const base=kind==='Wedge'?T:g.flatMap(([r,u])=>g.map(([s,v])=>[r,s,0,u*v]))
 if(kind==='Quad')return base
 const pyramid=kind==='Pyramid',axial=pyramid?(high?h2:h1):g
 return base.flatMap(([r,s,,w])=>axial.map(([t,v])=>{
  const c=pyramid?1-t:1
  return [c*r,c*s,t,w*v]
 }))
}

// Polynomial spaces P and Q and their quadratic serendipity variants.
// On a pyramid h=1-t, a=r/h and b=s/h. The rational space spanned
// by a^i b^j h^k, i,j<=k, has P traces on each triangular face and
// a Q trace on the base. Omitting a^2 b^2 h^2 gives a Quad8 base.
function powers(kind,order,n,dim){
 const out=[]
 for(let i=0;i<=order;i++)for(let j=0;j<=order;j++)for(let k=0;k<=(dim===3?order:0);k++){
  if((kind==='Tri'||kind==='Tet')&&i+j+k>order)continue
  if(kind==='Wedge'&&(i+j>order||n===15&&i+j===2&&k===2))continue
  if(kind==='Pyramid'&&(i>k||j>k||n===13&&i+j===4))continue
  if((kind==='Quad'&&n===8||kind==='Hex'&&n===20)&&[i,j,k].filter(d=>d===2).length>1)continue
  out.push([i,j,k])
 }
 return out
}
function basis(exponents,pyramid,r,s,t){
 const h=pyramid?1-t:t
 // At the apex the gradient has no unique limit. Use the central
 // axial limit there for evaluation purposes only.
 if(pyramid){r=h?r/h:0;s=h?s/h:0}
 const x=[1,r,r*r],y=[1,s,s*s],z=[1,h,h*h]
 return exponents.map(([i,j,k])=>{
  const xy=x[i]*y[j],axial=pyramid&&k?z[k-1]:z[k]
  return [xy*z[k],
          i?i*x[i-1]*y[j]*axial:0,
          j?j*x[i]*y[j-1]*axial:0,
          k?(pyramid?i+j-k:k)*xy*z[k-1]:0]
 })
}

// Form the nodal basis once per family using the reference-node
// Vandermonde matrix. Solve for the inverse and retain sparse rows.
function evaluator(kind,order,nodes,dim){
 const n=nodes.length,e=powers(kind,order,n,dim)
 const terms=(r,s,t)=>basis(e,kind==='Pyramid',r,s,t)
 if(e.length!==n)throw Error('Invalid interpolation space.')
 const rows=nodes.map((x,i)=>terms(...x).map(q=>q[0]).concat(seq(n,j=>+(i===j))))
 for(let i=0;i<n;i++){
  let pivot=i
  for(let j=i+1;j<n;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j
  const row=rows[pivot],a=row[i]
  if(Math.abs(a)<1e-12)throw Error('Singular reference basis.')
  rows[pivot]=rows[i];rows[i]=row
  for(let j=i;j<2*n;j++)row[j]/=a
  for(let k=0;k<n;k++)if(k!==i){
   const b=rows[k][i]
   if(b)for(let j=i;j<2*n;j++)rows[k][j]-=b*row[j]
  }
 }
 const coeff=rows.map(row=>row.slice(n).flatMap((a,i)=>a?[[i,a]]:[]))
 return (r,s,t=0)=>{
  const mon=terms(r,s,t),result=seq(n,()=>[0,0,0,0])
  for(let j=0;j<n;j++)for(const [i,c] of coeff[j]){
   const a=result[i],b=mon[j]
   for(let k=0;k<4;k++)a[k]+=c*b[k]
  }
  return result
 }
}

function family(kind,vertices,edgePairs,faceLoops,types){
 const corners=vertices.length,dim=kind==='Tri'||kind==='Quad'?2:3
 for(const [n,gmsh] of types){
  const order=n>corners?2:1
  const nodes=vertices.map(v=>v.slice())
  const center=ids=>nodes.push(seq(3,d=>ids.reduce((s,i)=>s+nodes[i][d],0)/ids.length))-1
  const edges=edgePairs.map(pair=>order===1?pair.slice():[...pair,center(pair)])
  const faces=faceLoops.map(f=>f.slice())
  const faceNodes=faces.map(f=>{
   const ids=f.slice()
   if(order===2){
    for(let i=0;i<f.length;i++){
     const a=f[i],b=f[(i+1)%f.length]
     ids.push(edges.find(([u,v])=>a===u&&b===v||a===v&&b===u)[2])
    }
    if(f.length===4&&nodes.length<n)ids.push(center(f))
   }
   return ids
  })
  if(kind==='Hex'&&n===27)center(seq(8,i=>i))
  if(nodes.length!==n)throw Error('Invalid reference topology.')
  Shapes[kind+n]={dim,gmsh,corners,order,nodes,edges,faces,faceNodes,
                  quad:quadrature(kind,order),eval:evaluator(kind,order,nodes,dim)}
 }
}
family('Tri',tri,[[0,1],[1,2],[2,0]],[[0,1,2]],[[3,2],[6,9]])
family('Quad',square,[[0,1],[1,2],[2,3],[3,0]],[[0,1,2,3]],[[4,3],[8,16],[9,10]])
family('Tet',[...tri,[0,0,1]],
 [[0,1],[1,2],[2,0],[0,3],[2,3],[1,3]],
 [[0,2,1],[0,1,3],[0,3,2],[1,2,3]],[[4,4],[10,11]])
family('Hex',stack(square),
 [[0,1],[0,3],[0,4],[1,2],[1,5],[2,3],[2,6],[3,7],[4,5],[4,7],[5,6],[6,7]],
 [[0,3,2,1],[0,1,5,4],[0,4,7,3],[1,2,6,5],[2,3,7,6],[4,5,6,7]],
 [[8,5],[20,17],[27,12]])
family('Wedge',stack(tri),
 [[0,1],[0,2],[0,3],[1,2],[1,4],[2,5],[3,4],[3,5],[4,5]],
 [[0,2,1],[3,4,5],[0,1,4,3],[0,3,5,2],[1,2,5,4]],[[6,6],[15,18],[18,13]])
family('Pyramid',[...square,[0,0,1]],
 [[0,1],[0,3],[0,4],[1,2],[1,4],[2,3],[2,4],[3,4]],
 [[0,3,2,1],[0,1,4],[3,0,4],[1,2,4],[2,3,4]],[[5,7],[13,19],[14,14]])
if(typeof module!=='undefined')module.exports=Shapes
else globalThis.Shapes=Shapes
})()
