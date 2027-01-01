#version 300 es
precision highp float;
uniform highp sampler2D scene;
uniform vec2 stepUV;
out vec4 pixel;

// The post buffer is display-referred with binary coverage. Its empty pixels
// are transparent black. Interpolate all four channels in premultiplied space.
float contrast(vec4 c){
 return dot(c,vec4(.24,.59,.17,.45));
}
float sampleEdge(vec2 uv){return contrast(textureLod(scene,uv,0.));}
void main(){
 vec2 uv=gl_FragCoord.xy*stepUV;
 vec2 x=vec2(stepUV.x,0.),y=vec2(0.,stepUV.y);
 vec4 center=textureLod(scene,uv,0.);
 float c=contrast(center);
 float n=sampleEdge(uv+y),s=sampleEdge(uv-y);
 float e=sampleEdge(uv+x),w=sampleEdge(uv-x);
 float lo=min(c,min(min(n,s),min(e,w)));
 float hi=max(c,max(max(n,s),max(e,w)));
 float span=hi-lo;
 pixel=center;
 // Skip smooth areas, post grain and low contrast field interpolation.
 if(span<max(.039,.065*hi))return;
 float ne=sampleEdge(uv+x+y),nw=sampleEdge(uv-x+y);
 float se=sampleEdge(uv+x-y),sw=sampleEdge(uv-x-y);
 float h=2.*abs(n+s-2.*c)+abs(ne+se-2.*e)+abs(nw+sw-2.*w);
 float v=2.*abs(e+w-2.*c)+abs(ne+nw-2.*n)+abs(se+sw-2.*s);
 bool horizontal=h>=v;
 vec2 tangent=horizontal?x:y;
 vec2 across=horizontal?y:x;
 float a=horizontal?n:e,b=horizontal?s:w;
 if(abs(b-c)>abs(a-c)){a=b;across=-across;}
 float gradient=abs(c-a);
 if(gradient<.18*span)return;
 // Follow the local edge from the midpoint between the two texels.
 // The nearer end and its sign determine which side loses coverage.
 vec2 mid=uv+.5*across;
 float average=.5*(a+c),band=.26*gradient;
 float left=10.,right=10.,dl=0.,dr=0.;
 const float reach[5]=float[5](1.,2.,3.5,5.5,8.);
 for(int k=0;k<5;k++){
  vec2 d=tangent*reach[k];
  if(left==10.){
   dl=sampleEdge(mid-d)-average;
   if(abs(dl)>band)left=reach[k];
  }
  if(right==10.){
   dr=sampleEdge(mid+d)-average;
   if(abs(dr)>band)right=reach[k];
  }
  if(left<10.&&right<10.)break;
 }
 float offset=(left<right?dl:dr)*(c-average)<0.?.5-min(left,right)/(left+right):0.;
 // Equal-length 45 degree steps need a local coverage estimate too. Keep
 // one-pixel members and highlights intact when surrounded on both sides.
 float disagreement=abs(c-.25*(n+s+e+w))/span;
 float subpixel=.14*smoothstep(.25,.5,disagreement);
 if((horizontal?min(abs(n-c),abs(s-c)):min(abs(e-c),abs(w-c)))>.6*span)offset=min(offset,.19);
 pixel=textureLod(scene,uv+across*max(offset,subpixel),0.);
}
