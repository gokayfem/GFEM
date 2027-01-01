uniform bool workshop;
uniform highp sampler2D hall;
// Directions point from the surface into the camera-space environment.
vec3 hallLight(vec3 d,float blur){
 float longitude=atan(d.x,abs(d.z)<1.e-7?1.e-7:-d.z)*.15915494309;
 float latitude=asin(clamp(d.y,-1.,1.))*.31830988618;
 vec2 uv=vec2(.414+longitude,.5+latitude);
 return textureLod(hall,uv,log2(1.+255.*blur*blur)).rgb;
}
