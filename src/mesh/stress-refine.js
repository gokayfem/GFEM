// Local longest-edge bisection for solved, conforming Tet4 statics.
// The indicator ranks cells. It is not an error bound or a convergence test.
;(()=>{
'use strict'
const lib=typeof module!=='undefined'?require('../mechanics/elements'):globalThis.ElementLibrary
const check=(ok,msg)=>{if(!ok)throw Error(msg)}
const key=ids=>ids.slice().sort((a,b)=>a-b).join(',')
const minus=(x,y)=>x.map((a,i)=>a-y[i])
function volume6([a,b,c,d]){
 const [x,y,z]=minus(b,a),[u,v,w]=minus(c,a),[l,m,n]=minus(d,a)
 return x*(v*n-w*m)+y*(w*l-u*n)+z*(u*m-v*l)
}
function edges(ids,visit){
 for(let i=0;i<ids.length;i++)for(let j=0;j<i;j++){
  const a=Math.min(ids[i],ids[j]),b=Math.max(ids[i],ids[j])
  visit(a,b,a+','+b)
 }
}
function validate(m){
 check(m&&Array.isArray(m.elements)&&m.elements.every(e=>e?.type==='Tet4'),'Refinement requires a Tet4 mesh.')
 for(const k of ['contact','obstacles','equations','steps','transient','modal','gravity','inertia'])
  check(!(k in m),'Refinement requires linear statics without '+k+'.')
 const {bounds}=lib.topology(m)
 // Older Gmsh imports stored an unused thickness on solid materials.
 for(const p of [m.props,...Object.values(m.materials||{}),...m.elements.map(e=>e.props)])
  check(Object.keys(p||{}).every(k=>['E','nu','rho','catalog','bbar','thickness'].includes(k)),'Use isotropic linear elastic properties for refinement.')
 for(const e of m.elements){
  const p={...m.props,...(e.material==null?{}:m.materials[e.material]),...e.props}
  check(p.E>0&&Number.isFinite(p.nu),'Each Tet4 needs E and nu.')
  const det=volume6(e.nodes.map(i=>m.nodes[i]))
  check(Number.isFinite(det)&&det>0,'Refinement requires positive Tet4 volumes.')
 }
 check(new Set(m.nodes.map(x=>x.join(','))).size===m.nodes.length,'Coincident nodes in Tet4 mesh.')
 // The oriented triangles at each exterior vertex must form one closed
 // fan. Counting two faces per edge alone misses solids joined at a point.
 const fans=new Map(),message='Expected a conforming mesh with a closed manifold boundary.'
 for(const {inds} of bounds.values())for(let i=0;i<3;i++){
  const v=inds[i],a=inds[(i+1)%3],b=inds[(i+2)%3]
  if(!fans.has(v))fans.set(v,new Map())
  const next=fans.get(v)
  check(!next.has(a),message)
  next.set(a,b)
 }
 for(const next of fans.values()){
  const start=next.keys().next().value
  let v=start
  while(next.has(v)){
   const a=next.get(v)
   next.delete(v)
   v=a
  }
  check(v===start&&!next.size,message)
 }
 for(const [name,faces] of Object.entries(m.groups||{})){
  const seen=new Set()
  for(const f of faces){
   const id=key(f)
   check(f.length===3&&bounds.has(id)&&!seen.has(id),'Group '+name+' needs distinct exterior triangles.')
   seen.add(id)
  }
 }
 for(const s of m.supports||[])check(s.group!=null&&!s.basis&&s.values.length<=3,'Use XYZ face group supports for refinement.')
 for(const q of m.loads||[])check(['traction','pressure','force'].includes(q.kind)&&!q.linear,'Use uniform group pressure, traction or force for refinement.')
 return bounds
}
function indicators(m,r,metric){
 check(Array.isArray(r?.results)&&r.results.length===m.elements.length&&r.U?.length===m.nodes.length&&!r.steps&&!r.transient,'Solve this Tet4 model before refining.')
 const stress=Array.from(r.results,e=>{
  check(Number.isFinite(e?.peak)&&e.peak>=0,'Missing or invalid element von Mises stress.')
  return e.peak
 })
 if(metric==='stress')return stress
 const score=stress.map(()=>0),owner=new Map()
 m.elements.forEach((e,i)=>{
  for(const face of lib.types.Tet4.faces){
   const id=key(face.map(k=>e.nodes[k])),j=owner.get(id)
   if(j===undefined)owner.set(id,i)
   else{
    const jump=Math.abs(stress[i]-stress[j])
    score[i]=Math.max(score[i],jump)
    score[j]=Math.max(score[j],jump)
   }
  }
 })
 check(Math.max(...score)>1e-12*Math.max(...stress),'No appreciable interior stress jump. Try stress ranking.')
 return score
}
function refine(m,r,{fraction=.2,metric='jump'}={}){
 check(Number.isFinite(fraction)&&fraction>0&&fraction<=1,'Mark a fraction above 0 and at most 1.')
 check(metric==='jump'||metric==='stress','Choose jump or stress ranking.')
 const before=validate(m),score=indicators(m,r,metric)
 const ranked=score.map((_,i)=>i).sort((a,b)=>score[b]-score[a]||a-b)
 const marked=Math.ceil(fraction*ranked.length),maxIndicator=score[ranked[0]]
 check(maxIndicator>0,'No positive stress to refine.')
 const selected=new Map()
 for(const i of ranked.slice(0,marked)){
  let best
  edges(m.elements[i].nodes,(a,b,id)=>{
   const length=Math.hypot(...minus(m.nodes[a],m.nodes[b]))
   if(!best||length>best.length||length===best.length&&id<best.id)best={length,a,b,id}
  })
  selected.set(best.id,best)
 }
 check(m.nodes.length+selected.size<=12000,'Refinement exceeds 12,000 nodes. Reduce the marked fraction.')
 const model=structuredClone(m)
 const precision='Insufficient precision to bisect an edge. Move the mesh closer to the origin.'
 let order=0
 for(const edge of selected.values()){
  edge.order=order++
  const a=m.nodes[edge.a],b=m.nodes[edge.b]
  const mid=a.map((x,i)=>x*.5+b[i]*.5)
  // At large coordinate offsets a rounded midpoint can move off the
  // edge while both children retain positive volume.
  const error=mid.map((x,i)=>(x-a[i])-(b[i]-x))
  check(Number.isFinite(edge.length)&&error.every(d=>Math.abs(d)<=1e-10*edge.length),precision)
  edge.rounded=error.some(d=>d!==0)
  edge.mid=model.nodes.push(mid)-1
 }
 // Restrict one global sequence of edge splits to each simplex. All
 // incident cells use the same midpoint and induce identical face splits.
 // Replacing a single endpoint in place preserves orientation.
 function split(ids){
  const cuts=[]
  edges(ids,(_,__,id)=>{if(selected.has(id))cuts.push(selected.get(id))})
  let parts=[ids]
  for(const {a,b,mid,rounded} of cuts.sort((x,y)=>x.order-y.order))
   parts=parts.flatMap(p=>{
    if(!p.includes(a)||!p.includes(b))return [p]
    // A small error relative to edge length can dwarf a thin cell's height.
    // Check the midpoint's barycentric weights in every incident tetrahedron.
    if(rounded&&p.length===4){
     const x=p.map(i=>model.nodes[i]),v=volume6(x)
     for(let k=0;k<4;k++){
      const weight=volume6(x.map((q,j)=>k===j?model.nodes[mid]:q))/v
      const expected=p[k]===a||p[k]===b ? .5 : 0
      check(Math.abs(weight-expected)<=1e-10,precision)
     }
    }
    return [p.map(i=>i===a?mid:i),p.map(i=>i===b?mid:i)]
   })
  return parts
 }
 let affected=0
 const cells=[]
 for(const e of model.elements){
  const children=split(e.nodes)
  if(children.length>1)affected++
  for(const nodes of children)cells.push({...e,nodes,...(e.props?{props:structuredClone(e.props)}:{})})
  check(cells.length<=10000,'Refinement exceeds 10,000 elements. Reduce the marked fraction.')
 }
 model.elements=cells
 for(const [name,faces] of Object.entries(model.groups||{}))model.groups[name]=faces.flatMap(split)
 const after=validate(model)
 let expected=0
 for(const {inds} of before.values())for(const f of split(inds)){
  check(after.has(key(f)),'Refinement lost an exterior face.')
  expected++
 }
 check(expected===after.size,'Refinement created an unexpected boundary.')
 return {model,marked,splitEdges:selected.size,affected,maxIndicator}
}
function example(){
 const nodes=[],elements=[],groups={Root:[],Tip:[]}
 for(let x=0;x<=8;x++)for(let y=0;y<=2;y++)for(let z=0;z<=2;z++)nodes.push([10*x,10*y-10,10*z-10])
 for(let x=0;x<8;x++)for(let y=0;y<2;y++)for(let z=0;z<2;z++){
  const a=x*9+y*3+z,ring=[9,12,3,4,1,10]
  for(let i=0;i<6;i++){
   const ids=[a,a+ring[i],a+ring[(i+1)%6],a+13]
   elements.push({type:'Tet4',nodes:ids})
   for(const face of lib.types.Tet4.faces){
    const f=face.map(j=>ids[j])
    if(f.every(j=>nodes[j][0]===0))groups.Root.push(f)
    if(f.every(j=>nodes[j][0]===80))groups.Tip.push(f)
   }
  }
 }
 return {type:'Tet4',name:'Tet4 cantilever',mode:'solid',nodes,elements,groups,
  notes:'Steel cantilever under 400 N downward tip force. Compare tip displacement between refinements. Peak stress at the clamped edges may not converge.',
  props:{E:210000,nu:.3},supports:[{group:'Root',values:[0,0,0]}],loads:[{kind:'force',group:'Tip',vector:[0,0,-400]}]}
}
const api={refine,example}
if(typeof module!=='undefined')module.exports=api
else globalThis.GFEMStressRefine=api
})()
