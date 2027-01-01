// Square through-holes in a 3 mm plate. Stress weighting is illustrative,
// using relative column magnitudes in MPa, without a strength prediction.
;(()=>{
'use strict'
const nx=8,ny=4
function make({pitch=8,wall=1,stress=null}={}){
 if(!Number.isFinite(pitch)||pitch<4||pitch>16)throw RangeError('Lattice pitch must be 4–16 mm')
 if(!Number.isFinite(wall)||wall<.5||wall>2)throw RangeError('Lattice wall must be 0.5–2 mm')
 const samples=stress??[]
 if(!Array.isArray(samples)&&!(ArrayBuffer.isView(samples)&&Number.isInteger(samples.length)))
  throw TypeError('Expected an array of column stresses')
 let peak=0
 for(const value of samples){
  if(!Number.isFinite(value))throw TypeError('Expected finite column stresses in MPa')
  peak=Math.max(peak,Math.abs(value))
 }
 const vertices=[],faces=[]
 // Each bottom vertex is immediately followed by its top counterpart.
 function post(x,y){
  const i=vertices.length
  vertices.push([x,y,0],[x,y,3])
  return i
 }
 function quad(a,b,c,d){
  faces.push([a,b,c],[a,c,d])
 }
 // Share all grid corners. Extend only the perimeter by half a web,
 // giving both the outer frame and the internal webs at least wall mm.
 const coord=(i,n)=>i*pitch+(i===0?0:i===n?wall:wall/2)
 const grid=Array.from({length:nx+1},(_,i)=>
  Array.from({length:ny+1},(_,j)=>post(coord(i,nx),coord(j,ny))))
 for(let i=0;i<nx;i++){
  const index=Math.floor((i+.5)*samples.length/nx)
  const weight=peak?Math.abs(samples[index])/peak:0
  const half=(pitch-wall)*(1-.5*weight)/2
  const x=(i+.5)*pitch+wall/2
  for(let j=0;j<ny;j++){
   const y=(j+.5)*pitch+wall/2
   const outer=[grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]]
   const inner=[post(x-half,y-half),post(x+half,y-half),post(x+half,y+half),post(x-half,y+half)]
   const boundary=[j===0,i===nx-1,j===ny-1,i===0]
   for(let k=0;k<4;k++){
    const next=(k+1)%4
    const a=outer[k],b=outer[next],c=inner[next],d=inner[k]
    quad(a+1,b+1,c+1,d+1)
    quad(d,c,b,a)
    quad(c,d,d+1,c+1)
    if(boundary[k])quad(a,b,b+1,a+1)
   }
  }
 }
 return {name:peak?'Stress-weighted lattice':'Uniform lattice',vertices,faces}
}
globalThis.PrintLattice={make}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintLattice
})()
