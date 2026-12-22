// Shared shader code: per-frame values, noise, sky, wind, ground colour, shadows.
(function (LL) {
  "use strict";
  // Must match the order of writes in renderer.js (fillFrame).
  LL.FRAME_FLOATS = 392;
  LL.HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
layout(std140) uniform Frame {
  mat4 uVP;      // camera-relative position to jittered clip space
  mat4 uIVP;     // and back
  mat4 uPVP;     // this frame's camera-relative position to last frame's clip space
  mat4 uV;       // view rotation
  mat4 uP;       // projection
  mat4 uSM[4];   // camera-relative position to shadow map
  vec4 uCam;     // camera position, time
  vec4 uSun;     // direction to the main light (sun or moon), 1 for sun
  vec4 uSunC;    // its colour, sun height
  vec4 uRes;     // size, 1/size
  vec4 uSkyZ; vec4 uSkyM; vec4 uSkyH;
  vec4 uSkyS;    // glow round the sun, strength
  vec4 uSkyA;    // tint opposite the sun, strength
  vec4 uAmb;     // light from above, night amount
  vec4 uBnc;     // light from below, lamp strength
  vec4 uFog;     // haze tint, haze density
  vec4 uMist;    // mist density, height, ambient share, cave amount
  vec4 uCloud;   // cover, density, base, thickness
  vec4 uCloudL; vec4 uCloudD;
  vec4 uMisc;    // frame number, exposure, underwater, aurora
  vec4 uShR;     // shadow radii
  vec4 uMap;     // ground map corner x z, 1/size, size
  vec4 uWind;    // direction x z, strength, level-of-detail 0 radius
  vec4 uSunDisc; // true sun direction, disc brightness
  vec4 uMoon;    // moon direction, brightness
  vec4 uLens;    // tan half fov x and y, near, far
  vec4 uPL[16];  // small lights: camera-relative position, radius
  vec4 uPC[16];  // their colours
  vec4 uMisc2;   // number of small lights, quality steps, saturation, contrast
  vec4 uGrade;   // warm tint rgb, vignette
  vec4 uTune;    // texture sharpness bias, shadow push for far trees, size of the finished picture
  vec4 uVeil;    // valley mist: strength, height of its top, reach near the eye, brightness
  vec4 uExtra[2];
};
#define TAU 6.2831853
#define SEA 63.8
#define SHZ 3200.
`;

  LL.LIB = `
uniform sampler2D tNoise;
uniform sampler3D tVol;
uniform sampler2D tMapA;
uniform sampler2D tMapB;
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float h13(vec3 q){q=fract(q*.1031);q+=dot(q,q.zyx+31.32);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float ign(vec2 p,float f){p+=5.588238*mod(f,64.);return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 lin(vec3 c){return pow(c,vec3(2.2));}
float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}

vec3 skyBase(vec3 d){
  float h=max(d.y,0.),t=1.-exp(-h*3.4);
  vec3 c=mix(uSkyH.rgb,uSkyM.rgb,smoothstep(0.,.5,t));
  c=mix(c,uSkyZ.rgb,smoothstep(.3,1.,t));
  vec2 sd=normalize(uSunDisc.xz+vec2(1e-4,0.));
  float az=dot(d.xz,sd)/max(length(d.xz),1e-3),band=exp(-h*5.);
  c=mix(c,uSkyA.rgb,band*pow(clamp(.5-.5*az,0.,1.),1.4)*uSkyA.w);
  float m=clamp(dot(d,uSunDisc.xyz)*.5+.5,0.,1.);
  c+=uSkyS.rgb*uSkyS.w*(pow(m,7.)*.26*band+pow(m,40.)*.27*(.3+.7*band)+pow(m,260.)*.16);
  return c;
}
vec3 fogCol(vec3 d){return skyBase(normalize(vec3(d.x,max(d.y,0.)*.35+.012,d.z)));}

// sway of leaves and grass
vec3 windAt(vec3 p,float w,float ph){
  float t=uCam.w,g=textureLod(tNoise,(p.xz-uWind.xy*t*10.)*.0034,2.).r;
  float s=uWind.z*(.3+1.25*g*g);
  float a=.55+.5*sin(t*(1.5+ph)+p.x*.31+p.z*.27+ph*6.28)+.2*sin(t*4.1+ph*17.+p.x*1.3);
  vec2 d=uWind.xy*a+vec2(-uWind.y,uWind.x)*.3*sin(t*2.3+ph*9.+p.z*.6);
  return vec3(d.x,-.16*a,d.y)*s*w;
}

// colour of living ground at a place
vec3 turfCol(vec2 p){
  vec2 m=(p-uMap.xy)*uMap.z;
  vec4 b=textureLod(tMapB,m,0.),a=textureLod(tMapA,m,0.);
  float n1=textureLod(tNoise,p*.0023,2.).r,n2=textureLod(tNoise,p*.0131+.3,2.).r,n3=textureLod(tNoise,p*.071,2.).r;
  vec3 c=mix(vec3(.084,.114,.036),vec3(.170,.184,.066),clamp(n1*.9+n2*.5-.2,0.,1.));
  c=mix(c,vec3(.262,.226,.094),smoothstep(.45,.85,n2+.25*n3)*.4);
  c=mix(c,vec3(.372,.240,.074),b.r*smoothstep(.15,.75,n2*.6+n3*.4)*.85);
  c=mix(c,vec3(.168,.204,.076),b.g*.7);
  c=mix(c,vec3(.400,.290,.125),b.b*.8);
  c=mix(c,vec3(.140,.182,.080),b.a*.6);
  c=mix(c,vec3(.050,.076,.027),a.b*.5);
  return c;
}
float petals(vec2 p){
  vec4 b=textureLod(tMapB,(p-uMap.xy)*uMap.z,0.);
  return b.g*smoothstep(.36,.66,textureLod(tNoise,p*.037+.11,2.).r+.25*textureLod(tNoise,p*.17,2.).b-.12);
}

float cloudCover(vec2 q){
  q-=uWind.xy*uCam.w*7.;
  float c=textureLod(tNoise,q*.000135,2.).r*.62+textureLod(tNoise,q*.00049+.37,2.).r*.38;
  return smoothstep(1.02-uCloud.x-.2,1.02-uCloud.x+.2,c);
}
float cloudShade(vec3 p){
  float k=smoothstep(.05,.22,uSun.y);
  if(k<=0.)return 1.;
  float t=(uCloud.z+uCloud.w*.3-p.y)/max(uSun.y,.1);
  return 1.-.62*k*cloudCover(p.xz+uSun.xz*t)*min(1.,uCloud.y);
}
`;

  LL.SHADOW = `
uniform sampler2DArrayShadow tShadow;
uniform sampler2DArray tShadowRaw;
uniform sampler2D tTerr;
// long shadows of hills, from the ground map: r is the height the shadow reaches
float hillShade(vec3 p){
  vec2 m=(p.xz-uMap.xy)*uMap.z;
  if(m.x<.004||m.y<.004||m.x>.996||m.y>.996)return 1.;
  vec2 s=textureLod(tTerr,m,0.).rg;
  // this map knows nothing about caverns, so it has no say below ground
  float below=smoothstep(5.,13.,textureLod(tMapA,m,0.).a-p.y);
  return max(below,smoothstep(s.r-4.-s.g*.02,s.r+5.+s.g*.03,p.y));
}
int cascade(vec3 r,out vec3 s){
  for(int i=0;i<4;i++){
    if(uShR[i]<=0.)break;
    s=(uSM[i]*vec4(r,1.)).xyz;
    vec2 e=abs(s.xy-.5);
    if(max(e.x,e.y)<.485&&s.z<1.)return i;
  }
  return -1;
}
// one cheap tap, for mist
float shadow1(vec3 r){
  vec3 s;int i=cascade(r,s);
  float h=hillShade(r+uCam.xyz);
  if(i<0)return h;
  return min(h,texture(tShadow,vec4(s.xy,float(i),s.z-.4/SHZ)));
}
float shadowSoft(vec3 r,vec3 n,float ndl,float rnd,int taps){
  vec3 s;int i=cascade(r,s);
  float hill=hillShade(r+uCam.xyz+n);
  if(i<0)return hill;
  float R=uShR[i],tx=2.*R/float(textureSize(tShadow,0).x);
  float off=tx*(1.+2.2*(1.-ndl))+.02;
  s=(uSM[i]*vec4(r+n*off,1.)).xyz;
  float bias=(.03+.09*float(i))/SHZ,w=1.6/float(textureSize(tShadow,0).x);
  if(taps>8){
    // how far away is whatever blocks the light? further means softer
    float bl=0.,c=0.;
    float sr=min(.9/R,.02);
    for(int k=0;k<6;k++){
      float a=(float(k)+rnd)*2.39996,q=sqrt((float(k)+.5)/6.);
      float z=textureLod(tShadowRaw,vec3(s.xy+vec2(cos(a),sin(a))*q*sr,float(i)),0.).r;
      if(z<s.z-bias){bl+=z;c+=1.;}
    }
    if(c<.5)return hill;
    float gap=(s.z-bl/c)*SHZ;
    w=max(w,clamp(gap*.017,.02,2.4)/(2.*R));
  }
  float v=0.;
  for(int k=0;k<taps;k++){
    float a=float(k)*2.39996+rnd*TAU,q=sqrt((float(k)+.5)/float(taps));
    v+=texture(tShadow,vec4(s.xy+vec2(cos(a),sin(a))*q*w,float(i),s.z-bias));
  }
  v/=float(taps);
  // blend out of the last map
  vec2 e=abs(s.xy-.5);
  if(i==3||uShR[min(i+1,3)]<=0.)v=mix(v,1.,smoothstep(.42,.485,max(e.x,e.y)));
  return min(hill,v);
}
`;
})(window.LL);
