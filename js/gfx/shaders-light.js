// Light, sky, clouds, mist, water and the final picture.
(function (LL) {
  "use strict";
  const { HEAD, LIB, SHADOW } = LL;
  const S = LL.SH;

  S.fullV = HEAD + `
out vec2 vUV;
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vUV=p*.5+.5;gl_Position=vec4(p,1.,1.);}`;

  // cloud noise, one slice of a tiling volume at a time
  S.volF = HEAD + `
in vec2 vUV; uniform float uZ; out vec4 o;
vec3 h33(vec3 p,float n){p=mod(p,n);p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float wor(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p);float d=1.;
  for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){vec3 g=vec3(x,y,z),r=g+h33(i+g,n)-f;d=min(d,dot(r,r));}
  return 1.-sqrt(d);}
float per(vec3 p,float n){p*=n;vec3 i=floor(p),f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.);float r=0.;
  for(int k=0;k<8;k++){vec3 g=vec3(k&1,(k>>1)&1,k>>2),h=h33(i+g,n)*2.-1.;vec3 w=mix(1.-u,u,g);r+=dot(h,f-g)*w.x*w.y*w.z;}
  return r;}
void main(){
  vec3 p=vec3(vUV,uZ);
  float pf=per(p,4.)+.5*per(p,8.)+.25*per(p,16.);
  float w=wor(p,4.)*.625+wor(p,8.)*.25+wor(p,16.)*.125;
  float d=wor(p,8.)*.55+wor(p,16.)*.3+wor(p,32.)*.15;
  float pw=clamp((pf*.62+.5),0.,1.);
  pw=clamp(pw+(1.-pw)*(w*1.15-.35),0.,1.);
  o=vec4(pw,d,clamp(pf*.8+.5,0.,1.),1.);
}`;

  // how high the shadow of the hills reaches at each spot on the map
  S.terrF = HEAD + `
in vec2 vUV; uniform sampler2D tMapA; out vec4 o;
void main(){
  vec2 dir=normalize(uSun.xz+vec2(1e-4,0.));float tn=max(uSun.y,.004)/max(length(uSun.xz),.02);
  float best=-500.,at=0.,tx=uMap.w/float(textureSize(tMapA,0).x);
  for(int i=0;i<72;i++){
    float k=float(i),d=tx*(1.6+k*.8+k*k*.028);
    vec2 u=vUV+dir*d*uMap.z;
    if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;
    float h=textureLod(tMapA,u,0.).r-d*tn;
    if(h>best){best=h;at=d;}
  }
  o=vec4(best,at,0.,1.);
}`;

  const CLOUD = `
float cloudD(vec3 p,bool fine){
  float h=(p.y-uCloud.z)/uCloud.w;
  if(h<=0.||h>=1.)return 0.;
  vec2 w=p.xz-uWind.xy*uCam.w*7.;
  float cov=cloudCover(p.xz);
  // the low sun burns a gap for itself
  float ns=max(dot(normalize(p-uCam.xyz),uSunDisc.xyz),0.);
  cov*=1.-.8*pow(ns,22.)*smoothstep(.42,.12,uSunDisc.y);
  if(cov<.02)return 0.;
  float g=smoothstep(0.,.14,h)*(1.-smoothstep(.28+.3*cov,.62+.38*cov,h));
  float b=textureLod(tVol,vec3(w.x,p.y*1.15,w.y)*.00155,0.).r;
  float d=cov*g*1.25-(1.-b)*1.02;
  if(d<=0.)return 0.;
  if(fine){
    // the edges are pulled into wisps, more so on the shaded side below
    vec3 q=vec3(w.x,p.y*1.25,w.y);
    float e=textureLod(tVol,q*.0052+vec3(0.,uCam.w*.0022,0.),0.).g*.58+textureLod(tVol,q.zxy*.0163+vec3(uCam.w*.003,0.,0.),0.).g*.42;
    d-=(1.-e)*(.50+.14*(1.-h))*(1.-smoothstep(.05,.78,d));
  }
  return clamp(d*1.75,0.,1.)*uCloud.y;
}
float hg(float c,float g){float k=g*g;return (1.-k)/(4.*3.14159*pow(1.+k-2.*g*c,1.5));}
vec4 clouds(vec3 ro,vec3 d,int steps,float j,bool fine){
  float lo=uCloud.z,hi=uCloud.z+uCloud.w;
  if(abs(d.y)<.004)return vec4(0.,0.,0.,1.);
  float a=(lo-ro.y)/d.y,b=(hi-ro.y)/d.y,t0=max(min(a,b),0.),t1=max(a,b);
  if(t1<=0.||t0>15000.)return vec4(0.,0.,0.,1.);
  t1=min(t1,t0+1900.);
  float dt=(t1-t0)/float(steps),t=t0+dt*j,T=1.;
  vec3 c=vec3(0.),L=uSunDisc.y>-.09?normalize(vec3(uSunDisc.x,max(uSunDisc.y,.06),uSunDisc.z)):uMoon.xyz;
  float mu=dot(d,L),ph=min(mix(hg(mu,.80),hg(mu,-.12),.40)*5.2,3.6)+.42;
  for(int i=0;i<steps;i++){
    vec3 p=ro+d*t;
    float n=cloudD(p,fine);
    if(n>.004){
      float s=0.;
      for(int k=1;k<=4;k++){float q=float(k)*float(k)*9.+10.;s+=cloudD(p+L*q,false)*(k==1?19.:float(k)*18.);}
      float be=exp(-s*.046)*.72+exp(-s*.0105)*.28,h=(p.y-lo)/uCloud.w;
      vec3 li=uCloudL.rgb*be*ph*(1.-.4*exp(-n*7.))*1.5+uCloudD.rgb*(.42+.62*h);
      float st=exp(-n*dt*.052);
      c+=T*(1.-st)*li;T*=st;
      if(T<.02){T=0.;break;}
    }
    t+=dt;
  }
  // high thin streaks of ice above them all
  if(d.y>.02&&T>.01){
    vec2 q=(ro.xz+d.xz*(1500./(d.y+.05))-uWind.xy*uCam.w*10.)*.00011;q=mat2(uWind.x,-uWind.y,uWind.y,uWind.x)*q*vec2(.5,2.6);
    q+=(textureLod(tNoise,q*.6,3.).rg-.5)*.16;
    float s=textureLod(tNoise,q,2.).r*.62+textureLod(tNoise,q*vec2(2.7,3.4)+.2,1.).r*.38;
    s=smoothstep(.50,.86,s)*smoothstep(.02,.22,d.y)*.42;
    c+=T*s*(uCloudL.rgb*(.42+.16*min(ph,3.))+uCloudD.rgb*.3);T*=1.-s;
  }
  // far clouds sink into the haze
  float fa=exp(-t0*.000165);
  vec3 f=fogCol(d);
  c=mix(f*(1.-T),c,fa);
  float edge=smoothstep(.004,.035,abs(d.y));
  return vec4(c*edge,mix(1.,T,edge));
}
`;
  const ENVUV = `
vec2 envUV(vec3 d){return vec2(atan(d.z,d.x)/TAU+.5,sqrt(clamp(d.y,0.,1.))*.98+.01);}
vec3 envDir(vec2 u){float y=clamp((u.y-.01)/.98,0.,1.);y*=y;float a=(u.x-.5)*TAU,r=sqrt(1.-y*y);return vec3(cos(a)*r,y,sin(a)*r);}`;

  S.cloudF = HEAD + LIB + CLOUD + `
in vec2 vUV; out vec4 o;
uniform sampler2D tSrc; uniform float uKeep; uniform int uSteps;
void main(){
  vec4 q=uIVP*vec4(vUV*2.-1.,1.,1.);
  vec3 d=normalize(q.xyz);
  vec4 c=clouds(uCam.xyz,d,uSteps,ign(gl_FragCoord.xy,uMisc.x),true);
  vec4 p=uPVP*vec4(d*4000.,1.);
  vec2 u=p.xy/p.w*.5+.5;
  if(p.w>0.&&u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){
    vec4 h=textureLod(tSrc,u,0.);
    c=mix(c,h,uKeep);
  }
  o=c;
}`;
  S.envF = HEAD + LIB + CLOUD + ENVUV + `
in vec2 vUV; out vec4 o;
void main(){
  vec3 d=envDir(vUV);
  vec3 c=skyBase(d);
  vec4 k=clouds(vec3(uCam.x,min(uCam.y,uCloud.z-20.),uCam.z),d,11,.5,false);
  o=vec4(c*k.a+k.rgb,1.);
}`;

  const DEPTH = `
uniform sampler2D tDepth;
float lz(float z){return 2.*uLens.z*uLens.w/(uLens.w+uLens.z-(z*2.-1.)*(uLens.w-uLens.z));}
vec3 posAt(vec2 u,float z){vec4 q=uIVP*vec4(u*2.-1.,z*2.-1.,1.);return q.xyz/q.w;}
`;

  // soft darkness in corners
  S.aoF = HEAD + LIB + DEPTH + `
in vec2 vUV; out vec4 o; uniform sampler2D tG1; uniform int uTaps;
void main(){
  float z=textureLod(tDepth,vUV,0.).r;
  if(z>=1.){o=vec4(1.);return;}
  vec3 p=posAt(vUV,z),n=normalize(textureLod(tG1,vUV,0.).xyz*2.-1.);
  float d=lz(z),R=2.6+d*.006,px=min(R/(d*uLens.y)*.5,.16);
  float j=ign(gl_FragCoord.xy,uMisc.x),s=0.,asp=uRes.y/uRes.x;
  p+=n*d*.0012;
  for(int i=0;i<uTaps;i++){
    float a=(float(i)+j)*2.39996+j*TAU,q=(float(i)+.6)/float(uTaps);
    vec2 u=vUV+vec2(cos(a)*asp,sin(a))*q*px;
    float zz=textureLod(tDepth,u,0.).r;
    vec3 v=posAt(u,zz)-p;float vv=dot(v,v),vn=dot(v,n);
    float f=max(R*R-vv,0.)/(R*R);
    s+=f*f*max(vn-.02*d*.02,0.)/(vv+.03);
  }
  o=vec4(clamp(1.-s*(2.6*R/float(uTaps))*.62,0.,1.),0.,0.,1.);
}`;

  const LAMP = `
// stored lamp levels fall evenly in all three colours, so their differences keep the hue
vec3 lampCol(vec3 l){
  float i=max(l.r,max(l.g,l.b));
  if(i<=0.)return vec3(0.);
  vec3 h=clamp(1.-(i-l)*1.12,0.,1.);
  return h*(2.1*pow(i,2.3)+1.5*pow(i,8.))*uBnc.w;
}
float ggx(float nh,float r){float a=r*r;a*=a;float d=nh*nh*(a-1.)+1.;return a/(3.14159*d*d);}
`;

  S.lightF = HEAD + LIB + SHADOW + DEPTH + ENVUV + LAMP + `
in vec2 vUV; out vec4 o;
uniform sampler2D tG0; uniform sampler2D tG1; uniform sampler2D tG2; uniform sampler2D tG3;
uniform sampler2D tSrc2; uniform sampler2D tSrc3; uniform sampler2D tEnv; uniform int uTaps;
vec3 stars(vec3 d){
  float a=uCam.w*.0012;d.xz=mat2(cos(a),sin(a),-sin(a),cos(a))*d.xz;
  vec3 c=vec3(0.);
  for(int k=0;k<2;k++){
    float s=k==0?150.:260.;vec3 q=d*s,i=floor(q),f=fract(q)-.5;
    float h=h13(i+float(k)*31.);
    if(h>.984){
      vec3 off=(vec3(h13(i+3.),h13(i+7.),h13(i+11.))-.5)*.6;
      float r=length(f-off),b=smoothstep(.30,.0,r)*(h-.984)*62.;
      float tw=.7+.3*sin(uCam.w*(1.+4.*h13(i+5.))+h*900.);
      c+=mix(vec3(.7,.82,1.),vec3(1.,.86,.7),h13(i+9.))*b*b*tw*(k==0?1.3:.6);
    }
  }
  float m=smoothstep(.34,.0,abs(dot(d,normalize(vec3(.5,.42,-.76)))+.12*(texture(tVol,d*.7).r-.5)));
  c+=vec3(.05,.055,.085)*m*texture(tVol,d*.9).r*1.4+vec3(.045,.03,.05)*m*m*texture(tVol,d*2.2+.3).b;
  return c;
}
vec3 aurora(vec3 d){
  if(uMisc.w<.01||d.y<.05)return vec3(0.);
  vec3 c=vec3(0.);float t=uCam.w;
  for(int i=0;i<18;i++){
    // sheets at rising heights; light gathers along thin wandering lines
    float h=(float(i)+.5)/18.;vec2 p=d.xz/(d.y+.06)*(1.+h*.42);
    vec2 q=p*.034+vec2(t*.0006,0.)+(textureLod(tNoise,p*.011+vec2(0.,t*.0009),0.).rb-.5)*.10;
    float k=1.-smoothstep(0.,.034,abs(textureLod(tNoise,q,0.).r-.5));
    k*=k*(.35+1.1*textureLod(tNoise,vec2(p.x*.11+p.y*.07,.37+t*.002),0.).b)*exp(-h*2.6)*smoothstep(0.,.12,h);
    c+=k*mix(vec3(.12,.95,.50),vec3(.50,.25,.95),smoothstep(.12,.75,h));
  }
  return c*.075*uMisc.w*smoothstep(.05,.28,d.y);
}
void main(){
  ivec2 ip=ivec2(gl_FragCoord.xy);
  float z=texelFetch(tDepth,ip,0).r;
  vec3 far=posAt(vUV,1.),d=normalize(far);
  if(z>=1.){
    vec3 c;
    if(d.y<0.)c=fogCol(d);
    else{
      c=skyBase(d);
      if(uAmb.w>.01)c+=(stars(d)+aurora(d))*uAmb.w*smoothstep(0.,.22,d.y);
      float s=dot(d,uSunDisc.xyz);
      vec3 disc=vec3(0.);
      disc+=(uSunC.rgb*.45+uSkyS.rgb)*uSunDisc.w*(smoothstep(.99980,.99988,s)*26.+1.3*exp((s-1.)*3600.)+.16*exp((s-1.)*420.));
      float m=dot(d,uMoon.xyz);
      if(m>.9985){
        vec3 u=normalize(cross(uMoon.xyz,vec3(0,1,0))),v=cross(u,uMoon.xyz);vec2 q=vec2(dot(d,u),dot(d,v))/.0215;
        float r=length(q);
        if(r<1.){
          float lit=smoothstep(-.1,.35,q.x*.78+q.y*.3+sqrt(max(0.,1.-r*r))*.42);
          disc+=vec3(.86,.92,1.)*(.05+1.7*lit*(.72+.4*texture(tNoise,q*.11+.4).r))*uMoon.w*smoothstep(1.,.93,r);
        }
      }
      disc+=vec3(.35,.45,.65)*uMoon.w*pow(max(m,0.),900.)*.35;
      c+=disc;
      vec4 k=texture(tSrc2,vUV);
      c=c*k.a+k.rgb;
    }
    o=vec4(c,1.);
    return;
  }
  vec3 R=posAt(vUV,z),P=R+uCam.xyz;float dist=length(R);
  vec4 g0=texelFetch(tG0,ip,0),g1=texelFetch(tG1,ip,0),g2=texelFetch(tG2,ip,0),g3=texelFetch(tG3,ip,0);
  vec3 alb=g0.rgb*g0.rgb,N=normalize(g1.xyz*2.-1.);
  float sky=g2.r,ao=g2.g,ro=g2.b,tr=g3.a;
  bool leaf=g2.a>.17&&g2.a<.5,metal=g2.a>.5;
  // corners, blurred over four taps that share this depth
  float sa=0.,sw=0.,myz=lz(z);
  vec2 hp=1./vec2(textureSize(tSrc3,0));
  for(int i=0;i<4;i++){
    vec2 u=vUV+vec2(i==0?-.75:i==1?.75:i==2?.25:-.25,i==0?.25:i==1?-.25:i==2?.75:-.75)*hp;
    float w=1./(.02+abs(lz(textureLod(tDepth,u,0.).r)-myz)/myz*24.);
    sa+=textureLod(tSrc3,u,0.).r*w;sw+=w;
  }
  float cor=sa/sw;ao*=cor;
  float rnd=ign(gl_FragCoord.xy,uMisc.x);
  vec3 L=uSun.xyz;
  float ndl=dot(N,L),sh=0.;
  if(ndl>0.||leaf){
    sh=shadowSoft(R+L*(g1.w>.5?uTune.y:0.),N,max(ndl,0.),rnd,uTaps)*cloudShade(P)*smoothstep(.0,.12,sky);
    // short shadows of grass and small things, found on screen
    if(uTaps>8&&dist<70.&&sh>.01&&tr<.3){
      float len=.28+dist*.016,oc=1.;
      for(int i=0;i<9;i++){
        vec3 q=R+N*.012*dist*.2+L*len*(float(i)+rnd)/9.;
        vec4 c=uVP*vec4(q,1.);vec2 u=c.xy/c.w*.5+.5;
        if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;
        float a=lz(textureLod(tDepth,u,0.).r),b=c.w,df=b-a;
        if(df>.012+dist*.0006&&df<.30+dist*.012){oc=leaf?.55:.35;break;}
      }
      sh*=mix(oc,1.,smoothstep(45.,70.,dist));
    }
  }
  vec3 sun=uSunC.rgb*sh,c=vec3(0.);
  // under the surface: light thins out and dances
  vec2 mu=(P.xz-uMap.xy)*uMap.z;
  if(P.y<SEA-.1&&sky>.25&&textureLod(tMapA,mu,0.).a<65.5){
    float dp=SEA-P.y;
    vec2 q=P.xz*.031+L.xz*dp*.02;
    float w1=texture(tNoise,q+vec2(uCam.w*.006,uCam.w*.004)).a,w2=texture(tNoise,q*1.31+.4-vec2(uCam.w*.005,-uCam.w*.003)).a;
    float ca=pow(1.-min(w1,w2)*1.25,7.)*3.2;
    sun*=exp(-dp*vec3(.16,.05,.038))*(.62+ca*exp(-dp*.05));
    sky*=exp(-dp*.02);
  }
  c+=alb*sun*(leaf?max(ndl*.72+.2,0.):max(ndl,0.));
  if(leaf){
    float th=pow(clamp(dot(d,L),0.,1.),4.)*1.5+.4*max(-ndl,0.)+.12;
    vec3 tc=alb*mix(vec3(1.2,1.2,.62),vec3(1.2,1.0,.95),smoothstep(.0,.25,alb.r-alb.g));
    c+=tc*sun*tr*th;
  }
  float sk=sky*(.25+.75*sky);
  vec3 up=uAmb.rgb,am=mix(uBnc.rgb*(.55+.45*sk),up,smoothstep(-1.,1.,N.y));
  vec2 sd=normalize(uSunDisc.xz+1e-4);
  am+=uSkyH.rgb*.20*max(dot(N.xz,sd)*.8+.2,0.)*smoothstep(-.12,.2,uSunDisc.y);
  am+=uSunC.rgb*.055*(1.-N.y*N.y)*smoothstep(.02,.3,uSun.y);
  c+=alb*am*sk*ao;
  if(leaf)c+=alb*up*sk*tr*.45;
  c+=alb*mix(vec3(.0065,.0085,.0125),vec3(.026,.040,.043),uMist.w)*(.5+.5*N.y+.4)*ao;
  c+=alb*lampCol(g3.rgb)*mix(1.,ao,.75);
  // moving lights
  int np=int(uMisc2.x);
  for(int i=0;i<np;i++){
    vec3 v=uPL[i].xyz-R;float q=dot(v,v),r=uPL[i].w;
    if(q>r*r)continue;
    float l=sqrt(q),at=1.-q/(r*r);at*=at/(1.+q*.055);
    float k=dot(N,v/max(l,.01));
    c+=alb*uPC[i].rgb*at*(leaf?k*.5+.5:max(k*.85+.15,0.))*mix(1.,ao,.6);
  }
  // sheen
  if(ro<.88){
    vec3 V=-d,H=normalize(V+L);float nv=max(dot(N,V),.02);
    vec3 f0=metal?alb:vec3(.04),F=f0+(max(vec3(1.-ro),f0)-f0)*pow(1.-nv,5.);
    if(ndl>0.)c+=sun*ndl*f0*min(ggx(max(dot(N,H),0.),max(ro,.12)),30.)*.6/(.3+nv);
    vec3 rf=reflect(d,N);rf.y=abs(rf.y);
    vec3 e=textureLod(tEnv,envUV(rf),ro*5.).rgb;
    c=metal?c*.45+e*F*sk*ao*(1.-ro*.3)*1.1:c+e*F*sk*ao*(1.-ro)*.9;
    if(metal)c+=lampCol(g3.rgb)*alb*.5;
  }
  c+=alb*g0.a*g0.a*9.;
  o=vec4(c,1.);
}`;

  // ------------------------------------------------------------------ water
  S.waterV = HEAD + `
layout(location=0) in uvec2 aV;
uniform vec4 uO; uniform vec3 uW;
out vec3 vP; out vec3 vR; out float vS;
void main(){
  uint a=aV.x;vec3 p=vec3(float(a&63u),float((a>>12)&511u),float((a>>6)&63u))*uO.w;
  p.y-=.2;vR=p+uO.xyz;vP=p+uW;vS=float((aV.y>>8)&63u)/60.;
  gl_Position=uVP*vec4(vR,1.);
}`;
  S.waterF = HEAD + LIB + SHADOW + DEPTH + ENVUV + `
in vec3 vP; in vec3 vR; in float vS; out vec4 o;
uniform sampler2D tSrc; uniform sampler2D tEnv; uniform int uSteps;
float wv(vec2 p){
  float t=uCam.w;
  return texture(tNoise,p*.0125+vec2(t*.0042,t*.0026)).r*1.5+texture(tNoise,p.yx*.031+vec2(-t*.0085,t*.0061)).r*.62+texture(tNoise,p*.079+vec2(t*.013,-t*.011)).r*.17;
}
float ggx(float nh,float r){float a=r*r;a*=a;float d=nh*nh*(a-1.)+1.;return a/(3.14159*d*d);}
void main(){
  float dist=length(vR);vec3 d=vR/dist;vec2 uv=gl_FragCoord.xy*uRes.zw;
  float e=.16+dist*.004,k=wv(vP.xz),am=.60*(1.-smoothstep(30.,700.,dist)*.78);
  vec2 g=vec2(wv(vP.xz+vec2(e,0.))-k,wv(vP.xz+vec2(0.,e))-k)/e*am;
  vec3 N=normalize(vec3(-g.x,1.,-g.y));
  bool under=uMisc.z>.5;
  float nv=clamp(abs(dot(N,d)),.0,1.),F=.022+.978*pow(1.-nv,5.);
  // what lies beneath
  float z0=textureLod(tDepth,uv,0.).r;vec3 B=posAt(uv,z0);float thick=length(B)-dist;
  vec2 ur=uv+N.xz*.055*clamp(thick*.35,0.,1.)/(1.+dist*.012);
  float z1=textureLod(tDepth,ur,0.).r;vec3 B1=posAt(ur,z1);
  if(length(B1)<dist){ur=uv;B1=B;z1=z0;}
  thick=max(length(B1)-dist,0.);
  float deep=max(vR.y-B1.y,0.);
  if(z1>=1.){thick=60.;deep=30.;}
  vec3 bot=textureLod(tSrc,ur,0.).rgb;
  float sh=shadow1(vR)*cloudShade(vP);
  vec3 lit=uAmb.rgb*vS+uSunC.rgb*sh*max(uSun.y,.0)*.55;
  vec3 ab=exp(-thick*vec3(.215,.066,.056)),body=mix(vec3(.018,.105,.105),vec3(.006,.045,.066),smoothstep(2.,22.,deep));
  vec3 refr=bot*ab+body*lit*(1.-ab);
  if(under){o=vec4(mix(bot,body*lit,smoothstep(.35,.0,nv))+uSunC.rgb*sh*pow(max(dot(d,uSun.xyz),0.),90.)*1.5,1.);return;}
  // reflection: follow the ray across the screen, else use the sky
  vec3 rd=reflect(d,N);if(rd.y<.015)rd=normalize(vec3(rd.x,.015+abs(rd.y)*.3,rd.z));
  vec3 rc=textureLod(tEnv,envUV(rd),clamp(dist*.0012,0.,2.)).rgb*smoothstep(0.,.9,vS);
  float s=uSunDisc.w*sh;
  if(uSteps>0){
    float j=ign(gl_FragCoord.xy,uMisc.x),t=.25+dist*.01,hit=0.;vec2 hu=vec2(0.);float pt=0.;
    float gr=uSteps>20?1.17:1.3;
    for(int i=0;i<uSteps;i++){
      float st=t*(1.+(gr-1.)*j);
      vec4 c=uVP*vec4(vR+rd*st,1.);
      if(c.w<=0.)break;
      vec2 u=c.xy/c.w*.5+.5;
      if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)break;
      float zs=textureLod(tDepth,u,0.).r;
      if(zs<1.){
        float a=lz(zs),df=c.w-a;
        if(df>0.&&df<st*.55+1.2){
          float lo=pt,hi=st;
          for(int q=0;q<5;q++){float m=(lo+hi)*.5;vec4 c2=uVP*vec4(vR+rd*m,1.);vec2 u2=c2.xy/c2.w*.5+.5;if(c2.w>lz(textureLod(tDepth,u2,0.).r))hi=m;else lo=m;u=u2;}
          hu=u;pt=hi;
          vec2 q=smoothstep(vec2(0.),vec2(.09),u)*(1.-smoothstep(vec2(.91),vec2(1.),u));
          hit=q.x*q.y;break;
        }
      }
      pt=st;t*=gr;t+=.12;
    }
    if(hit>0.){
      vec3 h=textureLod(tSrc,hu,0.).rgb;
      float f=exp(-pt*uFog.w*1.6);
      rc=mix(rc,mix(fogCol(rd),h,f),hit);s*=1.-hit;
    }
  }
  vec3 H=normalize(uSun.xyz-d);
  float rg=mix(.085,.24,smoothstep(10.,700.,dist));
  float sp=min(ggx(max(dot(N,H),0.),rg),90.)*F*2.1*sh*step(0.,uSun.y);
  vec3 c=mix(refr,rc,F)+uSunC.rgb*sp;
  // shore foam
  // soft drifting patches that thin out towards deeper water
  vec2 fl=vec2(uCam.w*.007,-uCam.w*.004);
  float edge=smoothstep(1.3,.0,deep)*step(z0,.99999),n=texture(tNoise,vP.xz*.052+fl,1.).a*.55+texture(tNoise,vP.zx*.021-fl,1.).r*.75;
  float fo=edge*smoothstep(.72,.30,n+.12*sin(uCam.w*.9+deep*5.))*.52;
  c=mix(c,(uAmb.rgb*vS*.85+uSunC.rgb*sh*max(uSun.y,.15)*.42)*.8,clamp(fo,0.,1.)*(1.-smoothstep(90.,260.,dist)));
  o=vec4(c,1.);
}`;

  // ------------------------------------------------------------------ haze, mist and sunbeams
  S.fogF = HEAD + LIB + SHADOW + DEPTH + `
in vec2 vUV; out vec4 o; uniform int uSteps;
float hg(float c,float g){float k=g*g;return (1.-k)/(12.566*pow(1.+k-2.*g*c,1.5));}
// how clear the thin haze leaves the air between two distances along a ray
float air(vec3 d,float a,float b){
  float y0=max(uCam.y+d.y*a-64.,0.)*.0062,y1=max(uCam.y+d.y*b-64.,0.)*.0062;
  float av=abs(y1-y0)<.01?exp(-y0):(exp(-y0)-exp(-y1))/(y1-y0);
  return exp(-uFog.w*max(b-a,0.)*av);
}
// What the valley breathes out: banks of mist that lie level on the water, a few steps deep,
// torn by the wind. lit: how much of the sky above a spot still sees it.
float bank(vec3 p,float t,out float lit){
  lit=1.;
  float a=textureLod(tMapA,(p.xz-uMap.xy)*uMap.z,0.).g;
  if(a<.02)return 0.;
  vec2 w=uWind.xy*uCam.w;
  vec3 q=vec3(p.x-w.x*1.7,p.y*1.5-uCam.w*.2,p.z-w.y*1.7);
  float big=textureLod(tNoise,(p.xz-w*1.1)*.0031,2.).r;
  float n=textureLod(tVol,q*.0078,0.).r*.60+textureLod(tVol,q*.026+.3,0.).g*.40;
  float top=uVeil.y*(.30+1.45*smoothstep(.25,.75,big))*(.55+.45*a),y=p.y-SEA+(n-.5)*top*1.1;
  lit=clamp(y/top,0.,1.);
  return smoothstep(.40,.86,n*.70+big*.42)*(1.-smoothstep(top*.18,top,y))*a*uVeil.x*smoothstep(uVeil.z*.1,uVeil.z,t);
}
void main(){
  float z=textureLod(tDepth,vUV,0.).r;
  vec3 R=posAt(vUV,min(z,.999999)),d=normalize(posAt(vUV,1.));
  float dist=z>=1.?1e5:length(R),j=ign(gl_FragCoord.xy,uMisc.x),T=1.;
  vec3 S=vec3(0.),f=fogCol(d);
  if(uMisc.z>.5){
    // under water
    float k=min(dist,160.);
    vec3 body=vec3(.012,.085,.095)*(uAmb.rgb+uSunC.rgb*max(uSun.y,0.)*.5);
    T=exp(-k*.052);S=body*(1.-T);
    float b=0.;
    for(int i=0;i<10;i++){float t=k*.7*(float(i)+j)/10.;b+=shadow1(d*t)*exp(-t*.05);}
    S+=uSunC.rgb*vec3(.10,.28,.27)*b*.018*pow(max(dot(d,uSun.xyz)*.5+.5,0.),3.);
    o=vec4(S,T);return;
  }
  float mu=dot(d,uSun.xyz),ph=hg(mu,.62)*12.566,cave=uMist.w,sky=z>=1.?1.:0.;
  // sunbeams: how much of the near air the sun reaches
  float reach=min(dist,mix(300.,110.,cave)),beam=0.;int nb=max(uSteps/2,4);
  for(int i=0;i<nb;i++)beam+=shadow1(d*reach*(float(i)+j)/float(nb));
  beam/=float(nb);
  vec3 glow=f*.86+uSunC.rgb*min(ph,5.)*.035*mix(1.,beam,exp(-dist*.0016));
  // the stretch of the ray that lies inside the layer where mist can be
  float lo=SEA-.4,hi=SEA+uVeil.y*2.3,t0=0.,t1=min(dist,2600.);
  if(abs(d.y)>1e-4){float a=(lo-uCam.y)/d.y,b=(hi-uCam.y)/d.y;t0=max(min(a,b),0.);t1=min(t1,max(a,b));}
  else if(uCam.y<lo||uCam.y>hi)t1=-1.;
  float end=min(dist,sky>.5?6000.:dist),at=end;
  vec3 M=vec3(0.);float Tm=1.;
  if(t1>t0&&uVeil.x>1e-4){
    float span=t1-t0,bend=span>160.?2.:1.,sum=0.,wt=0.;
    for(int i=0;i<uSteps;i++){
      float a=(float(i)+j)/float(uSteps),t=t0+span*pow(a,bend),dt=span*bend*pow(max(a,.02),bend-1.)/float(uSteps),lit;
      vec3 r=d*t;float n=bank(r+uCam.xyz,t,lit);
      if(n<1e-5)continue;
      float s=shadow1(r),st=exp(-n*dt);
      // bright where the sun catches a crest, blue-grey in the folds
      vec3 src=(uAmb.rgb*(.42+.50*lit)+f*.16+uSunC.rgb*s*(.045+.030*min(ph,7.))*(.30+.70*lit))*uVeil.w;
      M+=Tm*(1.-st)*src;sum+=t*Tm*(1.-st);wt+=Tm*(1.-st);Tm*=st;
      if(Tm<.02)break;
    }
    if(wt>1e-5)at=min(sum/wt,end);
  }
  // haze before the mist, the mist, then haze behind it
  float A=air(d,0.,at),B=sky>.5?1.:air(d,at,end);
  if(sky>.5&&Tm>.999)A=1.;
  S=(1.-A)*glow+A*(M+Tm*(1.-B)*glow);T=A*Tm*B;
  // fine dust hangs in the caverns, so a sunbeam can be seen
  if(cave>.01){float k=exp(-min(dist,110.)*.0055*cave);S=S*k+(1.-k)*uSunC.rgb*beam*min(ph,6.)*.17;T*=k;}
  o=vec4(S,T);
}`;
  // laid over the picture with blending: result = fog + picture * clearness
  S.fogUpF = HEAD + DEPTH + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc;
void main(){
  vec2 sz=vec2(textureSize(tSrc,0)),p=vUV*sz-.5,b=floor(p),f=p-b;
  float z=lz(textureLod(tDepth,vUV,0.).r),w=0.;vec4 s=vec4(0.);
  for(int i=0;i<4;i++){
    vec2 g=vec2(i&1,i>>1),u=(b+g+.5)/sz,k=mix(1.-f,f,g);
    float q=(k.x*k.y+.002)/(.01+abs(lz(textureLod(tDepth,u,0.).r)-z)/z);
    s+=textureLod(tSrc,u,0.)*q;w+=q;
  }
  o=s/w;
}`;

  // ------------------------------------------------------------------ steadying the picture over time
  S.taaF = HEAD + DEPTH + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform sampler2D tSrc2; uniform vec4 uJit;
vec3 Y(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}
vec3 Z(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
vec3 hist(vec2 u){
  vec2 s=vec2(textureSize(tSrc2,0)),p=u*s,c=floor(p-.5)+.5,f=p-c;
  vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2;
  vec2 a=(c-1.)/s,b=(c+w2/w12)/s,e=(c+2.)/s;
  vec4 r=vec4(textureLod(tSrc2,vec2(b.x,a.y),0.).rgb,1.)*w12.x*w0.y+vec4(textureLod(tSrc2,vec2(a.x,b.y),0.).rgb,1.)*w0.x*w12.y
    +vec4(textureLod(tSrc2,b,0.).rgb,1.)*w12.x*w12.y+vec4(textureLod(tSrc2,vec2(e.x,b.y),0.).rgb,1.)*w3.x*w12.y+vec4(textureLod(tSrc2,vec2(b.x,e.y),0.).rgb,1.)*w12.x*w3.y;
  return max(r.rgb/r.a,0.);
}
void main(){
  // the finished picture can be larger than what is drawn: every frame is drawn a fraction of
  // a pixel to one side, and each finished pixel keeps what lands closest to its own middle
  vec2 sz=uRes.xy,at=(vUV+uJit.xy)*sz,grow=uTune.zw/sz;ivec2 ip=ivec2(floor(at)),mx=ivec2(sz)-1,near=ip;
  float z=1.,ws=0.,ww=0.,best=0.;vec3 wide=vec3(0.);vec3 m1=vec3(0.),m2=vec3(0.),cur=vec3(0.),lo=vec3(1e3),hi=vec3(-1e3);
#ifdef LITE
  for(int k=0;k<5;k++){int x=k==1?1:k==2?-1:0,y=k==3?1:k==4?-1:0;
#else
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
#endif
    ivec2 q=clamp(ip+ivec2(x,y),ivec2(0),mx);
#ifdef LITE
    if(k==0||k==3){float zz=texelFetch(tDepth,q,0).r;if(zz<z){z=zz;near=q;}}
#else
    float zz=texelFetch(tDepth,q,0).r;if(zz<z){z=zz;near=q;}
#endif
    vec3 c=texelFetch(tSrc,q,0).rgb;c=c/(1.+max(c.r,max(c.g,c.b)));c=Y(c);
    vec2 d=(vec2(q)+.5-at)*grow;float w=exp(-1.55*dot(d,d));
    float v=exp(-.42*dot(d,d));cur+=c*w;ws+=w;wide+=c*v;ww+=v;best=max(best,w);m1+=c;m2+=c*c;lo=min(lo,c);hi=max(hi,c);
  }
  cur=clamp(cur/max(ws,1e-5),lo,hi);
#ifdef LITE
  m1/=5.;vec3 sg=sqrt(max(m2/5.-m1*m1,0.))*1.12;
#else
  m1/=9.;vec3 sg=sqrt(max(m2/9.-m1*m1,0.));
#endif
  // follow the nearest thing in the neighbourhood back to where it was
  vec2 nu=(vec2(near)+.5)/sz;
  vec4 p=uPVP*vec4(posAt(nu,z),1.);vec2 mo=p.xy/p.w*.5+.5-(nu-uJit.xy),u=vUV+mo;
  wide/=ww;
  vec3 r=wide;
  if(uJit.z>.5&&p.w>0.&&u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){
    vec3 h=hist(u);h=Y(h/(1.+max(h.r,max(h.g,h.b))));
    float mv=clamp(length(mo*uTune.zw)*.1,0.,1.);
    vec3 e=sg*mix(1.35,1.05,mv)+.0012,dl=h-m1,k=abs(dl/e);float mk=max(k.x,max(k.y,k.z));
    if(mk>1.)h=m1+dl/mk;
    // where the past is no use, for grass in the wind say, take a softer look at the present
    cur=mix(cur,wide,clamp((mk-1.)*.8,0.,1.));
    r=mix(h,cur,clamp(mix(.075,.16,mv)*(.18+.95*best),.012,.5));
  }
  r=max(Z(r),0.);
  o=vec4(r/max(1.-max(r.r,max(r.g,r.b)),.001),1.);
}`;

  S.taaLiteF = S.taaF.replace("precision highp float;", "#define LITE\nprecision highp float;");

  // eyes adjusting to bright and dark
  S.expF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform sampler2D tSrc2; uniform float uRate;
void main(){
  float s=0.,w=0.;
  for(int y=0;y<8;y++)for(int x=0;x<12;x++){
    vec2 u=(vec2(x,y)+.5)/vec2(12.,8.);float k=1.-.55*length((u-.5)*vec2(1.2,1.));
    float l=dot(textureLod(tSrc,u,0.).rgb,vec3(.2126,.7152,.0722));
    s+=log2(clamp(l,.002,12.)+.0015)*k;w+=k;
  }
  float a=exp2(s/w),t=clamp(.485/pow(a+.012,.62),.46,3.6);
  float p=textureLod(tSrc2,vec2(.5),0.).r;
  o=vec4(p<=0.||isnan(p)?t:mix(p,t,uRate));
}`;

  S.downF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform float uFirst;
vec3 s(vec2 u){vec3 c=textureLod(tSrc,u,0.).rgb;return min(c,vec3(60.));}
void main(){
  vec2 t=1./vec2(textureSize(tSrc,0));
  vec3 a=s(vUV+t*vec2(-1,-1)),b=s(vUV+t*vec2(1,-1)),c=s(vUV+t*vec2(-1,1)),d=s(vUV+t*vec2(1,1));
  if(uFirst>.5){
    vec4 w=1./(1.+vec4(max(a.r,max(a.g,a.b)),max(b.r,max(b.g,b.b)),max(c.r,max(c.g,c.b)),max(d.r,max(d.g,d.b))));
    o=vec4((a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.)),1.);return;
  }
  vec3 e=s(vUV),f=s(vUV+t*vec2(-2,0))+s(vUV+t*vec2(2,0))+s(vUV+t*vec2(0,-2))+s(vUV+t*vec2(0,2));
  vec3 g=s(vUV+t*vec2(-2,-2))+s(vUV+t*vec2(2,-2))+s(vUV+t*vec2(-2,2))+s(vUV+t*vec2(2,2));
  o=vec4((a+b+c+d)*.125+e*.125+f*.0625+g*.03125,1.);
}`;
  S.upF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform float uK;
void main(){
  vec2 t=1./vec2(textureSize(tSrc,0));vec3 c=vec3(0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=textureLod(tSrc,vUV+t*vec2(x,y),0.).rgb*(x==0?2.:1.)*(y==0?2.:1.);
  o=vec4(c/16.*uK,1.);
}`;

  S.finalF = HEAD + LIB + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform sampler2D tSrc2; uniform sampler2D tSrc3; uniform sampler2D tDepth; uniform vec4 uFx; // sharpen, blur strength, focus, fade
vec3 agx(vec3 v){
  v=mat3(.842479062,.0423282423,.0423756549,.0784336,.878468636,.0784336,.0792237451,.0791661275,.879142974)*v;
  v=(clamp(log2(max(v,1e-10)),-12.47393,4.026069)+12.47393)/16.5;
  vec3 a=v*v,b=a*a;
  return 15.5*b*a-40.14*b*v+31.96*b-6.868*a*v+.4298*a+.1191*v-.00232;
}
// a gentler toe and shoulder that keeps strong colours strong
vec3 gt(vec3 x){
  const float m=.22,l0=.312,s0=.532,c2=2.13675;
  vec3 w0=1.-smoothstep(vec3(0.),vec3(m),x),w2=step(vec3(m+l0),x),w1=1.-w0-w2;
  vec3 t=m*pow(max(x,1e-5)/m,vec3(1.28)),s=1.-.468*exp(-c2*(x-s0));
  return t*w0+x*w1+s*w2;
}
vec3 get(vec2 u){return max(textureLod(tSrc,u,0.).rgb,0.);}
float lz(float z){return 2.*uLens.z*uLens.w/(uLens.w+uLens.z-(z*2.-1.)*(uLens.w-uLens.z));}
void main(){
  vec2 t=1./vec2(textureSize(tSrc,0)),u=vUV;
  if(uMisc.z>.5)u+=vec2(sin(u.y*16.+uCam.w*1.6),cos(u.x*13.+uCam.w*1.3))*.0022;
  vec3 c=get(u);
  if(uFx.x>0.){
    // sharpen, but never past what the neighbours already hold
    vec3 n=get(u+vec2(0,t.y)),s=get(u-vec2(0,t.y)),e=get(u+vec2(t.x,0)),w=get(u-vec2(t.x,0));
    vec3 lo=min(c,min(min(n,s),min(e,w))),hi=max(c,max(max(n,s),max(e,w)));
    c=clamp(c+(c*4.-n-s-e-w)*uFx.x,lo*.8,hi*1.2);
  }
  if(uFx.y>0.){
    float z=lz(textureLod(tDepth,u,0.).r),co=clamp(abs(z-uFx.z)/z*uFx.y,0.,1.)*13.;
    if(co>.6){
      vec3 a=c;float w=1.;float j=ign(gl_FragCoord.xy,uMisc.x);
      for(int i=0;i<34;i++){
        float r=sqrt((float(i)+.5)/34.),an=float(i)*2.39996+j*TAU;vec2 q=u+vec2(cos(an),sin(an))*r*co*t;
        float zz=lz(textureLod(tDepth,q,0.).r),cc=clamp(abs(zz-uFx.z)/zz*uFx.y,0.,1.)*13.;
        float k=zz<z-1.?smoothstep(r*co-1.5,r*co+1.5,cc):1.;
        vec3 s=get(q);k*=1.+.35*lum(s)/(1.+lum(s));a+=s*k;w+=k;
      }
      c=a/w;
    }
  }
  vec3 bl=textureLod(tSrc2,u,0.).rgb;
  c=mix(c,bl*.2,.075)+max(bl*.2-.9,0.)*.05;
  float ex=textureLod(tSrc3,vec2(.5),0.).r*uMisc.y;
  c*=ex;
  vec2 q=vUV-.5;c*=1.-uGrade.w*smoothstep(.25,.95,length(q*vec2(1.15,1.)));
  c*=uGrade.rgb;
  if(uMisc2.y>.5){
    // half per colour, half by brightness: rich, but a sunset still burns to gold rather than pink
    float y=max(lum(c),1e-4);vec3 a=gt(c*.92),b=c/y*gt(vec3(y*.92)).x;
    c=mix(a,min(b,vec3(1.)),.32);
    c=pow(max(c,0.),vec3(1./2.2));
    float g=lum(c);
    c=pow(max(g+(c-g)*(uMisc2.z*.98),0.),vec3(uMisc2.w*.84));
    c+=(ign(gl_FragCoord.xy,uMisc.x)-.5)/255.;
    o=vec4(clamp(c,0.,1.)*uFx.w,1.);
    return;
  }
  c=agx(c);
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=pow(max(c,0.),vec3(uMisc2.w));
  l=dot(c,vec3(.2126,.7152,.0722));
  c=l+(c-l)*uMisc2.z;
  c=mat3(1.196879,-.0528968518,-.0529716355,-.0980208811,1.15190313,-.0980434501,-.0990297441,-.0989611768,1.15107367)*c;
  c=clamp(c,0.,1.);
  c+=(ign(gl_FragCoord.xy,uMisc.x)-.5)/255.;
  o=vec4(c*uFx.w,1.);
}`;

  // ------------------------------------------------------------------ things in the air
  // drifting petals, leaves and seeds: no memory, every place is worked out from time
  S.petalV = HEAD + LIB + SHADOW + `
out vec3 vC; out vec2 vU; out float vA;
void main(){
  int id=gl_InstanceID,v=gl_VertexID;
  vec2 q=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);
  float a=h11(float(id)*1.37+.5),b=h11(float(id)*2.11+3.),c=h11(float(id)*3.7+9.),e=h11(float(id)*5.3+1.);
  vec3 bx=vec3(76.,40.,76.);float t=uCam.w;
  vec3 p=vec3(a,b,c)*bx+vec3(uWind.x,0.,uWind.y)*t*(1.5+1.6*e)*uWind.z-vec3(0.,t*(.55+.55*e),0.);
  p+=vec3(sin(t*(.7+e)+a*40.),sin(t*1.1+b*30.)*.4,cos(t*(.8+.5*c)+b*40.))*.9;
  p=mod(p-uCam.xyz,bx)-bx*.5;
  vec3 w=p+uCam.xyz;vec2 m=(w.xz-uMap.xy)*uMap.z;
  vec4 r=textureLod(tMapB,m,0.),h=textureLod(tMapA,m,0.);
  float pk=r.g*.95,lf=r.r*.16*h.b+r.r*.05,al=0.,kind=0.;
  if(e<pk){al=1.;}else if(e<pk+lf){al=1.;kind=1.;}else if(e>.985){al=.8;kind=2.;}
  if(w.y<h.a+.3||w.y>h.a+44.||uMist.w>.6||uMisc.z>.5)al=0.;
  float an=t*(1.6+2.4*a)+b*30.,s=kind>1.5?.05:kind>.5?.17:.13;s*=.8+.5*c;
  vec3 n=normalize(vec3(sin(an),cos(an*.7),cos(an*1.3))),u=normalize(cross(n,vec3(.2,.1,1.))),k=cross(n,u);
  vec3 o=p+(u*q.x+k*q.y*.72)*s;
  float ed=1.-smoothstep(28.,38.,length(p.xz));
  vec3 col=kind>1.5?vec3(.95,.93,.86):kind>.5?mix(vec3(.72,.34,.05),vec3(.55,.12,.04),c):mix(vec3(.90,.38,.42),vec3(.98,.74,.70),c);
  float sh=shadow1(p),bk=pow(max(dot(normalize(p),uSun.xyz),0.),3.);
  vC=col*(uAmb.rgb*.9+uSunC.rgb*sh*(.38+.35*abs(dot(n,uSun.xyz))+1.0*bk));
  vU=q;vA=al*ed;
  gl_Position=vA<=0.?vec4(2.,2.,2.,1.):uVP*vec4(o,1.);
}`;
  S.petalF = HEAD + `
in vec3 vC; in vec2 vU; in float vA; out vec4 o;
void main(){float r=length(vU*vec2(1.,1.+.35*vU.x));if(r>.98)discard;o=vec4(vC*(1.-.25*r),vA);}`;

  // sunlit dust by day, fireflies by night
  S.moteV = HEAD + LIB + SHADOW + `
uniform float uFly;
out vec3 vC; out vec2 vU;
void main(){
  float i=float(gl_InstanceID);int v=gl_VertexID;
  vec2 q=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);
  vec3 h=vec3(h11(i*1.31+.7),h11(i*2.17+4.),h11(i*3.91+8.));float e=h11(i*7.7),t=uCam.w;
  vec3 bx=uFly>.5?vec3(90.,16.,90.):vec3(34.,20.,34.);
  vec3 p=h*bx+vec3(sin(t*.31+e*50.),sin(t*.43+e*70.),cos(t*.27+e*60.))*(uFly>.5?3.2:1.3)+vec3(uWind.x,0.,uWind.y)*t*(uFly>.5?0.:.5);
  if(uFly>.5){
    vec2 xz=mod(p.xz-uCam.xz,bx.xz)-bx.xz*.5;vec2 w=xz+uCam.xz;
    vec4 a=textureLod(tMapA,(w-uMap.xy)*uMap.z,0.);
    p=vec3(xz.x,max(a.a,SEA)+1.+h.y*7.+sin(t*.5+e*40.)-uCam.y,xz.y);
    float bl=smoothstep(.1,.9,sin(t*(.8+e)+e*90.)*.5+.5),on=(a.a>66.?1.:.0)*step(e,.35+.6*a.b);
    vC=mix(vec3(1.,.82,.28),vec3(.55,1.,.42),h.x)*bl*on*uAmb.w*4.*(1.-uMist.w)*(1.-smoothstep(34.,45.,length(p.xz)));
  }else{
    p=mod(p-uCam.xyz,bx)-bx*.5;
    float sh=shadow1(p),mu=max(dot(normalize(p),uSun.xyz),0.);
    vC=uSunC.rgb*sh*(.05+.55*pow(mu,6.))*(1.-smoothstep(12.,17.,length(p)))*(.4+.6*e)*(1.+2.*uMist.w);
    if(uMist.w>.4)vC+=mix(vec3(.05,.5,.45),vec3(.5,.35,.1),step(.6,e))*uMist.w*.35*(.5+.5*sin(t*1.3+e*80.));
  }
  vU=q;
  float d=length(p),s=uFly>.5?.10+.0022*d:.012+.0012*d;
  vec4 c=uVP*vec4(p,1.);
  c.xy+=q*s*vec2(1./uLens.x,1./uLens.y);
  gl_Position=dot(vC,vec3(1.))<.002?vec4(2.,2.,2.,1.):c;
}`;
  S.moteF = HEAD + `
in vec3 vC; in vec2 vU; out vec4 o;
void main(){float r=dot(vU,vU);if(r>1.)discard;float k=1.-r;o=vec4(vC*k*k*(1.+3.*pow(k,8.)),0.);}`;

  // halo of each lantern, seen from far away
  S.haloV = HEAD + `
layout(location=0) in vec4 iP; layout(location=1) in vec3 iC;
uniform float uK;
out vec3 vC; out vec2 vU; out float vZ;
void main(){
  int v=gl_VertexID;vec2 q=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);
  vec3 p=iP.xyz-uCam.xyz;float d=length(p);
  float s=iP.w*(1.3+.0065*d);
  float fl=.92+.08*sin(uCam.w*5.+iP.x*3.+iP.z*7.);
  vC=pow(iC,vec3(1.6))*uK*fl*exp(-d*uFog.w*.9)*smoothstep(4200.,2200.,d);vU=q;
  vec4 c=uVP*vec4(p*(1.-min(1.2/d,.5)),1.);vZ=c.w;
  c.xy+=q*s*vec2(1./uLens.x,1./uLens.y);
  gl_Position=c;
}`;
  S.haloF = HEAD + `
in vec3 vC; in vec2 vU; in float vZ; out vec4 o;
void main(){float r=length(vU);if(r>1.)discard;float k=1.-r;o=vec4(vC*(k*k*.32+pow(k,7.)*1.7),0.);}`;

  // chimney smoke and waterfall spray
  S.puffV = HEAD + LIB + SHADOW + `
layout(location=0) in vec4 iP; // source, kind (0 smoke, 1 spray)
out vec4 vC; out vec2 vU; out vec3 vR;
void main(){
  int v=gl_VertexID%6,n=gl_VertexID/6;vec2 q=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:-1.);
  float k=iP.w,ph=fract(iP.x*.37+iP.z*.71),sp=k>.5?.23:.085,a=fract(uCam.w*sp+(float(n)+ph)/8.);
  float r=h11(float(n)*3.1+iP.x),r2=h11(float(n)*5.3+iP.z+floor(uCam.w*sp+(float(n)+ph)/8.));
  vec3 p=iP.xyz-uCam.xyz;
  float s;
  if(k>.5){p+=vec3((r-.5)*7.+uWind.x*a*3.,a*7.*(1.-a*.45),(r2-.5)*7.+uWind.y*a*3.);s=1.6+a*5.5;}
  else{p+=vec3(uWind.x*a*a*13.*uWind.z+(r-.5)*a*2.2,a*15.,uWind.y*a*a*13.*uWind.z+(r2-.5)*a*2.2);s=.5+a*3.1;}
  float d=length(p);
  float al=(k>.5?.15:.20)*smoothstep(0.,.12,a)*(1.-a)*(1.-smoothstep(300.,460.,d))*smoothstep(1.,6.,d);
  float sh=shadow1(p),mu=max(dot(normalize(p),uSun.xyz),0.);
  vC=vec4((uAmb.rgb*.85+uSunC.rgb*sh*(.22+.6*pow(mu,5.)))*(k>.5?1.1:.82),al);vU=q;vR=p;
  vec4 c=uVP*vec4(p,1.);c.xy+=q*s*vec2(1./uLens.x,1./uLens.y);
  gl_Position=al<=.001?vec4(2.,2.,2.,1.):c;
}`;
  S.puffF = HEAD + LIB + `
in vec4 vC; in vec2 vU; in vec3 vR; out vec4 o;
void main(){float r=length(vU);if(r>1.)discard;float n=texture(tNoise,vU*.09+vR.xy*.004).r;float a=vC.a*smoothstep(1.,.15,r+.5*(n-.5));o=vec4(vC.rgb*a,a);}`;

  // a lit beacon sends a soft column of light up
  S.beamV = HEAD + `
uniform vec4 uB; // place relative to camera, strength
out vec2 vU; out float vK;
void main(){
  int v=gl_VertexID;vec2 q=vec2(v==1||v==2||v==4?1.:-1.,v==2||v==4||v==5?1.:0.);
  vec2 s=normalize(vec2(-uB.z,uB.x)+1e-4);float d=length(uB.xz);
  vec3 p=uB.xyz+vec3(s.x,0.,s.y)*q.x*(2.2+d*.0065)*(1.+q.y*1.4)+vec3(0.,q.y*620.,0.);
  vU=q;vK=uB.w;gl_Position=uVP*vec4(p,1.);
}`;
  S.beamF = HEAD + LIB + `
in vec2 vU; in float vK; out vec4 o;
void main(){
  float k=1.-abs(vU.x),n=texture(tNoise,vec2(vU.x*.05,vU.y*1.7-uCam.w*.02)).r;
  float a=(k*k*.26+pow(k,6.)*.4)*pow(1.-vU.y,1.5)*(.6+.6*n)*vK;
  o=vec4(mix(vec3(1.,.72,.36),vec3(1.,.93,.78),k)*a*(.35+.75*uAmb.w),0.);
}`;
})(window.LL);
