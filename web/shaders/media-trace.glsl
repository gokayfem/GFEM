#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D tree,mesh,average,paintTex,bumpTex;
uniform int nodes,creaseBase,iteration,finish,stage;
uniform vec3 lo,hi,colors[6];
uniform mat3 camera;
uniform vec4 frame;
uniform vec2 size;
uniform float turn,roughness,fieldMix,reveal,load,low,floorZ,focus,aperture;
uniform float tiling,sunElev,bevel,haze,lens;
uniform bool outdoor,ground,contours,hasPaint,hasBump,influence;
out vec4 pixel;
/*env*/
/*sky*/
const float PI=3.14159265359,EPS=.000025;
uint seed;
float rng(){
 seed=seed*747796405u+2891336453u;
 uint x=((seed>>((seed>>28u)+4u))^seed)*277803737u;
 return float((x>>22u)^x)*2.3283064365e-10;
}
vec2 disk(){
 float a=6.283185*rng(),r=sqrt(rng());
 return r*vec2(cos(a),sin(a));
}
mat3 basis(vec3 n){
 vec3 x=normalize(cross(abs(n.z)<.75?vec3(0,0,1):vec3(0,1,0),n));
 return mat3(x,cross(n,x),n);
}
vec4 node(int k){return texelFetch(tree,ivec2(k&1023,k>>10),0);}
vec4 attr(int k){return texelFetch(mesh,ivec2(k&1023,k>>10),0);}
struct Hit{int id;vec3 bary;float t;};
Hit traceHit(vec3 o,vec3 d,bool anyHit){
 Hit h;h.id=-1;h.t=600.;
 if(ground&&stage!=3&&d.z<-.0001&&o.z>floorZ){
  h.t=(floorZ-o.z)/d.z;
  h.id=-2;
 }
 vec3 inv=1./mix(d,vec3(.00000001),lessThan(abs(d),vec3(1.e-8)));
 int cursor=0;
 for(int k=0;k<nodes;k++){
  if(cursor>=nodes)break;
  vec4 a=node(2*cursor),b=node(2*cursor+1);
  vec3 u=(a.xyz-o)*inv,v=(b.xyz-o)*inv;
  vec3 first=min(u,v),last=max(u,v);
  if(max(max(first.x,first.y),max(first.z,0.))>min(min(last.x,last.y),min(last.z,h.t))){
   cursor=int(a.w);continue;
  }
  cursor++;
  if(b.w<0.)continue;
  int packedLeaf=int(b.w);
  for(int face=0;face<4;face++){
   if(face>(packedLeaf&3))break;
   int j=((packedLeaf>>2)+face)*6;
   vec3 A=attr(j).xyz,E=attr(j+2).xyz-A,F=attr(j+4).xyz-A;
   vec3 p=cross(d,F),q=cross(o-A,E);
   float det=dot(E,p);
   if(abs(det)<1.e-13)continue;
   vec3 hit=vec3(dot(o-A,p),dot(d,q),dot(F,q))/det;
   if(min(hit.x,hit.y)<-.000001||hit.x+hit.y>1.000001||hit.z<=EPS||hit.z>=h.t)continue;
   h=Hit(j,vec3(1.-hit.x-hit.y,hit.xy),hit.z);
   if(anyHit)return h;
  }
 }
 return h;
}
vec3 camToWorld(vec3 v){return transpose(camera)*v;}
vec3 sunDir;
vec3 environment(vec3 d,float blur){
 vec3 v=camera*d;
 if(workshop)return vec3(.04,.058,.082)+.52*min(vec3(9.),hallLight(v,max(.146,blur)));
 if(outdoor)return skyRadiance(v,sunDir,blur);
 vec3 l=normalize(vec3(-.65,.56,.45));
 float c=cos(turn),s=sin(turn);
 v.xy=mat2(c,s,-s,c)*v.xy;
 vec2 u=(transpose(basis(l))*v).xy;
 float a=clamp(1.-max(abs(u.x)*2.,abs(u.y)*5.6),0.,1.)*step(0.,dot(l,v));
 float b=clamp(1.-abs(v.x-.87)*11.,0.,1.);
 float strip=exp(-120.*pow(abs(v.y-.48-.38*v.x),2.));
 return vec3(.032,.047,.064)+.42*vec3(.70,.89,1.)*smoothstep(.0,.9,v.y)
       +vec3(4.7,4.5,4.3)*smoothstep(.0,.20,a)
       +vec3(3.0,2.15,1.27)*b+strip*vec3(.77,1.42,2.14);
}
vec3 ramp(float v){
 float x=clamp(v,0.,1.)*5.;
 int k=min(int(x),4);return mix(colors[k],colors[k+1],x-float(k));
}
vec3 albedo(vec3 c){return pow(max(vec3(0),c),vec3(2.2));}
struct Surface{vec3 n;vec3 face;vec3 color;float metal;float r;};
Surface material(Hit h,vec3 p,vec3 d){
 if(h.id==-2)return Surface(vec3(0,0,1),vec3(0,0,1),stage==1?vec3(.44,.47,.53):vec3(.024,.032,.051),.16,.26);
 vec4 a=attr(h.id),b=attr(h.id+2),c=attr(h.id+4);
 vec4 na=attr(h.id+1),nb=attr(h.id+3),nc=attr(h.id+5);
 vec3 face=cross(b.xyz-a.xyz,c.xyz-a.xyz);
 float area=length(face);
 face/=area;
 vec3 n=mat3(na.xyz,nb.xyz,nc.xyz)*h.bary;
 if(dot(n,n)<.001)n=face;
 if(dot(n,face)<0.)n=-n;
 n=normalize(n);
 // Evaluate a continuous distance to the nearest crease, including
 // creases of adjacent triangles. Splitting a quad must not split its bevel.
 if(bevel>0.){
  vec4 ids=attr(creaseBase+h.id/6);
  int nearest=-1;
  float dist2=bevel*bevel;
  for(int k=0;k<4;k++){
   int id=int(ids[k])-1;
   if(id<0)break;
   int start=id/3*6,op=id%3;
   vec3 A=attr(start+2*((op+1)%3)).xyz;
   vec3 E=attr(start+2*((op+2)%3)).xyz-A;
   vec3 offset=p-A;
   offset-=E*clamp(dot(offset,E)/max(1.e-14,dot(E,E)),0.,1.);
   float dd=dot(offset,offset);
   if(dd<dist2){dist2=dd;nearest=id;}
  }
  if(nearest>=0){
   int opposite=nearest*2;
   int j=6*(int(attr(opposite+1).w)-1);
   vec3 A=attr(j).xyz,B=attr(j+2).xyz,C=attr(j+4).xyz;
   vec3 m=normalize(cross(B-A,C-A));
   vec3 toSide=(A+B+C)/3.-attr(opposite).xyz;
   if(dot(m,toSide)*dot(face,toSide)>0.)m=-m;
   n=normalize(n+m*(1.-smoothstep(.0,bevel,sqrt(dist2))));
  }
 }
 if(dot(face,d)>0.){n=-n;face=-face;}
 float v=dot(h.bary,vec3(a.w,b.w,c.w));
 if(influence&&v>=0.)v=.5*load*mix(low,1.,v);
 float paint=v<0.?0.:fieldMix*smoothstep(-.035,.035,v-(1.07-1.14*reveal));
 vec3 col=finish==0?vec3(.57,.625,.70):finish==1?vec3(.93,.47,.22):
          finish==2?vec3(.78,.81,.83):finish==3?vec3(.91,.95,1):finish==5?vec3(.68):vec3(.25,.21,.17);
 if(hasPaint||hasBump){
  vec3 f=abs(face);
  mat3 axes=f.x>max(f.y,f.z)?mat3(vec3(0,1,0),vec3(0,0,1),vec3(1,0,0)):
    f.y>f.z?mat3(vec3(1,0,0),vec3(0,0,1),vec3(0,1,0)):mat3(1.);
  vec2 uv=(transpose(axes)*p).xy*tiling*.5;
  if(hasPaint)col=albedo(textureLod(paintTex,uv,0.).rgb);
  if(hasBump){
   vec3 bump=textureLod(bumpTex,uv,0.).rgb*2.-1.;
   vec3 add=axes*vec3(bump.xy,0);
   n=normalize(max(.43,bump.z)*n+add-n*dot(add,n));
  }
 }
 vec3 enamel=albedo(ramp(v));
 if(contours&&max(abs(a.w-b.w),abs(c.w-b.w))>.0001)
  enamel=mix(enamel,vec3(.82,.87,.96),.35*(1.-smoothstep(.001,.02,abs(fract(v*14.+.5)-.5))));
 float metal=finish<2?1.-paint:0.;
 // Subtle parallel tool marks and a fine irregular grain in polished metal.
 vec3 f=abs(face);
 float axis=f.z>.7?p.x:p.z;
 float cut=sin(axis*2950.+4.*sin(axis*630.));
 float r=clamp(roughness*(1.+.088*metal*cut),.065,.98);
 col=mix(col,enamel,paint);
 if(dot(n,-d)<.025)n=normalize(n-d*(.025+dot(n,d)));
 return Surface(n,face,col,metal,r);
}
float fres(float x){return pow(clamp(1.-x,0.,1.),5.);}
float G1(float z,float a){
 return 2.*z/(z+sqrt(a*a+(1.-a*a)*z*z)+1.e-7);
}
// Sample the visible GGX normal in the stretched hemisphere.
vec3 sampleGGX(vec3 N,vec3 outgoing,float a){
 mat3 M=basis(N);
 vec3 v=normalize((transpose(M)*outgoing)*vec3(a,a,1.));
 vec3 x=abs(v.z)>.999999?vec3(1,0,0):normalize(vec3(-v.y,v.x,0.));
 vec2 h=disk();
 h.y=mix(sqrt(max(0.,1.-h.x*h.x)),h.y,.5+.5*v.z);
 vec3 H=x*h.x+cross(v,x)*h.y+v*sqrt(max(0.,1.-dot(h,h)));
 return normalize(M*(H*vec3(a,a,1.)));
}
vec3 backdrop(vec3 d){
 if(stage==4)return workshop?hallLight(camera*d,.21)*.49:atmosphere(camera*d,sunDir)*.50;
 if(stage==1)return vec3(.53,.65,.74);
 if(stage==2||stage==3)return vec3(0);
 return vec3(.014,.022,.035);
}
vec4 trace(vec3 o,vec3 d){
 vec3 sum=vec3(0),power=vec3(1);
 bool diffuse=false;
 float fog=0.;
 vec3 bg=backdrop(d);
 for(int bounce=0;bounce<4;bounce++){
  Hit h=traceHit(o,d,false);
  if(h.id==-1){
   if(bounce==0)return vec4(bg,stage==3?0.:1.);
   vec3 e=environment(d,diffuse?.5:0.);
   if(diffuse)e=min(vec3(1.2),e)*.70;
   sum+=power*min(e,vec3(16.));break;
  }
  vec3 p=o+h.t*d;
  if(bounce>0&&h.id==-2){
   // A finite studio floor fades into the same environment used
   // for primary rays, including in the reflection of a vertical part.
   float fade=smoothstep(1.4,5.2,length(p.xy));
   sum+=power*fade*environment(d,diffuse?.5:0.);
   power*=1.-fade;
  }
  if(bounce==0&&h.id==-2){
   fog=smoothstep(1.,stage==4?4.:9.,length(p.xy));
  }else if(bounce==0&&outdoor)fog=haze*clamp(.08-.06*(camera*p).z,0.,.24);
  Surface m=material(h,p,d);
  vec3 N=m.n;
  float nv=max(dot(N,-d),.00001),a=m.r*m.r;
  vec3 F0=mix(vec3(.042),m.color,m.metal);
  vec3 al=(1.-m.metal)*m.color;
  o=p+m.face*EPS*2.;
  // A directional disk light provides penumbras. Sample visibility with
  // actual rays, including occluders outside the camera's crop.
  vec3 s=camToWorld(sunDir);
  if(s.z<.07)s=normalize(vec3(s.xy,.07));
  vec3 L=normalize(basis(s)*vec3((outdoor?.048:.32)*disk(),1.));
  float nl=max(dot(N,L),0.);
  if(nl>0.&&dot(m.face,L)>0.&&traceHit(o,L,true).id==-1){
   vec3 H=normalize(L-d);
   float nh=max(0.,dot(N,H));
   float g=1.-nh*nh*(1.-a*a);
   float D=a*a/(PI*g*g);
   vec3 F=mix(F0,vec3(1),fres(dot(H,L)));
   vec3 energy=outdoor?solarTint(sunDir)*3.5:vec3(2.,2.04,2.12);
   vec3 spec=F*D*G1(nv,a)*G1(nl,a)/max(.0001,4.*nv);
   sum+=power*energy*((1.-F)*al*nl/PI+min(vec3(4.),spec));
  }
  vec3 F=mix(F0,vec3(1),fres(nv));
  vec3 kd=(1.-F)*al;
  if(h.id==-2)power*=stage==1?.77:.39;
  float prob=m.metal>.99?1.:clamp(dot(F,vec3(1.))/max(.01,dot(F+kd,vec3(1.))),.16,.85);
  diffuse=rng()>prob;
  if(diffuse){
   vec2 q=disk();
   d=basis(N)*vec3(q,sqrt(max(0.,1.-dot(q,q))));
   power*=kd/(1.-prob);
  }else{
   vec3 H=sampleGGX(N,-d,a);
   F=mix(F0,vec3(1),fres(dot(-d,H)));
   d=reflect(d,H);
   power*=F*G1(max(0.,dot(d,N)),a)/prob;
  }
  if(dot(d,m.face)<0.)d=reflect(d,m.face);
  if(max(power.x,max(power.y,power.z))<.004)break;
 }
 return vec4(mix(sum,bg,fog),1);
}
void main(){
 ivec2 xy=ivec2(gl_FragCoord.xy);
 seed=uint(xy.x+xy.y*8192)*1199540897u+uint(iteration)*374761393u+7727u;
 float az=turn-PI/3.;
 float el=sunElev;
 sunDir=vec3(sin(az)*cos(el),sin(el),cos(az)*cos(el));
 vec2 uv=(2.*(vec2(xy)+vec2(rng(),rng()))/size-1.-frame.zw)/frame.xy;
 vec3 o=vec3((1.-lens)*uv,4.);
 vec3 focal=vec3((1.-.0025*lens*focus)*uv,.01*focus);
 o.xy+=aperture*.00125*disk();
 vec3 d=normalize(focal-o);
 vec4 sampleColor=trace(camToWorld(o),camToWorld(d));
 if(any(isnan(sampleColor))||any(isinf(sampleColor)))sampleColor=vec4(0,0,0,1);
 sampleColor.rgb=min(sampleColor.rgb,vec3(14.));
 pixel=iteration==0?sampleColor:mix(texelFetch(average,xy,0),sampleColor,1./float(iteration+1));
}
