#version 300 es
precision highp float;
uniform highp sampler2D image,depth;
uniform vec2 size;
uniform float scale;
uniform int stage,debug;
out vec4 pixel;
uniform vec3 keyLight;
uniform bool outdoor,meter,bloom;
uniform bool matte;
uniform float exposure,haze;
uniform bool showFloor,floorShadows;
uniform mat3 floorCamera,floorLight;
uniform vec4 floorFrame;
uniform vec3 floorExtent;
uniform highp sampler2D floorMap;
/*sky*/
vec3 decode(vec3 v){return (exp2(v*8.)-1.)*.125;}
vec3 film(vec3 x,float ev){
 x=max(vec3(0.),x*ev);
 return pow(clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.),vec3(1./2.2));
}
float zAt(vec2 uv){return 12.*(.5-texture(depth,uv).r);}
vec4 bg(vec2 uv){
 if((stage!=3&&debug>=3)||stage==2)return vec4(0,0,0,1);
 if(stage==3)return vec4(0);
 if(stage==1&&matte)return vec4(.929,.945,.959,1.);
 vec2 p=(uv-.5)*vec2(size.x/size.y,1.);
 float halo=exp(-2.7*dot(p,p));
 float sky=exp(-2.*length(p-vec2(-.61,.58)));
 float ground=showFloor?0.:exp(-3.*p.x*p.x-280.*pow(abs(p.y+.393),2.));
 vec3 rgb=stage==1?vec3(.76,.80,.83)+.17*halo+.07*sky-.10*ground:
   vec3(.013,.024,.048)+vec3(.108,.169,.197)*halo+vec3(.06,.12,.16)*sky-.046*ground;
 return vec4(rgb,1);
}
float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711,.005837))))-.5;}
// Reconstruct blocker height above the receiver, including the receiver's
// slope in the light map. The floor itself is never a shadow caster.
float heightOnFloor(vec2 uv,vec3 q){
 vec2 sizeMap=vec2(textureSize(floorMap,0));
 vec2 xy=4.*((floor(uv*sizeMap)+.5)/sizeMap-.5);
 float z=12.*(.5-texture(floorMap,uv).r);
 return z< -5.99?0.:dot(vec3(xy,z)-q,floorLight[2]);
}
float floorOcclusion(vec3 pos){
 vec3 q=floorLight*pos;
 vec2 uv=q.xy*.25+.5;
 if(max(abs(q.x),abs(q.y))>1.94)return 0.;
 // Estimate the penumbra with a small central blocker search, then
 // sample a rotated disk. Near the feet use a narrow contact edge.
 float blocker=0.;
 for(int i=0;i<4;i++){
  vec2 v=vec2(i%2,i/2)-.5;
  blocker+=max(0.,heightOnFloor(uv+.003*v,q));
 }
 float radius=.0018+.010*smoothstep(0.,1.6,blocker);
 float a=6.283185*grain(gl_FragCoord.xy);
 vec2 dir=vec2(cos(a),sin(a));
 float sum=0.;
 for(int i=0;i<12;i++){
  dir=mat2(-.73736888,.67549029,-.67549029,-.73736888)*dir;
  vec2 at=uv+dir*radius*sqrt((float(i)+.5)/12.);
  sum+=smoothstep(.0001,.003,heightOnFloor(at,q));
 }
 return sum/12.;
}
vec3 groundPlane(vec2 uv,vec3 background,float ev,vec3 scatter){
 // The orthographic viewing ray intersects world Z = -extent.z. Use the
 // exact model framing so pan, roll and portrait crops move the floor too.
 vec2 xy=(2.*uv-1.-floorFrame.zw)/floorFrame.xy;
 mat3 inverseView=transpose(floorCamera);
 vec3 point=inverseView*vec3(xy,0.),ray=inverseView[2];
 vec3 pos=point-ray*((point.z+floorExtent.z)/ray.z);
 float distanceXY=length(pos.xy);
 float fade=smoothstep(.01,.16,ray.z)*(1.-smoothstep(1.18,stage==4?4.:6.,distanceXY));
 if(fade<=0.)return background;
 float cosine=dot(floorCamera[2],keyLight);
 float direct=smoothstep(.01,.23,cosine);
 float shadow=floorShadows&&direct>0.?floorOcclusion(pos):0.;
 vec2 footprint=pos.xy/(floorExtent.xy+.18);
 float pool=exp(-1.28*dot(footprint,footprint));
 vec3 base=stage==1?vec3(.43,.46,.49):stage==4?vec3(.037,.047,.061):vec3(.023,.032,.047);
 vec3 ambient=vec3(.45,.52,.60)*(1.-.40*pool);
 vec3 sun=vec3(.86,.79,.70)*(.48+.50*max(cosine,0.))*direct*(1.-shadow);
 vec3 floorColor=film(base*(ambient+sun)*(1.-.16*pool)+scatter,ev);
 return mix(background,floorColor,fade);
}
uniform bool liquid;
/*liquid*/
void main(){
 vec2 uv=gl_FragCoord.xy/size;
 vec4 src=texture(image,uv);
 pixel=src.a<.5?bg(uv):src;
 if(debug>0)return;
 float shade=1.,bevel=0.;
 if(src.a>.5&&!liquid){
  vec2 stepUV=1./size;
  float z=zAt(uv),r=.14;
  float occlusion=0.;
  // Reject the slope of a continuous local plane. Use the smaller of
  // one-sided derivatives across steep creases and silhouettes.
  vec2 a=vec2(zAt(uv+vec2(stepUV.x,0.)),zAt(uv+vec2(0.,stepUV.y)))-z;
  vec2 b=z-vec2(zAt(uv-vec2(stepUV.x,0.)),zAt(uv-vec2(0.,stepUV.y)));
  vec2 slope=mix(a,b,lessThan(abs(b),abs(a)));
  float pitch=2./(scale*size.y);
  vec3 n=normalize(vec3(-slope,pitch));
  vec2 dir=vec2(.707,.707);
  for(int i=0;i<12;i++){
   dir=mat2(-.737,.675,-.675,-.737)*dir;
   float t=(float(i)+1.)/12.;
   vec2 offset=round(dir*max(1.5,r*t*t/pitch));
   float dz=zAt(uv+stepUV*offset)-z;
   vec3 delta=vec3(offset*pitch,dz);
   float len=length(delta);
   occlusion+=max(0.,dot(n,delta)/len-.07)*(1.-smoothstep(.04,.42,len));
  }
  shade=max(.35,1.-occlusion*.156);
  vec2 lip=max((b-a)/pitch,vec2(0));
  bevel=.18*smoothstep(.58,2.4,max(lip.x,lip.y));
 }
 if(outdoor){
  vec3 scatter=vec3(0);
  float ev=exp2(exposure);
  if(meter){
   vec4 avg=textureLod(image,vec2(.5),16.);
   float lum=dot(decode(avg.rgb/max(avg.a,.005)),vec3(.21,.72,.07));
   ev*=clamp(sqrt(.23/max(.01,lum)),.69,1.56);
  }
  if(bloom){
   for(int i=0;i<3;i++){
    vec3 light=textureLod(image,uv,float(i)+log2(size.y*.006)).rgb;
    scatter+=.055*max(vec3(0),decode(light)-.76);
   }
  }
  if(src.a>.5)pixel.rgb=film(decode(src.rgb)*shade+scatter,ev)+bevel*.55;
  else if(stage==4){
   vec2 p=(uv-.5)*vec2(size.x/size.y,1.);
   vec3 dir=normalize(vec3(p.x,.11+p.y,-1.));
   vec3 sky=workshop?hallLight(dir,.24):atmosphere(dir,keyLight);
   sky=mix(sky,vec3(.54,.62,.71),haze*exp(-7.*abs(dir.y)));
   pixel.rgb=film(sky*.44+scatter,ev);
  }else if(stage!=3)pixel.rgb+=film(scatter,ev);
  if(showFloor&&src.a<.5)pixel.rgb=groundPlane(uv,pixel.rgb,ev,scatter);
 }else pixel.rgb=pixel.rgb*shade+bevel*(matte?.15:1.);
 if(liquid&&src.a>.5)pixel.rgb=liquidSurface(uv,pixel.rgb);
 if(!matte&&pixel.a>0.&&stage!=2)pixel.rgb+=grain(gl_FragCoord.xy)*.009;
}
