globalThis.showPinStudy=function(out,make){
 const rows=globalThis.localStudy
 if(!rows?.length)return
 const box=make(out,'details')
 make(box,'summary','Built-in benchmark · pin mesh study','ecap').style.cursor='pointer'
 make(box,'small','Stored runs exclude your edits. Steel Tet10 lug, rigid frictionless pin, 0.10 mm clearance and 0.12 mm downward base travel at final load.')
 const table=make(box,'table')
 table.style.cssText='width:100%;font-size:12px;font-variant-numeric:tabular-nums;border-spacing:0'
 function row(tag,values){
  const tr=make(table,'tr')
  for(const value of values)
   make(tr,tag,value).style.cssText='text-align:right;padding:3px 6px;border-bottom:1px solid #dce4ed;white-space:pre-line'
 }
 row('th',['Crown\nmm','Bulk\nmm','Pin Z\nkN','Strip\nMPa','Peak\nMPa'])
 for(const r of rows){
  const counts=[r.crown_target_mm,r.bulk_cap_mm]
  if(r.status==='solved')
   row('td',[...counts,(r.contact_z_N/1000).toFixed(3),r.crown_strip_mean_MPa.toFixed(2),r.peak_sample_MPa.toFixed(0)])
  else{
   row('td',[...counts,r.status])
   table.rows[table.rows.length-1].cells[2].colSpan=3
  }
 }
 make(box,'small','Crown and bulk give local and global size targets. Strip is mean pressure over a 6 × 18 mm crown strip. Peak is the highest sample and remains mesh sensitive.')
}
