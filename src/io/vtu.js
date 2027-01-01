// VTK XML, Hexahedron type 12. Stresses are not smoothed onto nodes.
function toVTU(s){
 const {H,X,material}=s.m,n=H.length
 const arr=(key,a,k=1,t="Float64")=>'<DataArray type="'+t+'" Name="'+key+'" NumberOfComponents="'+k+'" format="ascii">'+a.join(' ')+'</DataArray>'
 const list=f=>Array.from({length:n},(_,i)=>f(i))
 return '<?xml version="1.0"?><VTKFile type="UnstructuredGrid" version="0.1" byte_order="LittleEndian"><UnstructuredGrid><Piece NumberOfPoints="'+X.length+'" NumberOfCells="'+n+'">'+
 '<Points>'+arr('positions_mm',X.flat(),3)+'</Points><Cells>'+arr('connectivity',H.flatMap(h=>[0,1,3,2,4,5,7,6].map(j=>h[j])),1,'Int32')+
 arr('offsets',list(i=>8*(i+1)),1,'Int32')+arr('types',list(()=>12),1,'UInt8')+'</Cells><PointData Vectors="displacement_mm">'+arr('displacement_mm',s.U.flat(),3)+arr('reaction_N',s.R.flat(),3)+arr('applied_N',s.f.flat(),3)+
 (s.joint?arr('joint_area_mm2',s.areas)+(s.joint.some((v,i)=>i%7===0&&v===2)?arr('pin_pressure_MPa',s.pressure):''):'')+
 (s.V?arr('velocity_mm_s',s.V.flat(),3)+arr('acceleration_mm_s2',s.A.flat(),3):'')+'</PointData><CellData Scalars="vm_max_gp_MPa">'+
 arr('vm_max_gp_MPa',list(i=>Math.max(...s.vm.slice(i*8,i*8+8))))+arr('E_MPa',material.map(p=>p[0]))+
 (s.samples?['xx','yy','zz','xy','yz','xz'].map((k,j)=>arr('sigma_'+k+'_gp_MPa',list(i=>Array.from({length:8},(_,q)=>s.samples[64*i+8*q+j])).flat(),8)).join(''):'')+
 '</CellData></Piece></UnstructuredGrid></VTKFile>'
}
if(typeof module!=='undefined')module.exports=toVTU


