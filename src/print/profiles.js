// Illustrative FFF dimensions in mm and filament densities in g/cm³.
;(()=>{
'use strict'
const printers=[
 {name:'Standard FFF',bed:[220,220,250],nozzle:0.4,layer:0.2},
 {name:'Compact FFF',bed:[180,180,180],nozzle:0.4,layer:0.16},
 {name:'Large FFF',bed:[300,300,350],nozzle:0.6,layer:0.3}
]
const materials=[
 {name:'PLA',density:1.24},
 {name:'PETG',density:1.27},
 {name:'ABS',density:1.04},
 {name:'ASA',density:1.07},
 {name:'TPU',density:1.2},
 {name:'PA',density:1.14},
 {name:'PC',density:1.2}
]
function estimate({volume,area,nozzle,layer,walls,fill,density}){
 if(![volume,area,nozzle,layer,walls,fill,density].every(Number.isFinite))
  throw RangeError('Estimate inputs must be finite numbers.')
 if(volume<0||area<0||nozzle<=0||layer<=0||density<=0)
  throw RangeError('Use nonnegative geometry and positive nozzle diameter, layer height and density.')
 if(!Number.isSafeInteger(walls)||walls<0||fill<0||fill>100)
  throw RangeError('Use a whole number of walls ≥ 0 and infill from 0 to 100%.')
 // With no face orientations, assume a third of the surface is horizontal.
 // Use the wall count for skin layers too. Cap overlapping shells at solid.
 const thickness=walls*((2*nozzle+layer)/3)
 const shell=Math.min(volume,area*thickness)
 const used=shell+(volume-shell)*(fill/100)
 const grams=used/1000*density,solidGrams=volume/1000*density
 const metres=used/(Math.PI*(1.75/2)**2)/1000
 if(![thickness,grams,solidGrams,metres].every(Number.isFinite))
  throw RangeError('Estimate exceeds numeric limits.')
 const warnings=['Approximate shell and infill, assuming 1.75 mm filament. Excludes supports, adhesion aids and waste.']
 if(!area||!volume)warnings.push('Check the mesh for missing area or enclosed volume.')
 else if(shell===volume)warnings.push('Estimated shells fill the entire part.')
 if(layer>=nozzle)warnings.push('Layer height reaches or exceeds nozzle diameter.')
 return {grams,metres,solidGrams,warning:warnings.join(' ')}
}
globalThis.PrintProfiles={printers,materials,estimate}
if(typeof module!=='undefined'&&module.exports)module.exports=globalThis.PrintProfiles
})()
