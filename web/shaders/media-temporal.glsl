// Appended to the spatial reconstruction shader, whose entry point is spatial().
layout(location=1) out vec4 depthOut;
uniform highp sampler2D nowDepth,priorDepth,priorColor;
uniform mat3 toPrior;
uniform vec4 currentFrame,priorFrame;
uniform bool validHistory;
void main(){
 spatial();
 ivec2 xy=ivec2(gl_FragCoord.xy);
 float depth=texelFetch(nowDepth,xy,0).r;
 // Pack window depth in three UNORM8 channels. Sky and floor have no
 // physical correspondence. Never store them as valid surfaces.
 // Spatial coverage can extend past the center sample. Only the
 // nonempty fringe borrows the nearest adjacent surface depth.
 if(depth>=1.&&pixel.a>=.004&&length(pixel-texelFetch(scene,xy,0))>.003){
  ivec2 limit=textureSize(nowDepth,0)-1;
  for(int i=0;i<4;i++){
   ivec2 d=i<2?ivec2(2*i-1,0):ivec2(0,2*i-5);
   depth=min(depth,texelFetch(nowDepth,clamp(xy+d,ivec2(0),limit),0).r);
  }
 }
 highp uint n=uint(depth*16777215.);
 depthOut=vec4(vec3(float(n>>16),float((n>>8)&255u),float(n&255u))/255.,depth<1.?1.:0.);
 if(!validHistory||depth>=1.)return;
 vec2 ndc=2.*gl_FragCoord.xy*stepUV-1.;
 vec3 prev=toPrior*vec3((ndc-currentFrame.zw)/currentFrame.xy,(.5-depth)*12.);
 vec2 priorXY=.5*(prev.xy*priorFrame.xy+priorFrame.zw+1.)/stepUV;
 float motion=length(priorXY-gl_FragCoord.xy);
 if(motion<.05||motion>=48.)return;
 float expect=.5-prev.z/12.;
 float tolerance=min(.00075, max(1e-6,stepUV.y/priorFrame.y/5.));
 // Bilinear taps test depth independently at silhouettes/disocclusions.
 vec2 tap=priorXY-.5,frac=fract(tap);
 ivec2 low=ivec2(floor(tap)),hi=textureSize(priorDepth,0);
 vec4 sum=vec4(0.);
 float total=0.,sky=0.;
 vec4 backgrounds=vec4(0.);
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  ivec2 q=low+ivec2(i,j);
  if(any(lessThan(q,ivec2(0)))||any(greaterThanEqual(q,hi)))continue;
  vec4 code=texelFetch(priorDepth,q,0);
  float old=dot(code.rgb,vec3(65536.,256.,1.))*(255./16777215.);
  float w=(i==1?frac.x:1.-frac.x)*(j==1?frac.y:1.-frac.y);
  if(code.a<.5){sky+=w;backgrounds+=w*texelFetch(priorColor,q,0);continue;}
  if(abs(old-expect)>tolerance)continue;
  sum+=texelFetch(priorColor,q,0)*w;
  total+=w;
 }
 if(total<.5)return;
 vec4 mn=pixel,mx=pixel;
 for(int i=0;i<4;i++){
  ivec2 d=i<2?ivec2(2*i-1,0):ivec2(0,2*i-5);
  vec4 c=texelFetch(scene,clamp(xy+d,ivec2(0),hi-1),0);
  mn=min(mn,c);mx=max(mx,c);
 }
 vec4 old=clamp((sum+backgrounds)/(total+sky),mn,mx);
 vec4 delta=abs(old-pixel);
 float change=max(max(delta.r,delta.g),max(delta.b,delta.a));
 float trust=.42*total*(1.-smoothstep(.38,.76,change))*(1.-smoothstep(12.,48.,motion));
 pixel=mix(pixel,old,trust);
}
