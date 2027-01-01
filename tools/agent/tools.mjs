// Shared wire vocabulary. Only review cards inside the workbench can apply edits.
const str=(description,maxLength=160)=>({type:'string',description,minLength:1,maxLength})
const num=description=>({type:'number',description})
const integer=(minimum=0)=>({type:'integer',minimum})
const obj=(properties,required=Object.keys(properties))=>({type:'object',properties,required,additionalProperties:false})
const array=(items,minItems,maxItems)=>({type:'array',items,minItems,maxItems})
const vec=unit=>array(num('Global XYZ component in '+unit),3,3)
const values=array({type:['number','null'],description:'Global displacement in mm. Zero fixes it and null means free.'},3,3)
const group=str('Exact named exterior region in this part. Inspect and resolve first.')
const studyId=integer(1),document=str('Document ID returned by inspect.'),baseRevision=integer()
const name=str('Name for the new record.',100)
const dimensions=keys=>Object.fromEntries(keys.split(' ').map(k=>[k,num(k+' in mm')]))
const divisions={hoop:integer(8),axial:integer(1),radial:integer(1)}
const box={min:vec('mm'),max:vec('mm')}
const geometry={oneOf:[
 obj({kind:{const:'rotor'},...dimensions('diameter depth')}),
 obj({kind:{const:'bore'},name,...dimensions('width height thickness radius'),...divisions},['kind','width','height','thickness','radius','hoop','axial','radial']),
 obj({kind:{const:'pipe'},name,...dimensions('innerRadius outerRadius length'),...divisions},['kind','innerRadius','outerRadius','length','hoop','axial','radial']),
 obj({name,size:num('Mesh spacing in mm'),boxes:array(obj({id:str('Body and material identifier',48),...box}),1,64),
  cuts:array(obj(box),0,64)},['size','boxes'])
]}
// Geometry Generation recipes are independent of Project part.create.
const count=(minimum,maximum)=>({...integer(minimum),maximum})
const coordinate={type:'number',minimum:-1e9,maximum:1e9}
const length={type:'number',exclusiveMinimum:0,maximum:1e9}
const xyz=array(coordinate,3,3),radii=array(length,3,3)
const profile=array(array(coordinate,2,2),3,256)
const points=array(xyz,2,256)
const primitive={center:xyz,segments:count(8,128)}
const sampling={segments:count(1,2048)}
function shape(type,fields){
 return obj({type:{const:type},...fields,...(type==='capsule'?{}:{center:xyz}),
  op:{type:'string',enum:['union','subtract','intersect']},blend:{type:'number',minimum:0,maximum:1e9}},
  ['type',...Object.keys(fields)])
}
const shapes=array({oneOf:[
 shape('capsule',{a:xyz,b:xyz,radius:length}),shape('torus',{radius:length,tube:length}),
 shape('ellipsoid',{radii}),shape('box',{radii})
]},1,64)
function recipe(kind,fields,optional={}){
 return obj({kind:{const:kind},name:str('Geometry name',120),...fields,...optional},['kind',...Object.keys(fields)])
}
const generationRecipe={oneOf:[
 recipe('cylinder',{radius:length,height:length},primitive),
 recipe('sleeve',{radius:length,innerRadius:length,height:length},primitive),
 recipe('sphere',{radius:length},primitive),recipe('ellipsoid',{radii},primitive),
 recipe('extrude',{profile,height:length}),
 recipe('loft',{sections:array(obj({z:coordinate,profile}),2,128)}),
 recipe('revolve',{profile},{segments:count(3,2048)}),
 recipe('bezier',{points:array(xyz,2,64)},sampling),recipe('spline',{points},sampling),
 recipe('sweep',{points,profile},{...sampling,curve:{type:'string',enum:['polyline','bezier','spline']}}),
 recipe('implicit',{shapes},{resolution:count(12,60)}),
 recipe('mesh',{vertices:array(xyz,3,4096),triangles:array(array(count(0,4095),3,3),1,8192)})
]}
const fraction={type:'number',minimum:0,maximum:1}
function modifier(type,fields,required=Object.keys(fields)){
 return obj({type:{const:type},enabled:{type:'boolean'},...fields},['type',...required])
}
const modifiers=array({oneOf:[
 modifier('mirror',{axis:{type:'string',enum:['X','Y','Z']},offset:coordinate},['axis']),
 modifier('array',{count:count(1,120000),offset:xyz}),
 modifier('smooth',{iterations:count(0,100),strength:fraction}),
 modifier('subdivision',{iterations:count(1,4)}),
 modifier('solidify',{thickness:coordinate}),
 modifier('decimate',{ratio:fraction}),
 modifier('bevel',{width:length}),
 modifier('remesh',{resolution:count(8,48)})
]},0,16)
const sceneObject=obj({
 recipe:generationRecipe,parent:{...count(0,31),type:['integer','null']},hidden:{type:'boolean'},
 position:xyz,rotation:xyz,scale:radii,modifiers,
 material:obj({color:{type:'string',pattern:'^#[0-9a-fA-F]{6}$'},metallic:fraction,roughness:fraction},[])
},['recipe'])
const scene=recipe('scene',{objects:array(sceneObject,1,32)},{active:count(0,31)})
const patchFields={...sceneObject.properties}
delete patchFields.recipe
const patch=obj({kind:{const:'patch'},updates:array(obj({index:count(0,31),...patchFields},['index']),1,32)})
const combine=obj({kind:{const:'combine'},operation:{type:'string',enum:['union','difference','intersection']},
 base:count(0,31),tool:count(0,31),fill:{type:'boolean'},stl:{type:'boolean'}},['kind','operation','base'])
