;(()=>{
'use strict'
function validate({fluid:n,time,x,v,rho,pressure}){
 function field(a,size){
  if(a?.length!==size)return false
  for(let i=0;i<size;i++)if(!Number.isFinite(a[i]))return false
  return true
 }
 if(!Number.isInteger(n)||n<1||!Number.isFinite(time)||!field(x,3*n)||!field(v,3*n)||
    !field(rho,n)||(pressure!=null&&!field(pressure,n)))throw Error('Invalid fluid snapshot')
}
function fluidCSV(snapshot){
 validate(snapshot)
 const {fluid:n,time,x,v,rho,pressure}=snapshot
 const rows=['particle,time_s,x_m,y_m,z_m,vx_m_s,vy_m_s,vz_m_s,density_kg_m3'+(pressure==null?'':',pressure_Pa')]
 for(let i=0;i<n;i++){
  const j=3*i,row=[i,time,x[j],x[j+1],x[j+2],v[j],v[j+1],v[j+2],rho[i]]
  if(pressure!=null)row.push(pressure[i])
  rows.push(row.join(','))
 }
 return rows.join('\n')+'\n'
}
function fluidVTU(snapshot){
 validate(snapshot)
 const {fluid:n,time,x,v,rho,pressure}=snapshot
 const array=(name,a,k=1,type='Float64')=>
  `<DataArray type="${type}" Name="${name}" NumberOfComponents="${k}" format="ascii">${a.join(' ')}</DataArray>`
 // One VTK_VERTEX per particle keeps isolated points visible as cells.
 const ids=Array.from({length:n},(_,i)=>i)
 return `<?xml version="1.0"?>
<VTKFile type="UnstructuredGrid" version="0.1" byte_order="LittleEndian">
<UnstructuredGrid>
<FieldData><DataArray type="Float64" Name="TimeValue" NumberOfTuples="1" format="ascii">${time}</DataArray></FieldData>
<Piece NumberOfPoints="${n}" NumberOfCells="${n}">
<PointData Scalars="density_kg_m3" Vectors="velocity_m_s">
${array('density_kg_m3',rho)}
${array('velocity_m_s',v,3)}
${pressure==null?'':array('pressure_Pa',pressure)}
</PointData>
<Points>${array('positions_m',x,3)}</Points>
<Cells>
${array('connectivity',ids,1,'Int32')}
${array('offsets',ids.map(i=>i+1),1,'Int32')}
${array('types',new Uint8Array(n).fill(1),1,'UInt8')}
</Cells>
</Piece>
</UnstructuredGrid>
</VTKFile>\n`
}
if(typeof module!=='undefined')module.exports={fluidCSV,fluidVTU}
else Object.assign(globalThis,{fluidCSV,fluidVTU})
})()
