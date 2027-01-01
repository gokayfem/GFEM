'use strict'
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const {kind,check}=require('../../src/materials/catalog-core')
const read=require('../../src/io/csv-cards')
const file='batches.csv'
const base='name,source,E_MPa,nu,rho_kg_m3'
const all=base+',alpha_ppm_K,k_W_m_K,cp_J_kg_K,note'
const valid='Coupon,Lab,210000,.3,7850'
const input='\uFEFF'+all+'\r\n'+
 '"Glass, A","Lab ""R"", 2026",7e4,-.05,2700,-2,+1.2,9E+2,"two\r\nlines, ""quoted"""\r\n\r\n'+
 valid+',,,,'
const cards=read(input,file)
assert.equal(cards.length,2)
assert.deepEqual(cards[0],{origin:'Personal',group:'Imported',name:'Glass, A',source:'Lab "R", 2026',
 props:{E:70000,nu:-.05,rho:2.7e-9,alpha:-2,k:1.2,cp:900},note:'two\nlines, "quoted"'})
assert.equal(kind(check(cards[0])),'Thermoelastic')
assert.equal(kind(check(cards[1])),'Elastic')
assert.deepEqual(cards[1].props,{E:210000,nu:.3,rho:7.85e-9})
assert(cards[1].note.includes(file))
assert.deepEqual(read(base+'\n'+valid+'\n',file),[cards[1]])
assert.deepEqual(read('source,alpha_ppm_K,name,rho_kg_m3,nu,E_MPa\rLab,0, A ,1000,0,1.')[0].props,
 {E:1,nu:0,rho:1e-9,alpha:0})
const browser={}
runInNewContext(readFileSync(require.resolve('../../src/io/csv-cards'),'utf8'),browser)
assert.equal(JSON.stringify(browser.readCSVcards(input,file)),JSON.stringify(cards))
const bad=(s,re)=>assert.throws(()=>read(s,file),re)
bad('',/text CSV/)
bad(base,/No materials/)
bad(base+'\n'+valid+'\0',/text CSV/)
for(const wrong of ['E_GPa','rho_t_mm3','alpha_per_K','k','cp_J_g_K','temperature','__proto__'])
 bad(all.replace('E_MPa',wrong),/Unknown column or unit/)
bad(base+',name',/Duplicate column/)
bad(base.replace('source,',''),/Missing column source/)
bad(base+'\n'+valid+'\ncoupon,Other,1,0,1',/line 3.*Duplicate material/)
bad(base+'\n'+valid+',',/columns/)
bad(base+'\nA,Lab,1,0',/columns/)
bad(base+'\n,,,,',/Missing value/)
bad(base+'\nX,  ,1,.2,1',/Missing value for source/)
bad(base+'\n"unterminated,Lab,1,.2,1',/Unclosed quote/)
bad(base+'\n"A"x,Lab,1,.2,1',/after closing quote/)
bad(base+'\nA",Lab,1,.2,1',/Unexpected quote/)
bad(input+'\ninvalid',/line 6.*columns/)
bad(base+'\n'+'X'.repeat(4001)+',Lab,1,.2,1',/4,000/)
for(const s of ['0','-1','NaN','Infinity','1e309','1e-400','1 MPa','1/2','0x1','"2,500"','=1+2',''])
 bad(base+'\nA,S,'+s+',0,1000',/E_MPa/)
for(const s of ['-1','.5','1'])bad(base+'\nA,S,1,'+s+',1000',/nu/)
for(const s of ['0','-2','1e-315'])bad(base+'\nA,S,1,0,'+s,/rho_kg_m3/)
for(const key of ['cp_J_kg_K','k_W_m_K'])bad(base+','+key+'\n'+valid+',0',/Invalid/)
console.log('CSV cards passed browser and Node parsing, unit conversion, quoting, validation and rejection cases.')