const stagedRecipe={oneOf:[...generationRecipe.oneOf,scene,patch,combine]}
function op(key,fields,required=Object.keys(fields)){
 return obj({op:{type:'string',const:key},...fields},['op',...required])
}
const vector=vec('N'),value=num('Pressure in MPa, positive into the solid.'),index=integer()
const operations=array({oneOf:[
 op('part.create',{geometry}),
 op('example.add',{example:{type:'string',enum:['bore','bracket']}}),
 op('geometry.edit',{...dimensions('radius innerRadius outerRadius'),...divisions,copy:{type:'boolean',description:'Create an independent variant.'}},[]),
 op('material.set',{material:str('Existing material key'),E:num('Elastic modulus in MPa'),nu:num('Poisson ratio'),rho:num('Density in tonne/mm³')},['material','E','nu']),
 op('support.add',{group,values}),op('support.set',{index,values}),
 op('force.add',{group,vector}),op('pressure.add',{group,value}),op('traction.add',{group,vector:vec('MPa')}),
 op('load.set',{index,vector:{...vector,description:'Match existing force (N) or traction (MPa).'},value},['index']),
 op('case.capture',{name}),op('study.duplicate',{name}),
 op('case.combine',{name,terms:array(obj({id:integer(1),factor:num('Case scale factor')}),2,64)})
]},1,16)
function tool(name,description,inputSchema=obj({})){return {name,description,inputSchema}}
export const tools=[
 tool('describe','List workspaces, permissions and availability without activating them.'),
 tool('locate','Highlight a control from the visible workspace inspection for five seconds. Never changes settings.',obj({workspace:str('Visible workspace ID'),control:str('Control ID from inspect')})),
 tool('inspect','Inspect current Project by default. Read a different workspace by its ID without activating it. Returns current document and revision for Project.',
  obj({workspace:{type:'string',enum:['project','geometry','lab','elements','fluids','remesh','printing','import','motion','heat','coupon','points','cycle']},studyId,cursor:integer()},[])),
 tool('stage_geometry','Stage a complete editable scene or single Geometry Generation recipe in mm for local review in the visible geometry workspace. Use combine to preview a solid from base and tool indices (omit tool for all other visible parts). Use kind patch with updates indexed by object to change only specified properties without rebuilding source recipes. No Project required. Scene active and parent indices are zero-based. Each object has a named non-scene recipe, optional modifiers (array count includes original), local scale, XYZ rotation in degrees and position relative to parent. Profiles are XY polygons (radius,Z for revolve). Sweep and revolve allow at most 59,000 segments times profile points. Bezier paths allow 64 points. Loft sections need increasing Z and equal point counts. Implicit shapes start with union, radii are half extents, blend is in mm. Mesh triangles use zero-based vertex indices.',obj({recipe:stagedRecipe})),
 tool('resolve_region','Measure a named exterior region of an existing study. Never infer a physical attachment from its name alone.',obj({studyId,group},['group'])),
 tool('focus','Highlight an existing named region in the visible Project. Requires Review mode.',obj({document,baseRevision,studyId,group})),
 tool('find_material','Search built-in material cards by grade. Confirm properties and source before using.',obj({query:str('Name or grade',100)})),
 tool('propose','Stage an ordered list of edits for local approval. Use mm, MPa, N, tonne, zero-based indices. Each step targets the previous step’s study. A force vector is total. Do not retry with another ID or claim the proposal is applied.',
  obj({document,baseRevision,studyId,requestId:str('Unique per distinct proposal. Preserve on retry.',96),operations},['document','baseRevision','requestId','operations'])),
 tool('review_status','Read the status of a previously staged proposal.',obj({proposalId:str('Proposal ID')})),
 tool('query_result','Read cached result evidence for one study. Does not solve.',obj({studyId},[])),
 tool('compare_results','Compare cached evidence for two studies of the same kind.',obj({studyId,otherStudyId:studyId})),
 tool('request_compute','Explain disabled compute policy. This build never starts a calculation.',obj({studyId},[]))
]

