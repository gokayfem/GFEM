// Scalar quantities only. Use a decimal point, never commas or digit grouping.
// Unit symbols are case sensitive. The first symbol is the family's base unit.
;(()=>{
'use strict'
const inch=25.4,foot=304.8,lb=0.45359237,gravity=9.80665
const lbf=lb*gravity,psi=lbf/inch**2
const btu=4186.8*lb/1.8 // International Table Btu in joules
const torque={
 'N·mm':1,'N·m':1000,'kN·mm':1000,'kN·m':1e6,
 'lbf·in':lbf*inch,'lbf·ft':lbf*foot,'kip·in':1000*lbf*inch,'kip·ft':1000*lbf*foot
}
const torqueAliases={Nmm:'N·mm',Nm:'N·m',kNm:'kN·m','in·lbf':'lbf·in','ft·lbf':'lbf·ft'}
const temperatures={'°C':1,K:1,'°F':5/9}
const absoluteZero={'°C':-273.15,K:0,'°F':-459.67}
const degrees={C:'°C',F:'°F',degC:'°C',degF:'°F'}
const families={},tables=new Map()
function symbol(name){
 if(typeof name!=='string')throw TypeError('Expected a unit symbol.')
 return name.trim().replace(/\s*([*·⋅/])\s*/g,(_,op)=>op==='/'?'/':'·')
  .replace(/\^?2/g,'²').replace(/\^?3/g,'³')
}
function family(key,label,scales,aliases={},origins={}){
 const table=new Map()
 for(const [unit,scale] of Object.entries(scales))
  table.set(symbol(unit),{unit,scale,origin:origins[unit]??0})
 for(const [alias,unit] of Object.entries(aliases))table.set(symbol(alias),table.get(symbol(unit)))
 tables.set(key,table)
 families[key]=Object.freeze({label,units:Object.freeze(Object.keys(scales))})
}
family('length','Length',{mm:1,cm:10,m:1000,km:1e6,'µm':.001,nm:1e-6,in:inch,ft:foot,yd:914.4,mil:.0254},
 {um:'µm','μm':'µm',inch:'in',inches:'in','"':'in',feet:'ft',foot:'ft',"'":'ft'})
family('force','Force',{N:1,mN:.001,kN:1000,MN:1e6,lbf,kip:1000*lbf,kgf:gravity},{kips:'kip'})
family('stress','Stress / pressure',{MPa:1,Pa:1e-6,kPa:.001,GPa:1000,'N/mm²':1,bar:.1,psi,ksi:1000*psi},
 {'N/m²':'Pa','kN/m²':'kPa','kN/mm²':'GPa','lbf/in²':'psi','kip/in²':'ksi'})
family('moment','Moment',torque,torqueAliases)
family('energy','Energy',{...torque,mJ:1,J:1000,kJ:1e6,MJ:1e9,Wh:3.6e6,kWh:3.6e9,Btu:1000*btu},torqueAliases)
family('density','Density',{'t/mm³':1,'kg/m³':1e-12,'g/cm³':1e-9,'kg/mm³':.001,
 'lb/in³':lb/1000/inch**3,'lb/ft³':lb/1000/foot**3},{'lbm/in³':'lb/in³','lbm/ft³':'lb/ft³'})
family('area','Area',{'mm²':1,'cm²':100,'m²':1e6,'in²':inch**2,'ft²':foot**2})
family('volume','Volume',{'mm³':1,'cm³':1000,'m³':1e9,L:1e6,'in³':inch**3,'ft³':foot**3},{mL:'cm³',cc:'cm³'})
family('angle','Angle',{rad:1,'°':Math.PI/180,rev:2*Math.PI},{deg:'°',degree:'°',degrees:'°'})
family('temperature','Temperature',temperatures,degrees,{K:273.15,'°F':32})
family('deltaTemperature','Temperature difference',{K:1,'°C':1,'°F':5/9},degrees)
family('time','Time',{s:1,ms:.001,'µs':1e-6,min:60,h:3600},{us:'µs','μs':'µs',sec:'s',hr:'h'})
family('speed','Speed',{'mm/s':1,'m/s':1000,'km/h':1e6/3600,'in/s':inch,'ft/s':foot,mph:447.04})
family('acceleration','Acceleration',{'mm/s²':1,'m/s²':1000,'in/s²':inch,'ft/s²':foot,g:gravity*1000})
family('mass','Mass',{t:1,kg:.001,g:1e-6,lb:lb/1000,oz:lb/16000},{lbm:'lb',lbs:'lb',tonne:'t'})
family('frequency','Frequency',{Hz:1,kHz:1000,MHz:1e6,rpm:1/60,'rad/s':1/(2*Math.PI)},{'1/s':'Hz','rev/min':'rpm'})
family('stiffness','Stiffness',{'N/mm':1,'N/m':.001,'kN/m':1,'kN/mm':1000,'lbf/in':lbf/inch,'kip/in':1000*lbf/inch})
family('power','Power',{W:1,mW:.001,kW:1000,MW:1e6,'Btu/h':btu/3600,hp:550*lbf*foot/1000},{'J/s':'W'})
family('heatFlux','Heat flux',{'W/m²':1,'kW/m²':1000,'W/mm²':1e6,'Btu/(h·ft²)':btu/3600/(foot/1000)**2})
family('conductivity','Thermal conductivity',{'W/(m·K)':1,'W/(mm·K)':1000,'Btu/(h·ft·°F)':btu/3600/(foot/1000)*1.8},
 {'W/m/K':'W/(m·K)','W/mm/K':'W/(mm·K)','W/(m·°C)':'W/(m·K)'})
family('specificHeat','Specific heat',{'J/(kg·K)':1,'kJ/(kg·K)':1000,'J/(g·K)':1000,'Btu/(lb·°F)':4186.8},
 {'J/kg/K':'J/(kg·K)','kJ/kg/K':'kJ/(kg·K)','J/(kg·°C)':'J/(kg·K)'})

function lookup(kind,name){
 const table=tables.get(kind)
 if(!table)throw RangeError('Unknown quantity family.')
 const unit=table.get(symbol(name))
 if(!unit)throw RangeError('Unknown unit for '+families[kind].label+': '+name)
 return unit
}
function convert(value,kind,from,to){
 if(!Number.isFinite(value))throw TypeError('Expected a finite number.')
 const a=lookup(kind,from),b=lookup(kind,to)
 if(a===b)return value
 // Keep the physical limit exact. Rounding to -273.15000000000003 °C
 // would fail the thermal solver's lower bound.
 if(kind==='temperature'&&value===absoluteZero[a.unit])return absoluteZero[b.unit]
 const shifted=value-a.origin
 const scaled=shifted*(a.scale/b.scale)
 const result=scaled+b.origin
 if(!Number.isFinite(result))throw RangeError('Unit conversion overflow.')
 if(shifted!==0&&scaled===0)throw RangeError('Unit conversion underflow.')
 return result
}
function read(text,kind,defaultUnit){
 if(typeof text!=='string')throw TypeError('Expected quantity text.')
 const input=text.trim()
 if(input.includes(','))throw SyntaxError('Use a decimal point and no grouping separators.')
 const match=/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:[eE][+-]?\d+)?/.exec(input)
 if(!match)throw SyntaxError('Enter a decimal number with an optional unit.')
 const value=Number(match[0])
 if(!Number.isFinite(value))throw RangeError('Number overflow.')
 if(value===0&&/[1-9]/.test(match[1].split(/[eE]/)[0]))throw RangeError('Number underflow.')
 lookup(kind,defaultUnit)
 const suffix=input.slice(match[0].length).trim()
 return {value,unit:lookup(kind,suffix||defaultUnit).unit,explicit:!!suffix}
}
function parse(text,kind,defaultUnit,to=defaultUnit){
 const {value,unit}=read(text,kind,defaultUnit)
 return convert(value,kind,unit,to)
}
const api=Object.freeze({families:Object.freeze(families),convert,read,parse})
if(typeof module!=='undefined'&&module.exports)module.exports=api
else globalThis.GFEMQuantity=api
})()
