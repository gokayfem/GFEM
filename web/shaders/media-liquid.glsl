// The renderer supplies the expanded particle radius in normalized model units.
uniform float radius;
vec3 liquidSurface(vec2 uv,vec3 base){
 float pitch=2./(scale*size.y);
 float span=max(2.1*pitch,1.52*radius);
 float z=zAt(uv);
 // Bilateral local plane regression. Center the moments on the weighted
 // centroid so the fit remains unbiased near silhouettes and occlusions.
 float sum=1.,coverage=0.,total=0.;
 vec3 mean=vec3(0.),moment=vec3(0.);
 vec2 slope=vec2(0.),edge=vec2(0.);
 vec2 dir=vec2(.70710678);
 for(int i=0;i<40;i++){
  float t=(float(i)+.5)/40.;
  dir=mat2(-.73736888,.67549029,-.67549029,-.73736888)*dir;
  vec2 offset=round(dir*sqrt(t)*span/pitch);
  vec2 at=clamp(uv+offset/size,.5/size,1.-.5/size);
  float sampleZ=zAt(at);
  vec3 q=vec3(offset*pitch,sampleZ-z)/span;
  float kernel=(1.-.78*t);
  float keep=step(-5.99,sampleZ)*exp2(-2.4*q.z*q.z);
  float weight=kernel*keep;
  edge-=kernel*dir*(1.-keep);
  total+=kernel;coverage+=weight;sum+=weight;
  mean+=q*weight;
  moment+=weight*q.xxy*q.xyy;
  slope+=weight*q.xy*q.z;
 }
 mean/=sum;
 moment=moment/sum-mean.xxy*mean.xyy;
 slope=slope/sum-mean.xy*mean.z;
 float occ=clamp(coverage/total,0.,1.);
 moment.xz+=vec2(.006);
 float det=max(.00001,moment.x*moment.z-moment.y*moment.y);
 vec2 grad=(moment.zx*slope-moment.y*slope.yx)/det;
 // Incomplete neighborhoods on the outside of the silhouette curl away.
 vec3 n=normalize(vec3(-grad+edge*(5./total),1.));
 vec3 eye=normalize(vec3((.5-uv)*vec2(size.x/size.y,1.)*.42,1.));
 vec3 reflection=reflect(-eye,n);
 float nv=clamp(dot(n,eye),0.,1.);
 float fresnel=.0204+.9796*pow(1.-nv,5.);
 float rim=1.-smoothstep(.48,.90,occ);
 float diffuse=max(0.,dot(n,keyLight));
 float facing=clamp(dot(reflection,keyLight),0.,1.);
 float highlight=exp2((facing-1.)*740.)+ .105*exp2((facing-1.)*76.);
 vec3 sky=skyRadiance(reflection,keyLight,.11);
 vec3 shine=sky*(fresnel+.046)+solarTint(keyLight)*highlight*4.5;
 // Coverage approximates optical thickness. Keep this bounded to the
 // foreground layer instead of leaking colors across holes in the spray.
 float thickness=.25+2.15*occ;
 vec3 transmission=exp(-thickness*vec3(2.25,.88,.58));
 vec3 body=vec3(.003,.046,.068)*(.44+.68*diffuse+.38*n.y);
 body+=transmission*vec3(.025,.20,.27)*(.4+.60*diffuse);
 body+=base*base*vec3(.009,.015,.021);
 body+=vec3(.04,.27,.32)*rim*(.44+.56*diffuse);
 float ev=outdoor?exp2(exposure):1.;
 return film((body*(1.-fresnel)+shine)*ev,1.);
}
