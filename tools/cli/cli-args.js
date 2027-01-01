// Shared argument, output and exit-code handling for the command-line tools.
'use strict'
const fs=require('node:fs')
const path=require('node:path')
const MISSED=2

// --native is accepted anywhere. Negative numbers remain positional.
function parse(argv,usage,{min=1,max=min,native=false}={}){
 const args=[]
 let useNative=false
 for(const arg of argv){
  if(native&&arg==='--native'&&!useNative)useNative=true
  else if(arg.startsWith('--'))throw Error('Unexpected option '+arg+'\n'+usage)
  else if(arg==='')throw Error(usage)
  else args.push(arg)
 }
 if(args.length<min||args.length>max)throw Error(usage)
 return {args,native:useNative}
}

function studyId(token){
 if(!/^[1-9][0-9]*$/.test(token)||!Number.isSafeInteger(Number(token)))throw Error('Invalid study ID: '+token)
 return Number(token)
}

function decimal(token){
 return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(token)?Number(token):NaN
}

function input(file,limit=32*1024*1024,message='Use a project file up to 32 MiB.'){
 const stat=fs.statSync(file)
 if(!stat.isFile()||stat.size>limit)throw Error(message)
 return fs.readFileSync(file)
}

// Fail before solving. Writers still create exclusively to cover later races.
function newOutput(file){
 if(fs.lstatSync(file,{throwIfNoEntry:false}))throw Object.assign(Error('EEXIST: Output already exists: '+file),{code:'EEXIST'})
 const parent=path.dirname(file)
 if(!fs.statSync(parent,{throwIfNoEntry:false})?.isDirectory())
  throw Object.assign(Error('ENOENT: Output directory does not exist: '+parent),{code:'ENOENT'})
 fs.accessSync(parent,fs.constants.W_OK)
}

function writeNew(file,data){
 const fd=fs.openSync(file,'wx')
 try{
  try{fs.writeFileSync(fd,data)}finally{fs.closeSync(fd)}
 }catch(error){
  try{fs.unlinkSync(file)}catch{}
  throw error
 }
}

function missed(message='Study did not converge.'){
 return Object.assign(Error(message),{exitCode:MISSED})
}

// Exit 0 on success or help, 2 when a convergence target is missed, 1 on other errors.
function run(usage,main,argv=process.argv.slice(2)){
 if(argv.includes('--help')||argv.includes('-h')){
  console.log(usage+'\nExit codes: 0 success, 1 error, 2 convergence target missed.')
  return
 }
 try{main(argv)}
 catch(error){
  console.error(error?.message??String(error))
  process.exitCode=error?.exitCode===MISSED?MISSED:1
 }
}

module.exports={MISSED,parse,studyId,decimal,input,newOutput,writeNew,missed,run}
