;(()=>{
const effects={
 'Shaded':'base',
 'Matte blue':`base * mix(
  vec3(0.51,0.68,0.82),
  vec3(0.35,0.62,0.73),
  smoothstep(0.,1.,v)
)`,
 'Oxide film':`base * (0.97 + 0.43*cos(
  TAU * vec3(1.0,1.18,1.40)
  * sqrt(0.63+0.37*N.z*N.z)
  * (1.40+0.45*v
     +0.025*cos(TAU*t))
))`,
 'Thin film':`mix(base, spectrum(
  0.43 + 0.63*v + 0.41*N.z
  + 0.06*cos(TAU*t)
 ) * (0.5 + 0.7*N.z)
 + env*0.09, 0.73)`,
 'Luminous contours':`base * 0.32
 + (0.34 + ramp(v)) *
   (bands(14.0*v - t) +
    0.36*bands(56.0*v - 4.0*t))
 + 0.55*vec3(0.28,0.78,1.)*
   pow(1.0-N.z, 3.)`,
 'Layered alloy':`base*(0.87 + 0.14*
 bands(84.*P.z + 16.*D.z))
 + vec3(1.,0.55,0.18)*
 bands(2.0*P.z + 7.*v - t)
 * (0.32 + 0.55*N.z)`,
 'Custom':'mix(base, ramp(v), 0.5)'
}
// The compiler accepts a single vec3 expression with a bounded vocabulary.
// Exclude declarations, comments, macros, assignments and control flow.
function validate(code){
 if(typeof code!=='string'||code.length>1400||!/^[a-zA-Z0-9\s.+*/(),-]+$/.test(code)||
    /\/\/|\/\*|\+\+|--/.test(code))throw Error('Use one GLSL color expression without assignments, comments or semicolons.')
 const names=new Set(('v P D N t base env TAU spectrum bands ramp vec2 vec3 vec4 float mix clamp min max step smoothstep sqrt abs fract mod floor ceil sign sin cos tan asin acos atan radians degrees dot cross length distance normalize reflect pow exp exp2 log log2 fwidth dFdx dFdy').split(' '))
 for(const word of code.match(/[a-zA-Z]+[0-9]*/g)||[])
  if(!names.has(word)&&!/^([xyzwrgbastpq]{1,4}|[eE][0-9]*)$/.test(word))throw Error('Unknown GLSL name · '+word)
 let depth=0
 for(const c of code){
  if(c==='('&&++depth>24)throw Error('Expression nesting exceeds 24 levels.')
  if(c===')'&&--depth<0)throw Error('Unmatched parentheses.')
 }
 if(depth)throw Error('Unmatched parentheses.')
 return code
}
globalThis.GFEMEffects={effects,validate}
})()
