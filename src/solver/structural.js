// Small-strain, static structural elements. Units N, mm, MPa, rad.
;(()=>{
'use strict'
const list=(n,f)=>Array.from({length:n},(_,i)=>f(i))
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0)
const sub=(a,b)=>a.map((v,i)=>v-b[i])
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
const norm=a=>Math.hypot(...a)
function check(ok,msg){if(!ok)throw Error(msg)}
function positive(x,label){
 check(Number.isFinite(x)&&x>0,label+' must be positive and finite.')
 return x
}
function unit(a){
 check(a?.length===3&&a.every(Number.isFinite),'Expected a finite 3D vector.')
 const L=positive(norm(a),'Vector length')
 return a.map(v=>v/L)
}
function material({E,nu=.3,eigen=0}){
 positive(E,'Young’s modulus')
 check(Number.isFinite(nu)&&nu>-1&&nu<.5&&Number.isFinite(eigen),'Invalid Poisson ratio or free strain.')
 return {E,nu,eigen,G:E/(2*(1+nu))}
}
function lin(rows,factors){
 const a=new Float64Array(rows[0].length)
 for(let j=0;j<rows.length;j++)if(factors[j]!==0){
  const b=rows[j],f=factors[j]
  for(let i=0;i<a.length;i++)a[i]+=f*b[i]
 }
 return a
}
const diff=(a,b)=>lin([a,b],[1,-1])
const normal=x=>[x,0,0,0,0,0,Math.abs(x)]
const xyz=[0,1,2],all=[0,1,2,3,4,5],xy=[0,1,5]
const basis=[[1,0,0],[0,1,0],[0,0,1]]
// Write a quadratic energy as a sum of scalar modes. Each mode is
// 1/2 * c * (a.u - free)^2 in GLOBAL dofs. Its conjugate force is
// also available for postprocessing. k and b satisfy k.u = f + b.
function system(X,dofs,axes){
 const nd=dofs.length,n=X.length*nd
 const k=new Float64Array(n*n),b=new Float64Array(n),terms=[]
 const local=X.map((_,j)=>list(6,q=>{
  const row=new Float64Array(n)
  dofs.forEach((d,i)=>{if((q<3)===(d<3))row[j*nd+i]=axes[q%3][d%3]})
  return row
 }))
 function mode(a,c,free=0){
  terms.push([a,c,free])
  for(let i=0;i<n;i++)if(a[i]!==0){
   b[i]+=c*free*a[i]
   for(let j=i;j<n;j++){
    const x=c*a[i]*a[j]
    k[i*n+j]+=x
    if(j!==i)k[j*n+i]+=x
   }
  }
  return u=>c*(dot(a,u)-free)
 }
 const energy=u=>terms.reduce((s,[a,c,free])=>s+.5*c*(dot(a,u)-free)**2,0)
 return {local,mode,element:{k,b,axes,energy}}
}
function lineAxes(x,ref){
 const y=ref?unit(ref):Math.abs(x[1])<.95?basis[1]:basis[2]
 const z=cross(x,y)
 check(norm(z)>1e-9,'Section reference must not be parallel to the member.')
 const ez=unit(z)
 return [x,cross(ez,x),ez]
}
// Six independent springs measured in a common frame at the midpoint.
function bushing(X,p,rt){
 const chord=sub(X[1],X[0])
 const axes=lineAxes(unit(p.dir??(norm(chord)?chord:basis[0])),p.ref)
 const {kt=[1000,1000,1000],kr=[100000,100000,100000]}=p
 for(const row of [kt,kr])check(row?.length===3&&row.every(v=>Number.isFinite(v)&&v>0),
  'Bushing stiffness requires three positive finite components per vector.')
 const D=Float64Array,c=new D([...kt,...kr]),out=new D(216)
 rt.call('gfem_bushing',new D(X.flat()),new D(axes.flat()),c,out)
 const rows=list(6,i=>out.subarray(144+12*i,156+12*i))
 const energy=u=>rows.reduce((s,a,i)=>s+.5*c[i]*dot(a,u)**2,0)
 function resultants(u){
  const [Fx,Fy,Fz,Mx,My,Mz]=rows.map((a,i)=>c[i]*dot(a,u))
  return [{Fx,Fy,Fz,Mx,My,Mz}]
 }
 return {k:out.subarray(0,144),b:new D(12),axes,energy,resultants,sample:()=>[]}
}
function axial(X,p,spring){
 const delta=X.length===2?sub(X[1],X[0]):[0,0,0],L=norm(delta)
 const x=spring&&L===0?unit(p.dir??basis[0]):unit(delta)
 if(spring&&p.dir&&L>0)
  check(norm(cross(x,unit(p.dir)))<1e-9,'A separated spring must act along its axis.')
 const {element,mode,local:[a,b]}=system(X,xyz,lineAxes(x))
 const extension=b?diff(b[0],a[0]):a[0]
 let force
 if(spring){
  force=mode(extension,positive(p.k??1000,'Spring stiffness'))
  element.sample=()=>[] // A discrete spring has no stress-bearing area.
 }else{
  const {E,eigen}=material(p),area=positive(p.area??100,'Truss area')
  force=mode(extension,E*area/L,L*eigen)
  element.sample=u=>[normal(force(u)/area)]
 }
 element.resultants=u=>[{force:force(u),extension:dot(extension,u)}]
 return element
}

// Straight quadratic bar, ordered left, right, center as in Gmsh Line3.
// Only the axial projection of each translation has stiffness. In
// particular, a free midside node still has two transverse mechanisms.
function quadraticTruss(X,p){
 const dx=sub(X[1],X[0]),L=norm(dx),x=unit(dx)
 const dm=sub(X[2],X[0])
 check(norm(dm.map((v,j)=>v-dx[j]/2))<=1e-10*L,
   'Truss3 requires a straight bar with its third node at the midpoint.')
 const {element,mode,local}=system(X,xyz,lineAxes(x))
 const {E,eigen}=material(p),A=positive(p.area??100,'Truss area')
 const rows=local.map(v=>v[0])
 const grad=t=>lin(rows,[(2*t-1)/L,(2*t+1)/L,-4*t/L])
 // Constant section and free strain. Two Gauss points integrate the
 // quadratic energy density exactly. Stress varies linearly and its
 // extrema occur at the endpoints. Compression has negative force.
 for(const t of [-1/Math.sqrt(3),1/Math.sqrt(3)])mode(grad(t),E*A*L/2,eigen)
 const ends=[grad(-1),grad(1)]
 const stress=u=>ends.map(b=>E*(dot(b,u)-eigen))
 element.sample=u=>stress(u).map(normal)
 element.resultants=u=>stress(u).map((s,i)=>({xi:2*i-1,force:A*s}))
 return element
}

// Saint-Venant torsion constant of a solid rectangle. Odd Fourier terms
// decay as 1/n^5. This is not the polar moment of area.
function torsion(width,height){
 const a=Math.max(width,height),b=Math.min(width,height)
 let sum=0
 for(let i=1;i<100;i+=2)sum+=Math.tanh(i*Math.PI*a/(2*b))/i**5
 return a*b**3/3*(1-192*b*sum/(a*Math.PI**5))
}
function beam(X,p,plane,shear){
 const d=sub(X[1],X[0]),L=norm(d),x=unit(d)
 if(plane)check(Math.abs(d[2])<1e-12*L,'XY frame endpoints must have equal z.')
 const axes=plane?[x,cross(basis[2],x),basis[2]]:lineAxes(x,p.ref)
 const {element,mode,local:[a,b]}=system(X,plane?xy:all,axes)
 const {E,G,eigen}=material(p)
 const circle=p.section
 let W,H,A,Iy,Iz,J,R
 if(circle===undefined){
  W=positive(p.width??10,'Section width')
  H=positive(p.height??10,'Section height')
  A=W*H
  Iy=A*H*H/12
  Iz=A*W*W/12
  J=torsion(W,H)
 }else{
  check(circle&&typeof circle==='object'&&!Array.isArray(circle)&&circle.kind==='circle'&&
   Object.keys(circle).every(k=>['kind','diameter','inner'].includes(k)),
   'Expected a circle section with diameter and optional inner diameter.')
  check(p.width===undefined&&p.height===undefined,'Cannot combine a circle section with width or height.')
  const D=positive(circle.diameter,'Section diameter'),d=Object.hasOwn(circle,'inner')?circle.inner:0
  check(Number.isFinite(d)&&d>=0&&d<D,'Section inner diameter must be nonnegative and smaller than the outer diameter.')
  R=D/2
  A=positive(Math.PI/4*(D-d)*(D+d),'Section area')
  Iy=Iz=positive(A*(D*D+d*d)/16,'Section second moment')
  J=positive(2*Iy,'Section polar moment')
 }
 const correction=positive(p.shear??5/6,'Shear correction')
 const delta=i=>diff(b[i],a[i])
 const axial=mode(delta(0),E*A/L,L*eigen),tors=mode(delta(3),G*J/L)
 // Exact end stiffness of a uniform unloaded member. Separate constant
 // curvature from transverse translation relative to the mean rotation.
 function bend(axis,rot,I,sign){
  const slope=sign*L/2
  const deflection=lin([delta(axis),a[rot],b[rot]],[1,slope,slope])
  const compliance=L**3/(12*E*I)+(shear?L/(correction*G*A):0)
  return [mode(deflection,1/compliance),mode(delta(rot),E*I/L)]
 }
 const [fy,mz]=bend(1,5,Iz,-1),[fz,my]=bend(2,4,Iy,1)
 element.section={A,Iy,Iz,J}
 // Internal force and moment on the positive-x cut face, in local axes.
 element.resultants=u=>{
  const N=axial(u),Vy=fy(u),Vz=fz(u),T=tors(u),y=my(u),z=mz(u)
  return [-L/2,L/2].map(dx=>({N,Vy,Vz,T,My:y+dx*Vz,Mz:z-dx*Vy}))
 }
 if(circle){
  // Minimum then maximum axial+bending stress on each outer rim.
  // Torsional shear is tangential and constant in magnitude there.
  // This envelope excludes transverse shear from Vy and Vz.
  element.sample=u=>element.resultants(u).flatMap(({N,My,Mz,T})=>{
   const M=Math.hypot(My,Mz),y=M?-Mz/M:1,z=M?My/M:0
   return [-1,1].map(sign=>{
    const s=N/A+sign*M*R/Iy,t=sign*T*R/J
    return [s,0,0,-z*t,0,y*t,Math.hypot(s,Math.sqrt(3)*t)]
   })
  })
  return element
 }
 // Four extreme fibers per end, (y,z) signs (--),(+-),(-+),(++).
 // These are axial+bending normal stresses only. Do not interpret
 // their maximum as a full-section von Mises envelope under torsion/shear.
 element.sample=u=>element.resultants(u).flatMap(({N,My,Mz})=>list(4,j=>
  normal(N/A+My*(j&2?H:-H)/(2*Iy)-Mz*(j&1?W:-W)/(2*Iz))))
 return element
}

// Flat faceted shells. Transverse displacement w is along the oriented
// face normal. Director slopes beta=(-theta_y,theta_x) are compatible
// with Kirchhoff motion when beta=grad(w). In-plane strain varies as
// epsilon(z)=epsilon(0)-z*sym(grad(beta)).
function shell(X,p){
 const count=X.length,tri=count===3
 const {E,nu,G,eigen}=material(p),t=positive(p.thickness??1,'Shell thickness')
 let plies
 if(p.layers!==undefined){
  check(Array.isArray(p.layers)&&p.layers.length>0&&p.layers.length<=128,'Shell layers must contain 1 to 128 plies.')
  check(eigen===0,'Layered shells do not support eigenstrain.')
  let depth=0
  plies=Array.from(p.layers,(ply,i)=>{
   const at='Shell layers['+i+']',keys=['t','E1','E2','nu12','G12','angle']
   check(ply&&typeof ply==='object'&&!Array.isArray(ply)&&Object.keys(ply).length===keys.length&&
    keys.every(k=>Object.hasOwn(ply,k)&&Number.isFinite(ply[k])),at+' requires exactly '+keys.join(', ')+'.')
   const {t:h,E1,E2,nu12,G12,angle}=ply
   for(const key of ['t','E1','E2','G12'])positive(ply[key],at+'.'+key)
   const nu21=nu12*E2/E1,D=positive(1-nu12*nu21,at+' plane stress stability factor')
   const a=angle%180*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
   // Rotate engineering strain to material axes, then complete the square
   // Q11*(e1+nu21*e2)^2 + E2*e2^2 + G12*gamma12^2.
   const e1=[c*c,s*s,c*s],e2=[s*s,c*c,-c*s],g=[-2*c*s,2*c*s,c*c-s*s]
   const center=depth+(h-t)/2
   depth+=h
   return {center,h,rows:[lin([e1,e2],[1,nu21]),e2,g],moduli:[positive(E1/D,at+' Q11'),E2,G12]}
  })
  check(Math.abs(depth-t)<=t*1e-10,'Shell layers must sum to the shell thickness.')
 }
 const drill=positive(p.drill??1e-3,'Drilling stabilization')
 const shear=positive(p.shear??5/6,'Shear correction')
 const points=X.map(v=>sub(v,X[0])),size=Math.max(...points.map(norm))
 const x=unit(points[1]),z=unit(cross(x,points[count-1])),y=cross(z,x)
 check(points.every(v=>Math.abs(dot(v,z))<=size*1e-10),'Shell facet must be flat.')
 const {element,local,mode}=system(X,all,[x,y,z])
 const col=i=>local.map(v=>v[i])
 const ux=col(0),uy=col(1),w=col(2),rz=col(5)
 const bx=col(4).map(a=>lin([a],[-1])),by=col(3)
 const xs=points.map(v=>dot(v,x)),ys=points.map(v=>dot(v,y))
 const quad=[[-1,-1],[1,-1],[1,1],[-1,1]]
 function shape(r,s){
  const N=tri?[1-r-s,r,s]:quad.map(([a,b])=>(1+a*r)*(1+b*s)/4)
  const dr=tri?[-1,1,0]:quad.map(([a,b])=>a*(1+b*s)/4)
  const ds=tri?[-1,0,1]:quad.map(([a,b])=>b*(1+a*r)/4)
  const xr=dot(dr,xs),yr=dot(dr,ys),xe=dot(ds,xs),ye=dot(ds,ys)
  const det=xr*ye-xe*yr
  check(det>size*size*1e-12,'Degenerate, crossed or concave shell facet.')
  const invX=[ye/det,-yr/det],invY=[-xe/det,xr/det]
  return {N,dr,ds,xr,yr,xe,ye,det,invX,invY,dx:lin([dr,ds],invX),dy:lin([dr,ds],invY)}
 }
 let tie
 if(tri){
  // DKT: quadratic interpolation of director slopes. Mid-edge normal
  // slope is linear. Tangential slope is the derivative of edge Hermite
  // interpolation of w constrained to the two vertex slopes.
  for(let i=0;i<3;i++){
   const j=(i+1)%3,dx=xs[j]-xs[i],dy=ys[j]-ys[i],L=Math.hypot(dx,dy)
   const mx=lin([bx[i],bx[j]],[.5,.5]),my=lin([by[i],by[j]],[.5,.5])
   const adjust=lin([w[j],w[i],mx,my],[1,-1,-dx,-dy])
   bx.push(lin([mx,adjust],[1,1.5*dx/(L*L)]))
   by.push(lin([my,adjust],[1,1.5*dy/(L*L)]))
  }
 }else{
  // MITC4: tie covariant transverse shear at the four edge midpoints.
  // Checking all corners certifies the determinant for this flat bilinear map.
  for(const q of quad)shape(...q)
  tie=[[0,-1],[0,1],[-1,0],[1,0]].map(([r,s])=>{
   const g=shape(r,s)
   return lin([lin(w,s?g.dr:g.ds),lin(bx,g.N),lin(by,g.N)],
    [1,s?-g.xr:-g.xe,s?-g.yr:-g.ye])
  })
 }
 // Plane stress in volumetric, deviatoric and engineering shear modes.
 function plane(a,b,c,weight,thermal){
  mode(lin([a,b],[1,1]),weight*E/(2*(1-nu)),2*thermal)
  mode(diff(a,b),weight*G)
  mode(c,weight*G)
  return u=>{
   const ex=dot(a,u)-thermal,ey=dot(b,u)-thermal,D=E/(1-nu**2)
   return [D*(ex+nu*ey),D*(ey+nu*ex),G*dot(c,u)]
  }
 }
 const gps=tri?[[1/6,1/6],[2/3,1/6],[1/6,2/3]]:quad.map(row=>row.map(q=>q/Math.sqrt(3)))
 const stations=gps.map(([r,s])=>{
  const {N,dx,dy,invX,invY,det}=shape(r,s),area=tri?det/6:det
  const uyx=lin(uy,dx),uxy=lin(ux,dy)
  const strain=[lin(ux,dx),lin(uy,dy),lin([uyx,uxy],[1,1])]
  // Tie drilling rotation to in-plane spin without restraining rigid rotation.
  mode(lin([lin(rz,N),uyx,uxy],[1,-.5,.5]),area*t*G*drill)
  const expand=d=>{
   // Derivatives of the quadratic triangle, ordered vertices then edges.
   if(!tri)return d
   return [...N.map((v,i)=>(4*v-1)*d[i]),...N.map((v,i)=>{
    const j=(i+1)%3
    return 4*(d[i]*N[j]+v*d[j])
   })]
  }
  const px=expand(dx),py=expand(dy)
  // Store the positive slope gradient. The stress gradient has opposite sign.
  const curvature=[lin(bx,px),lin(by,py),lin([lin(bx,py),lin(by,px)],[1,1])]
  let recover
  if(plies){
   // Exact through-thickness integral about each ply centroid. The offset
   // in the centroid strain retains membrane-bending coupling.
   for(const {center,h,rows,moduli} of plies)rows.forEach((row,i)=>{
    const k=lin(curvature,row)
    mode(lin([lin(strain,row),k],[1,-center]),area*h*moduli[i])
    mode(k,area*h**3/12*moduli[i])
   })
   recover=u=>{
    const e=strain.map(a=>dot(a,u)),k=curvature.map(a=>dot(a,u))
    const N=[0,0,0],M=[0,0,0],faces=[]
    for(const {center,h,rows,moduli} of plies){
     const stress=v=>lin(rows,rows.map((row,i)=>moduli[i]*dot(row,v)))
     const mid=stress(e.map((v,i)=>v-center*k[i])),gradient=stress(k)
     for(let i=0;i<3;i++){
      N[i]+=h*mid[i]
      M[i]+=center*h*mid[i]-h**3/12*gradient[i]
     }
     for(const sign of [-1,1])faces.push(mid.map((v,i)=>v-sign*h/2*gradient[i]))
    }
    return {N,M,faces}
   }
  }else{
   const mem=plane(...strain,area*t,eigen),bend=plane(...curvature,area*t**3/12,0)
   recover=u=>({N:mem(u).map(v=>v*t),M:bend(u).map(v=>-v*t**3/12)})
  }
  let transverse=null
  if(!tri){
   const a=lin([tie[0],tie[1]],[(1-s)/2,(1+s)/2])
   const b=lin([tie[2],tie[3]],[(1-r)/2,(1+r)/2])
   transverse=[invX,invY].map(inv=>mode(lin([a,b],inv),area*t*shear*G))
  }
  return u=>({
   // Local [xx,yy,xy] membrane forces (N/mm) and moments (N mm/mm).
   ...recover(u),
   // Local [xz,yz] transverse forces (N/mm). DKT has no transverse shear law.
   Q:transverse?transverse.map(v=>v(u)/area):null
  })
 })
 element.resultants=u=>stations.map(f=>{const {N,M,Q}=f(u);return {N,M,Q}})
 // Station, then ply from -z to +z, then lower and upper face.
 element.sample=u=>stations.flatMap(f=>{
  const {N,M,faces}=f(u)
  const stresses=faces??[-1,1].map(sign=>N.map((v,i)=>v/t+sign*6*M[i]/t**2))
  return stresses.map(([x,y,s])=>[x,y,0,s,0,0,Math.sqrt(x*x+y*y-x*y+3*s*s)])
 })
 return element
}
function facet(name,nodes,vtk){
 return {name,nodes,vtk,dofs:all,faces:[list(nodes,i=>i)],
  edges:list(nodes,i=>[i,(i+1)%nodes]),make:shell}
}
// Restrict 3D displacements to the two in-plane directions, invoke the
// same Blood kernel as the XY plane-stress element, then rotate its stiffness
// and thermal force back. A membrane has NO normal or bending stiffness.
function membrane(s,vtk){
 const D=Float64Array,count=s.nodes.length,m=count*2,n=count*3
 const pack=([r,v,z,w=0])=>[w,...s.eval(r,v,z).flat()]
 const stations=s.quad.flatMap(pack),q=new D(stations)
 const full=new D(stations.concat(s.nodes.flatMap(pack)))
 function make(X,p,rt){
  const {E,nu,eigen}=material(p),t=positive(p.thickness??1,'Membrane thickness')
  const points=X.map(v=>sub(v,X[0])),size=Math.max(...points.map(norm))
  const x=unit(points[1]),z=unit(cross(x,points[s.corners-1])),y=cross(z,x)
  check(points.every(v=>Math.abs(dot(v,z))<=size*1e-10),'Membrane facet must be flat.')
  const axes=[x,y,z],coords=new D(points.flatMap(v=>[dot(v,x),dot(v,y),0]))
  const params=new D([1,E,nu,eigen,t]),a=new D(m*m+m+1)
  rt.call('gfem_iso',coords,full,params,new D(0),a)
  const k=new D(n*n),b=new D(n)
  for(let i=0;i<n;i++){
   const li=2*Math.floor(i/3),xi=x[i%3],yi=y[i%3]
   b[i]=xi*a[m*m+li]+yi*a[m*m+li+1]
   for(let j=0;j<=i;j++){
    const slot=li*m+2*Math.floor(j/3),xj=x[j%3],yj=y[j%3]
    k[n*i+j]=k[n*j+i]=xi*(a[slot]*xj+a[slot+1]*yj)+yi*(a[slot+m]*xj+a[slot+m+1]*yj)
   }
  }
  function recover(u){
   const local=new D(m),out=new D(7*s.quad.length+1)
   for(let i=0;i<m;i++)for(let j=0;j<3;j++)local[i]+=axes[i%2][j]*u[3*(i>>1)+j]
   rt.call('gfem_iso',coords,q,params,local,out)
   const samples=list(s.quad.length,i=>[...out.subarray(7*i,7*i+7)])
   const resultants=samples.map(v=>({N:[t*v[0],t*v[1],t*v[3]]}))
   return {axes,samples,resultants,energy:out.at(-1)}
  }
  return {k,b,axes,volume:a.at(-1),recover,sample:u=>recover(u).samples,
   energy:u=>recover(u).energy,resultants:u=>recover(u).resultants}
 }
 return {name:count+'-node flat membrane',nodes:count,dofs:xyz,vtk,faces:s.faces,
  edges:s.edges,faceNodes:s.faceNodes,make}
}
function line(name,dofs,make){
 return {name,dofs,nodes:2,faces:[],edges:[[0,1]],vtk:3,make}
}
const Structures={
 Truss2:line('Space truss',xyz,(X,p)=>axial(X,p,false)),
 Truss3:{name:'Quadratic straight truss',dofs:xyz,nodes:3,faces:[],edges:[[0,1,2]],vtk:21,make:quadraticTruss},
 Beam2:line('Euler–Bernoulli beam',all,(X,p)=>beam(X,p,false,false)),
 BeamT2:line('Timoshenko beam',all,(X,p)=>beam(X,p,false,true)),
 Frame2:line('XY frame',xy,(X,p)=>beam(X,p,true,false)),
 Spring2:line('Axial spring',xyz,(X,p)=>axial(X,p,true)),
 Bushing2:line('Six-axis bushing',all,bushing),
 Ground1:{name:'Ground spring',dofs:xyz,nodes:1,faces:[],edges:[],vtk:1,
  make:(X,p)=>axial(X,p,true)},
 Shell3:facet('Discrete Kirchhoff shell',3,5),
 Shell4:facet('Flat MITC4 shell',4,9)
}
const shapes=typeof module!=='undefined'?require('../mesh/shapes'):globalThis.Shapes
for(const [type,vtk] of [['Tri3',5],['Quad4',9],['Tri6',22],['Quad8',23],['Quad9',28]]){
 const s=shapes[type]
 Structures['Mem'+s.nodes.length]=membrane(s,vtk)
}
if(typeof module!=='undefined')module.exports=Structures
else globalThis.Structures=Structures
})()
