// Static Structural accepts GPa and kg/m³ at its editor boundary.
;(()=>{
 const targets=globalThis.catalogTargets=Object.create(null)
 for(const which of ['lab','tip']){
  const second=which==='tip'
  function values(c){
   const a=c.props
   return {E:a.E/1000,rho:+(a.rho*1e12).toPrecision(15),nu:a.nu,alpha:a.alpha??0}
  }
  targets[which]={
   label:()=> 'Static Structural · '+(second?p.flange?'hub':'second half':p.tip?p.flange?'flange':'first half':'whole part'),
   hint:c=>c.props.alpha===undefined?'Applies E, ν and density. Expansion becomes zero. Enter an expansion coefficient before adding a temperature load.':'Applies E, ν, density and expansion.',
   check(c){
    if(second&&!p.tip)return 'Enable the second material in Static Structural first.'
    const {E,nu,rho,alpha}=values(c)
    if(!(E>=.001&&E<=1000&&nu>=-.99&&nu<=.49&&rho>=1&&rho<=1e5&&Math.abs(alpha)<=1000))return 'Requires isotropic stiffness and density within the Static Structural limits.'
    if(p.temp&&c.props.alpha===undefined)return 'This temperature load requires a thermal expansion coefficient.'
    return ''
   },
   apply(c){
    const catalog={name:c.name,origin:c.origin,source:c.source,note:c.note||'',...Cards.credits(c),missingExpansion:c.props.alpha===undefined}
    update(()=>{Object.assign(second?p.tip:p,values(c),{catalog});tab='mat'})
   }
  }
 }
})()
