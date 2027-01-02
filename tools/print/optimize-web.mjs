// The same solver, profile fitter and WASM kernels used in Print > Design.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import Module from '../../native/manifold/manifold.mjs'
import design from '../../src/print/web-design.js'
import optimizer from '../../src/print/web-optimize.js'
import profiles from '../../src/print/web-profile.js'
import threeMF from '../../src/print/three-mf.js'

async function run(input,folder){
 if(!input||!folder)throw Error('Usage: node tools/print/optimize-web.mjs Bracket|Rotor|Bridge|brief.json new-directory')
 const examples=design.examples()
 const spec=Object.hasOwn(examples,input)?examples[input]:JSON.parse(readFileSync(input,'utf8'))
 const kernel=await Module({wasmBinary:readFileSync(new URL('../../native/manifold/manifold.wasm',import.meta.url))})
 kernel.setup()
 const solved=optimizer.optimize(spec)
 const {surface,...fit}=profiles.reconstruct(kernel,solved)
 const {vertices,faces:triangles}=surface
 const {nx,ny,layers}=solved.grid
 const report={grid:[nx,ny,layers],target:spec.fraction,complianceHistory:solved.history,
  densityCases:solved.results,...fit}
 const save=(name,data)=>writeFileSync(resolve(folder,name),data,{flag:'wx'})
 const json=(name,data)=>save(name,JSON.stringify(data,null,2)+'\n')
 const bytes=threeMF.write(surface)
 mkdirSync(folder)
 save('web.3mf',bytes)
 json('brief.json',spec)
 json('report.json',report)
 json('geometry.json',{name:surface.name,kind:'mesh',vertices,triangles})
 console.log('Saved '+resolve(folder)+' · '+fit.ribs+' ribs · '+(fit.fraction*100).toFixed(2)+'% free area')
 if(fit.check.warning)console.warn(fit.check.warning)
}
run(...process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1})
