'use strict'
const assert=require('node:assert/strict')

module.exports=async function(page){
 const rels=`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="r1" Target="/3D/test.model" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
 </Relationships>`
 const triangle=`<object id="1"><mesh><vertices>
  <vertex x="0" y="0" z="0"/><vertex x="1" y="0" z="0"/><vertex x="0" y="1" z="0"/>
 </vertices><triangles><triangle v1="0" v2="1" v3="2"/></triangles></mesh></object>`
 const model=(unit='',resources=triangle,build='<item objectid="1"/>')=>
  `<model xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" ${unit}>
   <resources>${resources}</resources><build>${build}</build></model>`
 const read=(xml,links=rels)=>page.evaluate(async ({xml,links})=>{
  const encoder=new TextEncoder()
  return Print3MF.read(PrintZip.pack({
   '_rels/.rels':encoder.encode(links),'3D/test.model':encoder.encode(xml)
  }))
 },{xml,links})

 for(const [unit,scale] of Object.entries({micron:.001,millimeter:1,centimeter:10,inch:25.4,foot:304.8,meter:1000})){
  const mesh=await read(model(`unit="${unit}"`))
  assert.deepEqual(mesh.vertices,[[0,0,0],[scale,0,0],[0,scale,0]],unit)
 }
 await assert.rejects(read(model('unit="yard"')),/unsupported unit/)

 // Translate before reflecting. Reuse the nested group with a second reflection
 // to check both winding parity and the vertex offset of the second instance.
 const groups=`<object id="2"><components>
  <component objectid="1" transform="1 0 0 0 1 0 0 0 1 2 0 0"/>
 </components></object>
 <object id="3"><components>
  <component objectid="2" transform="-1 0 0 0 1 0 0 0 1 6 0 0"/>
 </components></object>`
 const items=`<item objectid="3"/><item objectid="3" transform="-1 0 0 0 1 0 0 0 1 10 0 0"/>`
 const assembly=await read(model('unit="centimeter"',triangle+groups,items))
 assert.deepEqual(assembly.vertices,[[40,0,0],[30,0,0],[40,10,0],[60,0,0],[70,0,0],[60,10,0]])
 assert.deepEqual(assembly.faces,[[0,2,1],[3,4,5]])
 await assert.rejects(read(model('',groups.replace('objectid="1"','objectid="3"'),items)),/cyclic component reference/)
 for(const index of ['-1','1','1.5','3']){
  await assert.rejects(read(model().replace('v3="2"',`v3="${index}"`)),/invalid triangle indices/,index)
 }

 const dtd='<!DOCTYPE model [<!ENTITY test "value">]>'
 await assert.rejects(read(dtd+model()),/DTD and entity/)
 await assert.rejects(read(model(),'<!DOCTYPE Relationships>'+rels),/DTD and entity/)
 await assert.rejects(read(model(),rels.replace('Target=', 'TargetMode="External" Target=')),/internal model relationship/)
 await assert.rejects(read(model(),rels.replace('/3D/','/../3D/')),/missing model part/)
 await assert.rejects(read(model().replace('<item ', '<item xmlns:p="urn:test" p:path="/other.model" ')),/external object references/)
 await assert.rejects(read(model('requiredextensions="p" xmlns:p="urn:test"')),/required extensions/)
 await assert.rejects(read(model().replace('</resources>','')),/invalid model XML/)
}