// Enforce the small schema vocabulary above before forwarding either client's data.
// The workbench independently validates the actual engineering operations.
function accepts(s,x){
 if(s.oneOf)return s.oneOf.filter(branch=>accepts(branch,x)).length===1
 if(s.enum&&!s.enum.includes(x)||Object.hasOwn(s,'const')&&s.const!==x)return false
 if(Array.isArray(s.type))return s.type.some(type=>accepts({...s,type},x))
 switch(s.type){
  case 'null':return x===null
  case 'boolean':return typeof x==='boolean'
  case 'string':return typeof x==='string'&&!(x.length<s.minLength||x.length>s.maxLength)&&(!s.pattern||new RegExp(s.pattern).test(x))
  case 'integer':if(!Number.isSafeInteger(x))return false
   // fall through
  case 'number':return Number.isFinite(x)&&!(x<s.minimum||x>s.maximum||x<=s.exclusiveMinimum)
  case 'array':return Array.isArray(x)&&x.length>=s.minItems&&x.length<=s.maxItems&&x.every(v=>accepts(s.items,v))
  case 'object':return x!==null&&typeof x==='object'&&!Array.isArray(x)&&s.required.every(k=>Object.hasOwn(x,k))&&
    Object.keys(x).every(k=>Object.hasOwn(s.properties,k)&&accepts(s.properties[k],x[k]))
  default:return Object.hasOwn(s,'const')&&s.const===x
 }
}
export function validCall(name,args){
 const tool=tools.find(t=>t.name===name)
 if(!tool||!accepts(tool.inputSchema,args))return false
 if(name!=='stage_geometry')return true
 const r=args.recipe
 if(r.kind==='combine')return r.base!==r.tool
 if(r.kind==='patch')return r.updates.every(u=>Object.keys(u).length>1)&&new Set(r.updates.map(u=>u.index)).size===r.updates.length
 if(r.kind!=='scene')return validSampling(r)
 const {objects,active=0}=r
 if(active>=objects.length)return false
 return objects.every(({recipe,modifiers=[]},i)=>{
  if(!validSampling(recipe))return false
  if(['bezier','spline'].includes(recipe.kind)&&(objects.length>1||modifiers.length))return false
  if(modifiers.some(m=>m.type==='solidify'&&m.thickness===0))return false
  // A cycle cannot reach a root within the number of objects.
  for(let n=0;i!=null;n++){
   if(i>=objects.length||n>=objects.length)return false
   i=objects[i].parent
  }
  return true
 })&&objects.some(o=>o.parent==null&&!o.hidden)
}
function validSampling(r){
 if((r.kind==='revolve'||r.kind==='sweep')&&(r.segments??64)*r.profile.length>59000)return false
 if(r.kind==='sweep'&&r.curve==='bezier')return r.points.length<=64
 if(r.kind==='spline'||r.kind==='sweep')return r.segments==null||r.segments>=r.points.length-1
 return true
}
