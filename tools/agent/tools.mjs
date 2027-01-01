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
 obj({kind:{const:'bore'},name,...dimensions('width height thickness radius'),...divisions},['kind','width','height','thickness','radius','hoop','axial','radial']),
 obj({kind:{const:'pipe'},name,...dimensions('innerRadius outerRadius length'),...divisions},['kind','innerRadius','outerRadius','length','hoop','axial','radial']),
 obj({name,size:num('Mesh spacing in mm'),boxes:array(obj({id:str('Body and material identifier',48),...box}),1,64),
  cuts:array(obj(box),0,64)},['size','boxes'])
]}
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
  obj({workspace:{type:'string',enum:['project','lab','elements','fluids','remesh','printing','import','motion','heat','coupon','points','cycle']},studyId,cursor:integer()},[])),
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
  case 'string':return typeof x==='string'&&!(x.length<s.minLength||x.length>s.maxLength)
  case 'number':return Number.isFinite(x)
  case 'integer':return Number.isSafeInteger(x)&&x>=s.minimum
  case 'array':return Array.isArray(x)&&x.length>=s.minItems&&x.length<=s.maxItems&&x.every(v=>accepts(s.items,v))
  case 'object':return x!==null&&typeof x==='object'&&!Array.isArray(x)&&s.required.every(k=>Object.hasOwn(x,k))&&
    Object.keys(x).every(k=>Object.hasOwn(s.properties,k)&&accepts(s.properties[k],x[k]))
  default:return Object.hasOwn(s,'const')&&s.const===x
 }
}
export function validCall(name,args){
 const tool=tools.find(t=>t.name===name)
 return !!tool&&accepts(tool.inputSchema,args)
}
