#version 300 es
precision highp float;
precision highp int;
uniform vec3 colors[14];
uniform float pixelRatio;
uniform int count;
flat in int edges;
uniform bool feature,wire,lit,isolines;
in vec2 st;
in vec3 normal;
flat in float faceShade;
flat in vec4 corner;
flat in vec4 mid;
flat in float interior;
out vec4 pixel;

// Evaluate the reference shape basis at the fragment. This avoids
// artificial diagonal contours on bilinear quads. Peak stress, pressure
// per cell and boundary tags instead use a single constant per facet.
float field(){
 if(faceShade>=0.)return faceShade;
 float r=st.x,s=st.y,t=1.-r-s;
 if(count==3)return dot(vec3(t,r,s),corner.xyz);
 if(count==6){
  vec3 v=vec3(t,r,s);
  return dot(v*(2.*v-1.),corner.xyz)+4.*dot(vec3(t*r,r*s,s*t),vec3(corner.w,mid.xy));
 }
 vec4 w=vec4((1.-r)*(1.-s),r*(1.-s),r*s,(1.-r)*s);
 float bilinear=dot(w,corner);
 if(count==4)return bilinear;
 float a=4.*r*(1.-r),b=4.*s*(1.-s);
 vec4 edges=vec4(a*(1.-s),b*r,a*s,b*(1.-r));
 float value=bilinear+dot(edges,mid-.5*(corner+corner.yzwx));
 if(count==9)value+=a*b*(interior-dot(mid-.5*corner,vec4(.5)));
 return value;
}
// Pixel distance to a true facet boundary. The reference coordinates
// follow curved edges and ignore internal tessellation diagonals.
float edgeCoverage(){
 vec3 v=vec3(st,1.-st.x-st.y);
 vec3 x=dFdx(v),y=dFdy(v);
 vec3 g=max(sqrt(x*x+y*y),vec3(1.e-8));
 if(feature){
  bool tri=count==3||count==6;
  vec4 dist=tri?vec4(v.y/g.y,v.z/g.z,v.x/g.x,1.e8):
               vec4(v.y/g.y,(1.-v.x)/g.x,(1.-v.y)/g.y,v.x/g.x);
  float d=1.e8;
  for(int k=0;k<4;k++)if((edges & (1<<k))!=0)d=min(d,dist[k]);
  return 1.-smoothstep(.50*pixelRatio-.5,.50*pixelRatio+.5,d);
 }
 if(count!=3&&count!=6){
  v.xy=min(v.xy,1.-v.xy);
  v.z=1.;g.z=1.e-8;
 }
 vec3 dist=v/g;
 float d=min(dist.x,min(dist.y,dist.z));
 float width=.58*pixelRatio;
 float resolve=1.-smoothstep(.14,.55,max(g.x,max(g.y,g.z))*pixelRatio);
 return resolve*(1.-smoothstep(width-.55,width+.55,d));
}
void main(){
 float raw=field();
 float v=faceShade<0.?clamp(raw,0.,8.):faceShade;
 int i=int(floor(v));
 vec3 color=mix(colors[i],colors[i+1],fract(v));
 vec3 n=normal*inversesqrt(max(dot(normal,normal),1.e-30));
 if(n.z<0.)n=-n;
 float key=max(dot(n,vec3(-.361,.648,.671)),0.);
 float fill=max(dot(n,vec3(.778,.193,.598)),0.);
 float rim=1.-n.z;rim*=rim;
 if(v>8.5){
  // Studio highlights belong only to non-quantitative geometry.
  float highlight=max(dot(n,vec3(-.207,.353,.912)),0.);
  color*=.58+.38*key+.16*fill+.04*n.y;
  color+=.18*pow(highlight,30.)+.095*rim;
 }else if(lit){
  color*=.69+.28*key+.10*fill;
  float studio=max(dot(n,vec3(-.30,.34,.891)),0.);
  color+=(.085*pow(studio,14.)+.072*rim+.025*key)*(vec3(1.)-color);
 }
 if(isolines&&faceShade<0.){
  float g=max(length(vec2(dFdx(raw),dFdy(raw))),1.e-7);
  float d=abs(raw-clamp(floor(raw+.5),1.,7.))/g;
  float line=1.-smoothstep(.55*pixelRatio-.52,.55*pixelRatio+.52,d);
  line*=smoothstep(1.e-6,1.e-4,g)*(1.-smoothstep(.10,.24,g*pixelRatio));
  color=mix(color,vec3(.99),line*.62);
 }
 if(wire||feature)color=mix(color,colors[13]*.64,.81*edgeCoverage());
 pixel=vec4(color,1.);
}
