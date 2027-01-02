// Sweep the fitted ribs in XY, round inside corners and restore hard design
// constraints before extrusion. Manifold handles the planar and solid booleans.
;(()=>{
'use strict'
const node=typeof module!=='undefined'&&module.exports
const ribs=node?require('./web-ribs'):globalThis.WebRibs
const optimizer=node?require('./web-optimize'):globalThis.WebOptimize
const audit=node?require('./audit'):globalThis.PrintAudit
const intersections=node?require('./intersections'):globalThis.PrintIntersections
function reconstruct(kernel,{grid:g,density}){
 const C=kernel.CrossSection,owned=[]
 const own=part=>{owned.push(part);return part}
 function release(mark){while(owned.length>mark)owned.pop().delete()}
 const disk=(x,y,r,n=64)=>own(own(C.circle(r,n)).translate([x,y]))
 function shape(s){
  if(s.circle)return disk(...s.circle)
  if(s.rect){
   const [x,y,w,h]=s.rect
   return own(own(C.square([w,h])).translate([x,y]))
  }
  const [x,y,u,v,r]=s.bar
  return own(C.hull([disk(x,y,r),disk(u,v,r)]))
 }
 const union=parts=>own(C.union(parts))
 const trim=(p,q)=>own(p.intersect(q))
 const cut=(p,q)=>q?own(p.subtract(q)):p
 function build(){
  const box=own(C.square([g.w,g.h]))
  const holes=g.voids.length?union(g.voids.map(shape)):null
  const pads=trim(union(Object.values(g.pads).map(shape)),box)
  const fixedArea=cut(pads,holes).area()
  const domain=g.domain.length?trim(union([...g.domain.map(shape),pads]),box):box
  const allowed=cut(domain,holes)
  const free=allowed.area()-fixedArea
  if(!(fixedArea>0&&free>0))throw Error('Web design · No free area or no mounting pads.')
  const target=g.fraction*free
  const radius=g.radius
  function section(lines,scale){
   const spans=[]
   for(const line of lines){
    let prev
    for(let i=0;i<line.length;i++){
     const [x,y,r]=line[i]
     const taper=1+.14*Math.abs(2*i/(line.length-1)-1)**3
     const part=disk(x,y,Math.max(g.minimum/2,r*scale)*taper,24)
     if(prev)spans.push(own(C.hull([prev,part])))
     prev=part
    }
   }
   let web=union(spans)
   // Reflect the geometry too, since raster thinning can break a tie one
   // pixel off the mirror axis even for perfectly symmetric input.
   for(const x of g.symmetry){
    const normal=x==='x'?[1,0]:[0,1],shift=x==='x'?[g.w,0]:[0,g.h]
    web=union([web,own(own(web.mirror(normal)).translate(shift))])
   }
   web=union([pads,trim(web,domain)])
   if(radius>0)web=own(own(web.offset(radius,'Round',2,48)).offset(-radius,'Round',2,48))
   // Simplify before the last clip so bores and planar interfaces cannot move.
   web=own(web.simplify(Math.min(.025,g.minimum/100)))
   return trim(union([web,pads]),allowed)
  }
  // Search on the actual post-fillet area. A minimum rib width or an
  // excluded region may prevent attaining the target; return the measured area.
  for(const threshold of [.5,.35,.2]){
   const mark=owned.length
   const lines=ribs.trace(g,density,threshold)
   if(!lines.length)continue
   if(lines.reduce((s,l)=>s+l.length,0)>2400)throw Error('Web design · Too many branches. Increase the rib width or grid pitch.')
   let low=0,high=4
   for(let pass=0;pass<11;pass++){
    const scale=(low+high)/2,profile=section(lines,scale)
    if(profile.area()-fixedArea>target)high=scale
    else low=scale
    release(mark)
   }
   const profile=section(lines,(low+high)/2)
   const solid=own(profile.extrude(g.thickness))
   if(solid.status()==='NoError'&&solid.numTri()>0&&solid.numTri()<=120000){
    const mesh=solid.getMesh64()
    const triples=a=>Array.from({length:a.length/3},(_,i)=>[a[3*i],a[3*i+1],a[3*i+2]])
    const surface={vertices:triples(mesh.vertProperties),faces:triples(mesh.triVerts),name:'Optimized web',flatCaps:true}
    const report=audit.check(surface)
    if(report.ok&&report.components===1){
     const test=intersections.check(surface)
     if(test.complete&&!test.pairs){
      const fraction=(report.volume/g.thickness-fixedArea)/free
      const centres=Array.from({length:g.n},(_,i)=>[(i%g.nx+.5)*g.dx,(Math.floor(i/g.nx)+.5)*g.dy])
      const check=optimizer.recheck(g,profile.windingNumber(centres))
      return {surface,fraction,volume:report.volume,threshold,ribs:lines.length,check}
     }
    }
   }
   release(mark)
  }
  throw Error('Web design · Could not join all pads into a valid solid. Increase the fraction or rib width, refine the grid, or move the cutouts.')
 }
 try{return build()}finally{release(0)}
}
globalThis.WebProfile={reconstruct}
if(node)module.exports=globalThis.WebProfile
})()
