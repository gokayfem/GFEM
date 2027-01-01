// Camera-space direct and indirect lighting. Texture coordinates are always
// derived from the reference mesh, even when displacement is exaggerated.
uniform sampler2D paintTex,bumpTex;
uniform bool hasPaint,hasBump;
uniform float roughness,tiling;

vec3 pbrUnit(vec3 v){return v*inversesqrt(max(dot(v,v),1.e-24));}
float pbrFifth(float x){return x*x*x*x*x;}
vec3 pbrDecode(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));}
vec2 pbrSlope(vec2 uv){
 vec3 t=texture(bumpTex,uv).rgb*2.-1.;
 return t.xy/max(.32,t.z);
}
// Invert the screen-space differential of the deformed surface. Transport
// slopes, not the normal's Z component, so a flat map leaves shading intact.
vec3 pbrMapped(vec3 n,vec3 dx,vec3 dy,vec2 slope){
 vec3 a=cross(dy,n),b=cross(n,dx);
 float det=dot(dx,a);
 vec3 g=(a*slope.x+b*slope.y)*sign(det)/max(abs(det),1.e-14);
 g*=inversesqrt(1.+.38*dot(g,g));
 return pbrUnit(n+g);
}
vec3 pbrHash(vec3 c){
 vec3 q=fract(c*vec3(.1031,.11369,.13787));
 q+=dot(q,q.yzx+19.19);
 return fract((q.xxy+q.yzz)*q.zyx);
}
// Continuous mineral patches for stone without a supplied photograph.
float mineral(vec3 x){
 vec3 q=floor(x),v=fract(x);
 v=v*v*(3.-2.*v);
 vec3 i=vec3(1,0,0),j=vec3(0,1,0),k=vec3(0,0,1);
 float a=mix(pbrHash(q).x,pbrHash(q+i).x,v.x);
 float b=mix(pbrHash(q+j).x,pbrHash(q+i+j).x,v.x);
 float c=mix(pbrHash(q+k).x,pbrHash(q+i+k).x,v.x);
 float d=mix(pbrHash(q+j+k).x,pbrHash(q+i+j+k).x,v.x);
 return mix(mix(a,b,v.y),mix(c,d,v.y),v.z);
}
// Sparse ice facets with stationary centers and a view-dependent angular
// response. Grow their filter footprint as the camera pulls away.
float pbrCrystals(vec3 r,vec3 n,vec3 h,float pixelSize){
 vec3 site=r*94.,key=floor(site),seed=pbrHash(key);
 vec3 delta=fract(site)-(.23+.54*seed);
 float aa=pixelSize*94.;
 float width2=.017+.30*aa*aa;
 float spot=exp2(-dot(delta,delta)/width2)*(.017/width2);
 vec3 facet=pbrUnit(n+(pbrHash(key+53.)-.5)*1.58);
 float flash=exp2(-260.*(1.-clamp(dot(facet,h),0.,1.)));
 return spot*flash*(1.-smoothstep(.55,1.26,aa));
}
vec3 pbr(vec3 p,vec3 w,vec3 n,vec3 eye,vec3 sun,float visibility,vec3 albedo,float fieldWeight){
 const float invPi=.31830988618;
 bool snow=finish==3;
 float r=clamp(roughness,.05,1.);
 vec3 base=finish==0?vec3(.47,.54,.62):finish==1?vec3(.96,.45,.225):
           finish==2?vec3(.77,.81,.83):snow?vec3(.84,.91,.98):finish==5?vec3(.68):vec3(.36,.315,.265);
 vec3 anchor=mode==2?w+transpose(camera)*n*radius:rest;
 vec3 dx=dFdx(p),dy=dFdy(p),du=dFdx(anchor),dv=dFdy(anchor);
 float footprint=max(length(du),length(dv));
 if(hasPaint||hasBump){
  vec3 coord=anchor*tiling;
  vec3 weights=pbrUnit(cross(du,dv));
  weights*=weights;weights*=weights;
  weights/=max(dot(weights,vec3(1.)),1.e-8);
  if(hasPaint){
   base=weights.x*pbrDecode(texture(paintTex,coord.yz).rgb)
       +weights.y*pbrDecode(texture(paintTex,coord.zx).rgb)
       +weights.z*pbrDecode(texture(paintTex,coord.xy).rgb);
  }
  if(hasBump){
   vec3 g=vec3(0.);
   g.yz+=weights.x*pbrSlope(coord.yz);
   g.zx+=weights.y*pbrSlope(coord.zx);
   g.xy+=weights.z*pbrSlope(coord.xy);
   n=pbrMapped(n,dx,dy,vec2(dot(g,du),dot(g,dv)));
  }
 }
 float flecks=0.;
 if(finish==4&&!hasPaint){
  vec3 q=anchor*max(.5,tiling);
  float f=footprint*max(.5,tiling);
  float mineralMix=mix(mineral(6.*q),.5,smoothstep(.45,1.1,f*6.))*.45
                  +mix(mineral(23.*q),.5,smoothstep(.45,1.1,f*23.))*.35
                  +mix(mineral(62.*q),.5,smoothstep(.45,1.1,f*62.))*.20;
  base=mix(vec3(.155,.132,.117),vec3(.56,.52,.44),smoothstep(.27,.75,mineralMix));
 }
 if(snow||finish==4){
  vec3 grain=pbrHash(floor(anchor*240.))-.5;
  float closeup=1.-smoothstep(.22,1.1,footprint*240.);
  base*=1.+grain.x*closeup*(snow?.14:.32);
  n=pbrUnit(n+camera*grain*closeup*(snow?.082:.16));
 }
 float coating=clamp(fieldWeight,0.,1.);
 base=mix(base,pbrDecode(clamp(albedo,0.,1.)),coating);
 float metal=(finish<2?1.:0.)*(1.-coating);
 vec3 f0=mix(vec3(snow?.019:.04),base,metal);
 float nv=clamp(dot(n,eye),.001,1.),nl=clamp(dot(n,sun),0.,1.);
 vec3 h=pbrUnit(eye+sun);
 float nh=clamp(dot(n,h),0.,1.),vh=clamp(dot(eye,h),0.,1.);
 // GGX distribution and height-correlated Smith visibility. A finite solar
 // disk limits the peak on polished metal.
 float a2=max(.00010,r*r*r*r);
 float d=1.+nh*nh*(a2-1.);
 float D=a2*invPi/(d*d);
 float G=.5/max(1.e-5,nl*sqrt(nv*nv*(1.-a2)+a2)+nv*sqrt(nl*nl*(1.-a2)+a2));
 vec3 F=f0+(1.-f0)*pbrFifth(1.-vh);
 vec3 direct=solarTint(sun)*3.45*visibility;
 vec3 spec=direct*(nl*D*G)*F;
 vec3 diffuse=(1.-metal)*(1.-F)*base;
 vec3 lit=direct*nl*invPi;
 vec3 fill=mix(vec3(.066,.071,.085),vec3(.245,.364,.54),.5+.5*n.y);
 if(snow){
  // Broad wrapped diffuse lobe and cool edge transmission approximate
  // multiple scattering in ice grains without requiring a thickness map.
  float wrap=clamp((dot(n,sun)+.48)/1.48,0.,1.);
  float forward=pow(max(dot(-eye,sun),0.),4.);
  float rim=(1.-nv)*(1.-nv);
  lit=mix(lit,direct*invPi*wrap,.68);
  fill+=vec3(.085,.21,.32)*(.16+rim*(.42+forward*1.65))*(.28+.72*visibility);
  flecks=pbrCrystals(anchor,n,h,footprint)*visibility*(.15+.85*nl);
 }
 vec3 reflected=reflect(-eye,n);
 vec3 radiance=skyRadiance(pbrUnit(mix(reflected,n,.48*r*r)),sun,r);
 if(workshop){
  radiance=.64*hallLight(reflected,r*r*.71);
  fill=.42*hallLight(n,.84);
 }
 vec3 grazing=max(vec3(1.-r),f0);
 vec3 ambientSpec=mix(f0,grazing,pbrFifth(1.-nv))*radiance*(1.-.42*r);
 float ao=clamp(baked.a,0.,1.);
 vec3 indirect=fill*ao+.35*max(baked.rgb,vec3(0.));
 if(finish==5)return base*(indirect+lit);
 return diffuse*(indirect+lit)+spec+ambientSpec*ao+vec3(71.,63.,52.)*flecks;
}
