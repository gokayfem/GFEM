#version 300 es
precision highp float;
layout(location=0) in vec3 position;
layout(location=1) in vec3 displacement;
layout(location=2) in vec2 fieldRadius;
layout(location=3) in vec3 normal0;
layout(location=4) in vec3 normal1;
layout(location=5) in vec4 irradiance;
out vec4 baked;
uniform float load,low,expand;
uniform bool influence;
uniform mat3 camera;
uniform vec4 frame; // xy scale, zw offset
uniform vec3 center;
uniform float norm,shape,height,pointLimit;
uniform int mode;
out vec3 world,surface,shading,rest,motion;
out float value,radius;
void main(){
 rest=(position-center)*norm;motion=displacement*norm;
 motion*=load;
 world=rest+shape*motion; baked=irradiance;
 shading=camera*mix(normal0,normal1,shape*load);
 value=fieldRadius.x;
 if(influence&&value>=0.)value=.5*load*mix(low,1.,value);
 surface=camera*world;
 radius=fieldRadius.y*norm*expand;
 gl_Position=vec4(surface.xy*frame.xy+frame.zw,-surface.z/6.,1.);
 if(mode==2) gl_PointSize=clamp(radius*frame.y*height,2.,pointLimit);
 if(mode==3) gl_Position=vec4(float((gl_VertexID<<1)&2)*2.-1.,float(gl_VertexID&2)*2.-1.,0.,1.);
}
