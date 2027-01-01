'use strict'
const assert=require('node:assert/strict')
const read=require('../../src/io/abaqus-reader')
const filename='coupon.inp'
const si=`*Material, name=Coupon
*Density
7850.,
*Elastic, type=ISOTROPIC
2.1D+11,.30,
*Expansion, TYPE=ISO, ZERO=20
1.2e-5
*Conductivity
43.
*Specific Heat
460`
const mm=`*MATERIAL,
** comment in the keyword continuation
 NAME="Coupon"
*elastic
210000, 0.3
*DENSITY, dependencies=0
7.85e-9
*specific   heat
4.6D8
*conductivity, type=ISO
43
*expansion
0.000012,`
const expected={E:210000,nu:.3,rho:7.85e-9,alpha:12,k:43,cp:460}
for(const [units,text] of [['si',si],['mm',mm]]){
 const cards=read(text,units,filename)
 assert.equal(cards.length,1)
 const [c]=cards
 assert.equal(c.name,'Coupon')
 assert.equal(c.source,filename)
 assert.equal(c.origin,'Personal')
 assert.equal(c.group,'Imported')
 assert.deepEqual(c.props,expected)
 assert.match(c.note,/No strengths/)
}
const second=`*Material, name="Alloy, batch 2"
*Density
** comment inside the table
2700
*Elastic
70e9, -0.05
*Expansion
-2e-6`
const deck=`*Heading
Example job
*Node
1, 0., 0., 0.
** MATERIALS
${si}
${second}
*Solid section, elset=S, material=Coupon
,
*Step
*Static
1.,1.
*End Step`
const cards=read('\uFEFF'+deck.replaceAll('\n','\r\n'),'si',filename)
assert.equal(cards.length,2)
assert.equal(cards[1].name,'Alloy, batch 2')
assert.deepEqual(cards[1].props,{E:70000,nu:-.05,rho:2.7e-9,alpha:-2})
assert.throws(()=>read(si,'auto',filename),/units/)
const bad=(input,pattern)=>assert.throws(()=>read(input,'si',filename),pattern)
bad('*Heading\nEmpty',/No \*MATERIAL/)
bad('*Elastic\n1,0',/preceding/)
bad('*Material, name=X\n*Elastic\n1,.2',/DENSITY/)
bad('*Material, name=X\n*Density',/Missing data/)
bad(si+'\n*Material,name=coupon',/Duplicate material/)
bad(si+'\n*Material,name=Incomplete',/Incomplete/)
bad(si+'\n*Density\n10',/Repeated/)
bad(si+'\n*Plastic\n240,0',/PLASTIC/)
bad(si+'\n*Damage Initiation, criterion=DUCTILE',/DAMAGE/)
bad('*Include,input=more.inp\n'+si,/INCLUDE/)
bad(si+'\n*Step\n*Include, input=next.inp',/INCLUDE/)
bad('*Parameter\nE=10\n'+si,/PARAMETER/)
bad(si.replace('2.1D+11','<E>'),/literal/)
bad(si.replace('ISOTROPIC','ENGINEERING CONSTANTS'),/isotropic/)
bad(si.replace('7850.','7850.,20'),/Temperature/)
bad(si.replace('7850.','7850.\n7800.'),/multiple rows/)
bad(si.replace('*Density','*Density, dependencies=1'),/dependencies/)
bad(si.replace('7850.','0'),/positive/)
bad(si.replace('2.1D+11','1e999'),/range/)
bad(si.replace('.30,','.5,'),/Poisson/)
bad(si.replace('460','-460'),/positive/)
bad(si.replace('TYPE=ISO','FIELD=1'),/FIELD/)
bad(si.replace('TYPE=ISO','TYPE=ORTHO'),/ORTHO/)
bad(si.replace('460','1+2'),/literal/)
console.log('Abaqus constant material cards passed SI, mm-tonne, deck boundaries and rejection tests.')
