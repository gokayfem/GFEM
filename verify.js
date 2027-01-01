'use strict'
const fs=require('node:fs'),{spawnSync}=require('node:child_process')
const tests=['check-mechanics.js',...fs.readdirSync(__dirname).filter(n=>/^test-.*\.js$/.test(n)).sort()]
for(const file of tests){
 if(file==='test-cli.js'&&process.argv.includes('--wasm-only'))continue
 console.log('\n'+file)
 const r=spawnSync(process.execPath,[file],{cwd:__dirname,stdio:'inherit'})
 if(r.error)throw r.error
 if(r.status!==0)process.exit(1)
}
console.log('\nVerification passed')
