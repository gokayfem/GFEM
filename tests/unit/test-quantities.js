'use strict'
const assert=require('node:assert/strict')
const {families,parse,convert,read}=require('../../src/materials/quantities')
const near=(actual,expected)=>assert(Math.abs(actual-expected)<=2e-12*Math.abs(expected),actual+' vs '+expected)
const examples=[
 ['length','mm','1 in',25.4],
 ['force','N','1 kip',4448.2216152605],
 ['stress','MPa','1 ksi',6.89475729316836],
 ['moment','N·mm','2 N*m',2000],
 ['energy','N·mm','1 lbf·in',112.9848290276167],
 ['density','t/mm³','7850 kg/m3',7.85e-9],
 ['area','mm²','1 in^2',645.16],
 ['volume','mm³','1 ft³',28316846.592],
 ['angle','rad','180 deg',Math.PI],
 ['temperature','°C','32 F',0],
 ['deltaTemperature','K','18°F',10],
 ['time','s','1 h',3600],
 ['speed','mm/s','1 mph',447.04],
 ['acceleration','mm/s²','1 g',9806.65],
 ['mass','t','1 lb',.00045359237],
 ['frequency','Hz','120 rpm',2],
 ['stiffness','N/mm','1 lbf/in',.175126835246476],
 ['power','W','1 hp',745.69987158227],
 ['heatFlux','W/m²','1 Btu/(h*ft^2)',3.154590745063],
 ['conductivity','W/(m·K)','1 Btu/(h·ft·°F)',1.73073466637],
 ['specificHeat','J/(kg·K)','1 Btu/(lb·°F)',4186.8]
]
assert.equal(Object.keys(families).length,examples.length)
for(const [kind,base,input,expected] of examples){
 const {units,label}=families[kind]
 assert(label)
 assert.equal(units[0],base)
 near(parse(input,kind,base),expected)
 for(const from of units)for(const to of units){
  const v=convert(-21.75,kind,from,to)
  assert.equal(parse('-21.75 '+from,kind,base,to),v)
  near(convert(v,kind,to,from),-21.75)
 }
}
// Independent benchmarks complement round trips, which cannot catch a
// consistently wrong scale. US conventions follow NIST SP 811, Appendix B.8.
for(const [kind,input,target,value] of [
 ['length','1000 mil','in',1],['length','1 yd','m',.9144],['length','1 km','nm',1e12],
 ['length','1 μm','mm',.001],['force','1 kgf','N',9.80665],['force','1 MN','mN',1e9],
 ['stress','1 kN/mm2','MPa',1000],['stress','1 bar','kPa',100],['stress','1 kip/in^2','psi',1000],
 ['moment','1 kip·ft','N·m',1355.8179483314],['moment','1 kip*in','kN·mm',112.98482902762],
 ['moment','1 kN·m','Nmm',1e6],['energy','1 ft*lbf','J',1.3558179483314],
 ['energy','1 kWh','MJ',3.6],['energy','1 Wh','mJ',3600000],['energy','1 Btu','J',1055.05585262],
 ['density','1 lbm/ft3','kg/m³',16.01846337396],['density','1 g/cm³','kg/m³',1000],
 ['density','1 kg/mm³','kg/m³',1e9],['area','1 ft²','m²',.09290304],
 ['volume','1 L','cc',1000],['volume','1 in³','mL',16.387064],['volume','1 m³','L',1000],
 ['angle','1 rev','°',360],['time','1 min','ms',60000],['time','1 us','s',1e-6],
 ['speed','36 km/h','m/s',10],['speed','1 ft/s','in/s',12],
 ['acceleration','1 ft/s^2','m/s²',.3048],['acceleration','1 in/s2','mm/s²',25.4],
 ['mass','1 oz','g',28.349523125],['mass','1 tonne','kg',1000],
 ['frequency','1 rad/s','Hz',.159154943091895],['frequency','1 MHz','kHz',1000],
 ['stiffness','1 kip/in','kN/m',175.126835246476],['stiffness','1 kN/mm','N/m',1e6],
 ['power','1 Btu/h','W',.29307107017222],['power','1 MW','mW',1e9],
 ['heatFlux','1 W/mm²','kW/m²',1000],['conductivity','1 W/mm/K','W/(m·K)',1000],
 ['specificHeat','1 J/(g*K)','J/kg/K',1000],['specificHeat','1 kJ/kg/K','J/(kg·K)',1000]
])near(parse(input,kind,target),value)
assert.deepEqual(read('1.25 um','length','m'),{value:1.25,unit:'µm',explicit:true})
assert.deepEqual(read('-.2e3','stress','N/m²'),{value:-200,unit:'Pa',explicit:false})
assert.deepEqual(read('12 1/s','frequency','Hz'),{value:12,unit:'Hz',explicit:true})
near(parse('1 lb/in³','density','kg/m³'),27679.904710203)
near(parse('1 psi','stress','Pa'),6894.757293168)
near(parse('  -.5E+2   ','length','ft','m'),-15.24)
near(parse('+2.e-1 kN * m','moment','N·mm','N·m'),200)
near(parse('0 C','temperature','K'),273.15)
near(parse('212°F','temperature','°C'),100)
near(parse('273.15 K','temperature','°F'),32)
assert.equal(parse('-459.67 °F','temperature','K'),0)
assert.equal(parse('-459.67 F','temperature','°C'),-273.15)
assert.equal(parse('0 K','temperature','°F'),-459.67)
near(parse('100 C','deltaTemperature','°F'),180)
near(parse('0e9999','length','mm'),0)
assert.equal(convert(Number.MAX_VALUE,'length','m','km'),Number.MAX_VALUE*.001)
for(const input of ['',null,42,{},'1,000','2,5 mm','1 000','e3','1e-','--2','1.2.3','0xff','NaN','Infinity',
 '2 + 1','1/2 in','1 m + 1 mm','1 mm²','1 N','1 MM','1 constructor','1 __proto__','1e309','-1e-999']){
 assert.throws(()=>parse(input,'length','mm'),undefined,String(input))
}
for(const bad of [Infinity,-Infinity,NaN,null,'2',false])assert.throws(()=>convert(bad,'length','mm','mm'))
assert.throws(()=>convert(1,'__proto__','m','m'))
assert.throws(()=>convert(1,'length','mm','N'))
assert.throws(()=>parse('1 m','length','N','mm'))
assert.throws(()=>parse('1 J','moment','N·mm'))
assert.throws(()=>convert(Number.MAX_VALUE,'length','km','mm'),/overflow/)
assert.throws(()=>convert(Number.MIN_VALUE,'length','mm','km'),/underflow/)
const browser={}
require('node:vm').runInNewContext(require('node:fs').readFileSync(require.resolve('../../src/materials/quantities'),'utf8'),browser)
assert.equal(browser.GFEMQuantity.parse('1 m','length','mm'),1000)
console.log('Quantities passed for '+examples.length+' families.')
