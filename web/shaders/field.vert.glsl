#version 300 es
precision highp float;
// A reusable reference facet. Three mat3 attributes contain shape
// functions and parametric derivatives, in groups of three nodes.
layout(location=0) in vec2 uv;
layout(location=1) in mat3 W;
layout(location=4) in mat3 R;
layout(location=7) in mat3 S;
layout(location=10) in uvec3 i0;
layout(location=11) in uvec3 i1;
layout(location=12) in uvec3 i2;
layout(location=13) in float shade;
layout(location=14) in float mask;
flat out highp int edges;
uniform highp sampler2D nodes;
uniform int count;
uniform vec3 a,b,c,scale;
uniform vec2 offset;
out vec2 st;
out vec3 normal;
flat out float faceShade;
flat out vec4 corner;
flat out vec4 mid;
flat out float interior;
vec4 readNode(uint i){
 return texelFetch(nodes,ivec2(i&255u,i>>8),0);
}
void main(){
 vec4 first=readNode(i0.x);
 vec3 p=first.xyz,dr=vec3(0),ds=dr;
 corner=vec4(first.w,0.,0.,0.);mid=vec4(0.);interior=0.;
 // Difference from the first node improves translation invariance.
 for(int k=1;k<9;k++){
  if(k>=count)break;
  int j=k/3,l=k%3;
  uint i=j==0?i0[l]:(j==1?i1[l]:i2[l]);
  vec4 q=readNode(i);
  vec3 x=q.xyz-first.xyz;
  p+=W[j][l]*x;dr+=R[j][l]*x;ds+=S[j][l]*x;
  if(k<4)corner[k]=q.w;
  else if(k<8)mid[k-4]=q.w;
  else interior=q.w;
 }
 vec3 n=cross(dr,ds);
 normal=vec3(dot(a,n),dot(b,n),dot(c,n));
 vec3 camera=vec3(dot(a,p),dot(b,p),dot(c,p));
 gl_Position=vec4(camera*scale+vec3(offset,0),1.);
 edges=int(mask);faceShade=shade;st=uv;
}
