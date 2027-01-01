// Linear radiance. Both directions point outwards in the camera frame, +Y up.
// Broaden the horizon and solar aureole for rough reflections. The GGX direct
// term already accounts for the disk itself, so omit it from reflections.
vec3 solarTint(vec3 sun){
 return mix(vec3(1.,.49,.22),vec3(1.,.85,.65),smoothstep(.025,.66,sun.y));
}
vec3 skyRadiance(vec3 d,vec3 sun,float blur){
 float mu=max(0.,dot(d,sun)),alt=max(d.y,0.);
 float air=exp2(-alt*5.8);
 vec3 upper=mix(vec3(.073,.185,.43),vec3(.49,.71,1.05),air);
 vec3 warm=solarTint(sun);
 float nearSun=exp2(-6.*(1.-mu));
 vec3 horizon=mix(vec3(.88,.98,1.11),1.64*warm,.18+.82*nearSun);
 float softness=.036+.19*blur;
 vec3 sky=mix(upper,horizon,exp2(-alt/(softness+.035)));
 float haze=1.+blur*blur*34.;
 sky+=warm*(.42*nearSun+2.15*exp2(-145.*(1.-mu)/haze)/haze);
 vec3 ground=mix(vec3(.055,.066,.093),vec3(.28,.235,.21),exp2(5.*min(d.y,0.)));
 return mix(ground,sky,smoothstep(-softness*1.4,softness,d.y));
}
vec3 atmosphere(vec3 skyDir,vec3 sun){
 float dist2=dot(skyDir-sun,skyDir-sun);
 float disk=1.-smoothstep(.000064,.000121,dist2);
 float halo=.00063/(dist2+.000050);
 return skyRadiance(skyDir,sun,0.)+solarTint(sun)*(disk*27.+halo)*smoothstep(-.035,.016,skyDir.y);
}
