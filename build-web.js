"use strict"
const fs=require('node:fs'),path=require('node:path')
const read=n=>fs.readFileSync(path.join(__dirname,n),'utf8'),w=n=>read('web/'+n)
const tabs=['project','elements','fluids','remesh','motion','coupon','heat','import','points']
const scripts=['bridge.js','model.js','link.js','shaft.js','flange.js','parts.js','gmsh-export.js','recovery.js','case.js','vtu.js','twist.js','newton.js','shapes.js','structural.js','contract.js','advanced-solids.js','load-path.js','hard-contact.js','nonlinear.js','regions.js','remote.js','obstacles.js','mixed.js','interfaces.js','member-mass.js','mass.js','equations.js','transient.js','sparse.js','mg.js','schwarz.js','preconditioned.js','system.js','modes.js','model-check.js','elements.js','stress-refine.js','modal-example.js','element-examples.js','driven-example.js','advanced-examples.js','pin-example.js','contact-examples.js','hertz.js','slider.js','element-export.js','msh.js','imported.js','sph.js','sph-scenes.js','sph-export.js','surface-topology.js','surface-pair.js','surface-project.js','surface-distance.js','element-skin.js','surface-refine.js','surface-extract.js','surface-flip.js','surface-smooth.js','surface.js','surface-io.js','surface-examples.js','mesh-tools.js','thermal-study.js','impact-study.js','modal-mass.js','sparse-modes.js','harmonic-study.js','moving-fluid.js','solid-buckling.js','solid-path.js','arc-study.js','cyclic-solid.js','stability-study.js','fsi-study.js','material-study.js','visco-study.js','convergence-study.js','reactions.js','project-units.js','pressure-map.js','transform-case.js','project.js','case-combination.js','project-remesh.js','transfer-result.js']
const wasm=fs.readFileSync(path.join(__dirname,'gfem.wasm')).toString('base64')
const catalog=require('./catalog-core').load(read)
const credits=['materials/NOTICES.md','materials/ANSYS.md','notices/LGPL-2.0-or-later.txt','notices/LGPL-2.1-or-later.txt','notices/GPL-2.0-only.txt'].map(read).join('\n\n')
const safe=v=>JSON.stringify(v).replace(/</g,'\\u003c')
// Parse embedded examples and material cards only when selected. Keep
// these fixtures out of the engine script copied to each solver worker.
function gfemLazy(obj,key,build){
 Object.defineProperty(obj,key,{enumerable:true,configurable:true,get(){
  const value=build()
  Object.defineProperty(obj,key,{value,writable:true,configurable:true,enumerable:true})
  return value
 }})
}
const fixture=(obj,key,x)=>'gfemLazy('+obj+','+safe(key)+',()=>JSON.parse('+safe(JSON.stringify(x))+'));\n'
const example=name=>JSON.parse(read('examples/'+name+'.json'))
const blocks={
 SPHNOTICE:read('notices/SPlisHSPlasH.txt'),IMNOTICE:read('notices/Instant-Meshes.txt'),
 BLOODLICENSE:read('notices/LICENSE'),
 BASE:w('base.css').replace(/svg/g,'svg:not(.ico)'), SHELL:w('shell.css')+w('secondary.css')+w('bore.css')+w('elements.css')+w('spatial.css')+w('catalog.css')+w('check-ui.css')+w('guide.css')+w('project.css')+w('legacy-desktop.css')+w('workbench.css')+w('project-log.css')+w('commands.css')+w('split.css')+w('subpages.css')+w('material-units.css')+w('measure.css')+w('convert.css')+w('media.css'),
 MITTEXT:w('mit'),
 CAMERA:w('camera.glsl').split('/// Focal')[0],
 CATALOG:w('catalog.html'),
 CONTENT:tabs.map(n=>w(n+'.html')).join('\n'),
 DEMODATA:gfemLazy.toString()+'\nglobalThis.gfemParts={};\n'+
  Object.entries({Lug:'lug',Impact:'impact',Refined:'lug-fine',Tube:'tube'}).map(([k,n])=>fixture('gfemParts',k,example(n))).join('')+
  'globalThis.localStudy='+read('local-study.json')+';\n'+
  fixture('globalThis','denseLug',example('lug-dense')),
 ENGINE:'globalThis.gfemBytes=((s)=>Uint8Array.fromBase64?Uint8Array.fromBase64(s):Uint8Array.from(atob(s),c=>c.charCodeAt(0)))("'+wasm+'");\n'+scripts.map(read).join('\n;\n'),
 CONTROLLER:['globalThis.GFEMSources={}',w('media-sources.js'),w('media-fe.js'),w('media-bars.js'),read('quantities.js'),w('measure.js'),w('subpages.js'),w('icons.js'),w('ribbon.js'),w('controller.js')].join('\n;\n'),
 RENDERER:fixture('globalThis','gfemRotor',example('rotor.gfem'))+'globalThis.studyGuide='+safe(JSON.parse(read('audit/tasks.json')))+';\n'+w('guide.js')+';\n'+fixture('globalThis','materialRecords',catalog)+'globalThis.materialCredits='+safe(credits)+';\n'+
 [read('catalog-core.js'),read('abaqus-reader.js'),read('ansys-reader.js'),read('csv-cards.js'),w('catalog-targets.js'),w('catalog.js')].join('\n;\n')+';\n'+
 'globalThis.localMeshes=[];\n'+JSON.parse(read('local-study.json')).map((q,i)=>fixture('localMeshes',i,example(q.mesh))).join('')+[w('bore.js'),w('parts-ui.js'),w('shell.js'),w('ortho-fit.js'),w('render3.js'),w('cycleplot.js'),w('spatial.js'),w('bushing-panel.js'),w('local-view.js'),w('mode-view.js'),w('history-view.js'),w('analysis-panel.js'),w('contact-view.js'),w('contact-editor.js'),w('equation-editor.js'),read('facet-selection.js'),w('region-editor.js'),w('check-ui.js'),read('bracket-study.js'),w('project-chart.js'),w('project-data.js'),w('project-contact.js'),w('project-actuator.js'),w('project-pressure.js'),w('project-transform.js'),w('case-combination.js'),w('project-geometry.js'),w('project-loads.js'),w('project-log.js'),w('project-support.js'),w('outline.js'),...tabs.map(n=>w(n+'.js')),'const fieldShaders='+safe([w('field.vert.glsl'),w('field.frag.glsl')]),w('field-options.js'),w('field-renderer.js'),w('orientation.js'),w('extrema.js'),w('scope.js'),w('element-view.js'),w('secondary.js'),w('convert.js'),'const gfemMediaUI='+safe(w('media.html'))+',gfemMediaShaders='+safe([w('media.vert.glsl'),w('media.frag.glsl').replace('/*sky*/',w('media-env.glsl')+'\n'+w('media-sky.glsl')).replace('/*pbr*/',w('media-pbr.glsl')),w('media-post.glsl').replace('/*sky*/',w('media-env.glsl')+'\n'+w('media-sky.glsl')).replace('/*liquid*/',w('media-liquid.glsl')),w('media-aa.glsl'),w('media-temporal.glsl')]),'const gfemRock='+safe(['Diffuse','nor_gl'].map(name=>'data:image/jpeg;base64,'+fs.readFileSync(path.join(__dirname,'web',name+'.jpg')).toString('base64'))),'const gfemEnvBytes='+safe(fs.readFileSync(path.join(__dirname,'web','hall.hdr')).toString('base64'))+',gfemTraceGLSL='+safe(w('media-trace.glsl').replace('/*env*/',w('media-env.glsl')).replace('/*sky*/',w('media-sky.glsl'))),...['shot','effects','env','bvh','trace','visibility','temporal','render','bake','topology','glb','export'].map(k=>w('media-'+k+'.js')),w('media.js'),w('commands.js'),w('workbench.js'),w('split.js')].join('\n;\n')
}
let html=w("studio.html").replace(/SPHNOTICE|IMNOTICE|BASE|SHELL|BLOODLICENSE|MITTEXT|CAMERA|CATALOG|CONTENT|DEMODATA|ENGINE|CONTROLLER|RENDERER/g,x=>blocks[x])
fs.writeFileSync(process.argv[2]||path.join(__dirname,'GFEM.html'),html)







