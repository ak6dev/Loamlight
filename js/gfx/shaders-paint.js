// Shaders that run once at start-up and paint the game's own surface textures.
(function (LL) {
  "use strict";
  const { HEAD } = LL;
  const S = (LL.SH = LL.SH || {});

  // r soft clouds, g distance to the nearest stone, b fine grain, a distance to the stone's edge.
  // Everything wraps, so the picture can be laid side by side for ever.
  S.noiseF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; // random numbers for the grid points, 256 to a row
float at(int base,int P,ivec2 c){c=ivec2(c.x%P,c.y%P);int i=base+c.x+c.y*P;return texelFetch(tSrc,ivec2(i&255,i>>8),0).r;}
float hs(int P,ivec2 c){c=ivec2(c.x%P,c.y%P);vec3 q=fract(vec3(c.xyx)*vec3(.1031,.1030,.0973)+float(P)*.137);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec4 grid(int P,vec2 u,out ivec2 c){vec2 x=u*float(P),i=floor(x),f=x-i;c=ivec2(i);f=f*f*(3.-2.*f);return vec4((1.-f.x)*(1.-f.y),f.x*(1.-f.y),(1.-f.x)*f.y,f.x*f.y);}
float val(int base,int P,vec2 u){ivec2 c;vec4 w=grid(P,u,c);return dot(w,vec4(at(base,P,c),at(base,P,c+ivec2(1,0)),at(base,P,c+ivec2(0,1)),at(base,P,c+ivec2(1,1))));}
float fine(int P,vec2 u){ivec2 c;vec4 w=grid(P,u,c);return dot(w,vec4(hs(P,c),hs(P,c+ivec2(1,0)),hs(P,c+ivec2(0,1)),hs(P,c+ivec2(1,1))));}
void main(){
  vec2 u=fract(vUV-.5/256.+1.);
  float s=val(0,4,u)*.5+val(16,8,u)*.275+val(80,16,u)*.15125+val(336,32,u)*.0831875;
  s=(s/1.0094375-.5)*1.75+.5;
  float f=(val(1360,64,u)*.5+val(5456,128,u)*.3+fine(256,u)*.22+fine(512,u)*.16)/1.18;
  vec2 x=u*24.,g=floor(x);float d1=9.,d2=9.;
  for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){
    ivec2 c=(ivec2(g)+ivec2(i,j)+24)%24;int k=c.x+c.y*24;
    vec2 q=vec2(texelFetch(tSrc,ivec2((21840+k)&255,(21840+k)>>8),0).r,texelFetch(tSrc,ivec2((22416+k)&255,(22416+k)>>8),0).r);
    float d=length(g+vec2(i,j)+.12+.76*q-x);
    if(d<d1){d2=d1;d1=d;}else if(d<d2)d2=d;
  }
  o=clamp(vec4(s,d1,(f-.5)*1.79+.5,d2-d1),0.,1.);
}`;

  // first pass of the surfaces made from noise: r tone, g height, b a mask of its own meaning
  S.surfF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform int uKind;
vec4 T(vec2 u){return texture(tSrc,u);}
void main(){
  vec2 u=vUV;float tone=.5,h=0.,m=0.;
  vec2 w=T(u*2.).rb-.5;
  if(uKind==1){                       // rock: chipped faces, fine cracks
    vec2 v=u+w*.05;
    float n=T(v*2.).r*.5+T(v*5.+.3).r*.3+T(v*3.).b*.2;
    float c1=smoothstep(.0,.09,T(v+w.yx*.04).a),c2=smoothstep(.0,.13,T(v*2.+.37).a),big=T(u+.6).r;
    c2=mix(1.,c2,smoothstep(.45,.62,big));
    h=n*.62+c1*.16+c2*.10+T(u*6.).b*.07;
    tone=.5+(n-.5)*.85+(T(u*7.).b-.5)*.30;tone*=mix(.62,1.,c1)*mix(.76,1.,c2);m=c1*c2;
  }else if(uKind==2){                 // old bark: deep furrows that join and part
    float a=T(vec2(u.x*3.,u.y)+w*.02).r,b=T(vec2(u.x*7.+.2,u.y*2.)+w*.03).r,g=T(vec2(u.x*10.,u.y*2.)).b;
    float f1=smoothstep(.0,.13,abs(a-.5)),f2=smoothstep(.0,.10,abs(b-.47));
    h=f1*.62+f2*.20*f1+g*.16;tone=.24+.46*f1*(.72+.28*f2)+(g-.5)*.34+(T(u+.3).r-.5)*.24;m=f1;
  }else if(uKind==3){                 // fir bark: thick scales, darker between
    vec2 v=vec2(u.x,u.y)+w*vec2(.03,.05);
    vec4 q=T(v),q2=T(v*2.+.41);
    float e=smoothstep(.02,.24,q.a),e2=smoothstep(.0,.2,q2.a),g=T(vec2(u.x*6.,u.y*3.)).b;
    h=e*.6+e2*.16*e+(1.-q.g)*.18+g*.10;tone=.20+.44*e*(.75+.25*e2)+(g-.5)*.32+(T(u*3.+.1).r-.5)*.34;m=e;
  }else if(uKind==4){                 // pale bark: papery, with dark dashes across it
    float s=T(vec2(u.x*2.,u.y*14.)+w*.02).r,big=T(vec2(u.x*2.+.3,u.y*3.)).r,g=T(vec2(u.x*2.,u.y*16.)).b;
    float d=smoothstep(.70,.84,s)*smoothstep(.35,.6,T(u*3.+.7).r),k=smoothstep(.80,.93,big);
    h=.5-d*.30-k*.45+(g-.5)*.10;tone=.80+(g-.5)*.22+(T(u*2.).r-.5)*.22-d*.62-k*.66;m=max(d,k);
  }else if(uKind==5){                 // blush bark: long ribs that wind round the trunk
    vec2 v=vec2(u.x*4.+u.y*2.,u.y);
    float a=T(v+w*.03).r,b=T(vec2(v.x*2.+.3,v.y*2.)).r,g=T(vec2(u.x*9.+u.y*3.,u.y*2.)).b;
    float r=smoothstep(.0,.16,abs(a-.5)),l=smoothstep(.74,.86,T(vec2(u.x*3.,u.y*17.)).r);
    h=r*.52+b*.22+g*.12-l*.10;tone=.28+.36*r+(b-.5)*.36+(g-.5)*.26+l*.20;m=r;
  }
  o=vec4(tone,h,m,1.);
}`;

  // second pass: turn height into slopes. out: tone, slope x, slope y, mask
  S.surfNF = HEAD + `
in vec2 vUV; out vec4 o; uniform sampler2D tSrc; uniform float uUp;
float h(vec2 u){return texture(tSrc,u).g;}
void main(){
  vec2 t=1./vec2(textureSize(tSrc,0)),x=vec2(t.x,0.),y=vec2(0.,t.y);vec4 c=texture(tSrc,vUV);
  float dx=(h(vUV+x)-h(vUV-x))*2.+h(vUV+x+y)-h(vUV-x+y)+h(vUV+x-y)-h(vUV-x-y);
  float dy=(h(vUV+y)-h(vUV-y))*2.+h(vUV+y+x)-h(vUV-y+x)+h(vUV+y-x)-h(vUV-y-x);
  vec3 n=normalize(vec3(-vec2(dx,dy)*uUp,1.));
  o=vec4(clamp(c.r,0.,1.),n.xy*.5+.5,c.b);
}`;
})(window.LL);
