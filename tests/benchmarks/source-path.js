'use strict'
const {existsSync}=require('node:fs')
const {resolve,basename}=require('node:path')

// A comparison can point at either a checkout or an older flat bundle.
module.exports=function sourcePath(root,file){
 if(existsSync(resolve(root,'src')))return resolve(root,file)
 return resolve(root,file.startsWith('web/')?'web':'.',basename(file))
}
