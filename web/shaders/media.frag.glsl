#version 300 es
precision highp float;
precision highp int;
uniform mat3 camera;
uniform vec4 frame,plane;
uniform vec2 size;
uniform int mode,finish,debug;
uniform bool cutting,stencil,contours;
uniform float reveal,turn,fieldMix;
uniform vec3 colors[6];
uniform float shotTime;
in vec3 world,surface,shading,rest,motion;
const float TAU=6.28318530718;
vec3 spectrum(float x){return .545+.455*cos(TAU*(x+vec3(0.,.33,.67)));}
float bands(float t){
 float d=max(.00001,fwidth(t)),r=abs(fract(t+.5)-.5);
 return (1.-smoothstep(0.,.06+d,r))*(1.-smoothstep(.22,.47,d));
}
in float value,radius;
out vec4 pixel;
vec3 ramp(float v){
 float t=clamp(v,0.,1.)*5.;
 int i=min(4,int(t));
 return mix(colors[i],colors[i+1],t-float(i));
}
float strip(float d,float w){return exp2(-d*d/(w*w));}
// Reflections of three studio strips and a soft horizon, in camera space.
vec3 room(vec3 v){
 float u=dot(v,vec3(.91,.16,-.39));
 float a=strip(u-.27,.145)*smoothstep(-.28,.18,v.y);
 float b=strip(v.y+.31+.17*v.x,.076)*smoothstep(-.14,.65,v.x);
 float c=strip(u+.75,.10);
 float roof=smoothstep(-.12,.82,v.y);
 return vec3(.054,.090,.15)+roof*vec3(.58,.65,.70)
       +a*vec3(2.9,2.9,2.8)+b*vec3(1.5,.83,.38)+c*vec3(.33,.72,1.15);
}
in vec4 baked;
uniform bool outdoor,shadows;
uniform highp sampler2D sunMap;
uniform mat3 lightView;
uniform vec3 keyLight;
uniform float haze;
// Rotated disk taps with slope-aware receiver bias in normalized space.
float sunlight(vec3 pos,float cosine){
 if(!shadows)return 1.;
 vec3 q=lightView*pos;
 vec2 uv=q.xy*.25+.5;
 float z=.5-q.z/12.;
 vec2 slope=vec2(0.),a=dFdx(uv),b=dFdy(uv);
 float det=a.x*b.y-a.y*b.x;
 if(abs(det)>1.e-14)
  slope=(vec2(b.y,-b.x)*dFdx(z)+vec2(-a.y,a.x)*dFdy(z))/det;
 float bias=min(.003,.00018+.00023*length(slope));
 float sum=0.;
 vec2 dir=vec2(1,0);
 for(int i=0;i<16;i++){
  dir=mat2(-.737,.675,-.675,-.737)*dir;
  vec2 at=uv+.0027*dir*sqrt((float(i)+.5)/16.);
  vec2 t=vec2(textureSize(sunMap,0));
  vec2 delta=(floor(at*t)+.5)/t-uv;
  float diff=texture(sunMap,at).r-z-clamp(dot(slope,delta),-.009,.009);
  sum+=smoothstep(-bias-.00016,-bias+.00016,diff);
 }
 return sum/16.;
}
/*sky*/
/*pbr*/
vec3 grade(vec3 base,vec3 P,vec3 D,vec3 N,float v,float t,vec3 env){
 return /* expression */base;
}
void main(){
 vec3 p=surface,w=world;
 vec3 n=cross(dFdx(p),dFdy(p));
 if(dot(shading,shading)>.005){
  // Use the face orientation for the entire smooth patch at grazing angles.
  n=gl_FrontFacing?shading:-shading;
  n.z=max(n.z,.0001);
 }
 gl_FragDepth=gl_FragCoord.z;
 if(mode==3){
  // Intersect the orthographic ray with the cut. The stencil excludes
  // cavities and anything outside the skin.
  n=camera*plane.xyz;
  if(abs(n.z)<.0001)discard;
  p.xy=(gl_FragCoord.xy/size*2.-1.-frame.zw)/frame.xy;
  p.z=(plane.w-dot(n.xy,p.xy))/n.z;
  if(abs(p.z)>4.)discard;
  w=transpose(camera)*p;
  gl_FragDepth=.5-p.z/12.;
 }else if(cutting&&dot(plane.xyz,w)>plane.w)discard;
 if(stencil){pixel=vec4(0);return;}
 if(mode==2){
  vec2 xy=(gl_PointCoord*2.-1.)*vec2(1.,-1.);
  float z=1.-dot(xy,xy);if(z<0.)discard;
  n=vec3(xy,sqrt(z));p+=n*radius;
  gl_FragDepth=.5-p.z/12.;
 }
 n=normalize(n+vec3(0,0,1e-20));
 if(n.z<0.)n=-n;
 if(debug==3){pixel=vec4(vec3(.5+p.z*.25),1.);return;}
 if(debug==4){pixel=vec4(1);return;}
 if(debug==1){pixel=vec4(n*.5+.5,1);return;}
 vec3 data=ramp(value);
 if(debug==2){pixel=vec4(mode==3?vec3(.62):value<0.?vec3(.43):data,1);return;}
 float cs=cos(turn),sn=sin(turn);
 mat2 rot=mat2(cs,-sn,sn,cs);
 vec3 eye=normalize(vec3(-p.xy*.30,1.));
 vec3 reflectDir=reflect(-eye,n);
 reflectDir.xy=rot*reflectDir.xy;
 vec3 lightN=vec3(rot*n.xy,n.z);
 vec3 env=room(reflectDir);
 float facing=clamp(dot(eye,n),0.,1.);
 float rim=pow(1.-facing,3.);
 float diffuse=.40+.55*max(0.,dot(lightN,normalize(vec3(-.5,.74,.63))))+
                       .28*max(0.,dot(lightN,normalize(vec3(.86,-.12,.55))));
 vec3 metal=finish==1?vec3(.99,.40,.145):finish==2?vec3(.72,.78,.80):vec3(.43,.57,.69);
 vec3 rgb=metal*(finish==2?vec3(diffuse)+.10*env:.12*diffuse+env);
 rgb=mix(rgb,env,rim*.63);
 rgb=sqrt(rgb/(.80+rgb*.80));
 if(mode==3){
  vec3 tangent=normalize(cross(plane.xyz,abs(plane.z)<.7?vec3(0,0,1):vec3(1,0,0)));
  float t=dot(w,tangent+.55*cross(tangent,plane.xyz))*45.;
  float hatch=cos(6.283185*t)*max(0.,1.-fwidth(t)*2.);
  rgb=vec3(.99,.52,.24)*(.81+.18*diffuse+.11*hatch);
 }else if(value>=0.){
  float t=value*14.;
  float width=max(1.e-5,fwidth(t));
  float d=abs(fract(t+.5)-.5);
  float lines=(1.-smoothstep(0.,width*1.03,d))*smoothstep(.00002,.002,width)*(1.-smoothstep(.15,.43,width));
  vec3 enamel=data*(.42+.59*diffuse)+min(env*.11,vec3(.29))*(.55+rim);
  if(contours)enamel=mix(enamel,vec3(.92,.98,1.),.40*lines);
  float distanceToFront=value-(1.07-1.14*reveal);
  rgb=mix(rgb,enamel,smoothstep(-.035,.035,distanceToFront)*fieldMix);
  rgb+=fieldMix*vec3(.28,.65,.62)*strip(distanceToFront,.016);
 }
 if(mode==1)rgb=value<0.?vec3(.73,.84,.96):data;
 // A broad diffuse key and constant fill preserve the silhouette and the
 // numerical palette without adding highlights or reflected room geometry.
 if(finish==5&&mode==0&&!outdoor){
  float key=max(0.,dot(lightN,normalize(vec3(-.45,.65,.78))));
  float shade=.38+.53*key+.09*max(0.,n.y);
  float amount=value<0.?0.:fieldMix*smoothstep(-.035,.035,value-(1.07-1.14*reveal));
  vec3 tint=contours?mix(data,vec3(1.),bands(value*14.)*.29):data;
  rgb=mix(vec3(shade),tint*(.55+.53*shade),amount);
 }
 if(outdoor){
  // Grade is authored in display-like space. Pack positive HDR radiance
  // logarithmically into RGBA8 for portable mipmaps and exposure metering.
  float lit=sunlight(transpose(camera)*p,dot(keyLight,n));
  if(mode==0||mode==2){
   float mixAmt=value<0.?0.:fieldMix*smoothstep(-.035,.035,value-(1.07-1.14*reveal));
   vec3 tint=(contours?mix(data,vec3(1.),bands(value*14.)*.29):data);
   rgb=sqrt(max(vec3(0),pbr(p,w,n,eye,keyLight,lit,tint,mixAmt)));
  }else if(mode==3)rgb*=.63+.37*lit;
 }
 if(mode!=3){
  vec3 graded=grade(rgb,rest,motion,n,clamp(value,0.,1.),shotTime,env);
  if(!any(isnan(graded))&&!any(isinf(graded)))rgb=graded;
 }
 if(outdoor){
  vec3 radiance=pow(max(rgb,vec3(0)),vec3(2.));
  radiance=mix(radiance,vec3(.47,.60,.72),haze*clamp(.09-.069*p.z,0.,.3));
  rgb=log2(1.+8.*radiance)/8.;
 }
 pixel=vec4(rgb,1.);
}
