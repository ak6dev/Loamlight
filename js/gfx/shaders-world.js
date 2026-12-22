// Shaders for everything solid. Each writes colour, normal, light and material
// into four targets; the lighting itself happens later in shaders-light.js.
(function (LL) {
  "use strict";
  const { HEAD, LIB } = LL;
  const S = (LL.SH = LL.SH || {});

  const GOUT = `
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
layout(location=2) out vec4 o2;
layout(location=3) out vec4 o3;
// kind: 0 solid, 1 leaf or petal, 2 metal
void gout(vec3 c,float glow,vec3 n,float sky,float ao,float rough,float kind,vec3 lamp,float tr){
  o0=vec4(sqrt(clamp(c,0.,1.)),glow);
  o1=vec4(n*.5+.5,0.);
  o2=vec4(sky,ao,rough,kind*.34);
  o3=vec4(lamp,tr);
}`;

  // ------------------------------------------------------------------ blocks
  S.voxV = HEAD + `
layout(location=0) in uvec2 aV;
uniform vec4 uO;   // chunk corner relative to camera, cell size
out vec4 vA; out vec4 vL; out vec2 vB; // place and corner shade, light, position on the side
flat out uint vI;
void main(){
  uint a=aV.x,b=aV.y;
  vec3 p=vec3(float(a&63u),float((a>>12)&511u),float((a>>6)&63u))*uO.w;
  uint c=(a>>26)&3u;
  vA=vec4(p+uO.xyz,float((a>>24)&3u)/3.);vB=vec2(c==1u||c==2u?1.:0.,c>1u?1.:0.);
  vL=vec4(float((b>>8)&63u)/63.,float((b>>14)&31u)/31.,float((b>>19)&31u)/31.,float((b>>24)&31u)/31.);
  vI=(b&255u)|(((a>>21)&7u)<<8)|((a>>28)<<12);
  gl_Position=uVP*vec4(vA.xyz,1.);
}`;

  S.voxF = HEAD + LIB + GOUT + `
in vec4 vA; in vec4 vL; in vec2 vB;
#define vR vA.xyz
#define vU vec3(vB,vA.w)
vec3 vP;
flat in uint vI;
uniform vec4 uO;
uniform sampler2D tMat; uniform sampler2DArray tSurf;
const vec3 FN[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));
// tilt a normal by a height field, using how it changes across the screen
vec3 bump(vec3 p,vec3 n,float h){
  vec3 dx=dFdx(p),dy=dFdy(p),r1=cross(dy,n),r2=cross(n,dx);
  float det=dot(dx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  return normalize(abs(det)*n-g);
}
vec4 tn(vec2 u){return texture(tNoise,u,uTune.x);}
// painted surfaces: tone, slope x, slope y, mask
vec4 sf(vec2 u,float l){return texture(tSurf,vec3(u,l),uTune.x);}
vec3 ramp(vec3 c,vec3 a,vec3 b,float t){return t<.5?mix(c,a,t*2.):mix(a,b,t*2.-1.);}
void main(){
  vP=vR+uCam.xyz;
  int mat=int(vI&255u),face=int((vI>>8)&7u),ed=int((vI>>12)&15u);
  vec3 N=FN[face];
  vec4 A=texelFetch(tMat,ivec2(mat,0),0),B=texelFetch(tMat,ivec2(mat,1),0),C=texelFetch(tMat,ivec2(mat,2),0),D=texelFetch(tMat,ivec2(mat,3),0);
  int style=int(A.a*255.+.5);
  vec3 a=lin(A.rgb),b=lin(B.rgb),c=lin(C.rgb);
  bool top=abs(N.y)>.5;
  vec2 uv=top?vP.xz:abs(N.x)>.5?vP.zy:vP.xy;
  vec2 fw=fwidth(uv);
  float px=max(fw.x,fw.y);
  float f1=1.-smoothstep(.06,.34,px),f2=1.-smoothstep(.3,1.3,px); // small and medium detail fade out far away
  float id=h13(floor(vP-N*.5)+.5);
  float fine=tn(uv*.23).b,soft=tn(uv*.047+.17).r;
  vec3 col=a;
  float h=0.,ro=B.a,glow=0.,kind=0.,tone=.1;vec2 sl=vec2(0.); // sl: slope of the painted surface

  if(style==0){                       // meadow turf
    col=turfCol(vP.xz);
    if(top){
      // one sward laid twice at different sizes, so the eye finds no repeat
      vec4 q=sf(uv*.25,0.),w=sf(uv.yx*.083+.31,0.);
      float cl=textureLod(tNoise,uv*.027+.6,2.).r,k=mix(w.r,q.r,.45+.3*f1);
      col=mix(col,vec3(.52,.44,.20)*lum(col)*3.1,q.a*.42*f2);
      // from afar the shade between the tufts still counts: broad light and dark patches
      float mo=tn(uv*.021+.17).b*.6+tn(uv.yx*.0063).b*.4;
      col*=(.30+1.32*k)*(.80+.36*cl)*mix(.34+.78*smoothstep(.22,.78,mo),.90+.10*mo,f2);
      sl=(q.gb*2.-1.)*.85*f2+(w.gb*2.-1.)*.35*f2;
      float pt=petals(vP.xz),sp=smoothstep(.55,.8,texture(tNoise,uv*.31+.4).b+.2*pt);
      col=mix(col,mix(vec3(.62,.24,.28),vec3(.80,.50,.47),fine),pt*mix(.55,sp,f1)*.8);
    }else{
      // the cut edge of the sward: standing blades over shaded roots
      vec4 q=sf(vec2(uv.x*.25+floor(vP.y)*.37,-vP.y*.25),7.);
      col=mix(col,vec3(.50,.42,.19)*lum(col)*3.,q.a*.3);
      col*=(.12+1.36*q.r)*mix(.62,1.06,vU.y);
      sl=(q.gb*2.-1.)*.7*f2;
    }
    kind=1.;tone=.05;
  }else if(style==1){                 // layered rock
    float w=texture(tNoise,vP.xz*.0117).r*6.+(top?0.:texture(tNoise,uv*.031).r*1.1);
    float y=top?vP.y+soft*9.:vP.y+w,band=texture(tNoise,vec2(.37,y*.0173)).r,thin=top?fine:texture(tNoise,vec2(.11+uv.x*.006,y*.052)).r;
    col=mix(c,a,smoothstep(.12,.5,band));
    col=mix(col,b,smoothstep(.5,.85,band)*.75);
    vec4 q=sf(uv*.155+vec2(.0,.21)*float(face),1.);
    col*=(.90+.16*mix(.5,thin,f2)+.10*(soft-.5))*mix(1.,.40+1.18*q.r,.35+.65*f2);
    sl=(q.gb*2.-1.)*.95*f2;
    // long bedding seams; the cracks are in the painted surface
    float seam=top?0.:smoothstep(.66,.84,texture(tNoise,vec2(uv.x*.013+.4,y*.071)).r);
    float crack=0.;
    col*=1.-.12*crack*f2-.17*seam*f2;
    h-=crack*.03+seam*.06;
    if(N.y>.5){
      float li=smoothstep(.52,.78,soft+.2*fine);
      col=mix(col,mix(vec3(.17,.21,.07),vec3(.40,.38,.20),fine),li*.55);
    }else{
      float wet=smoothstep(4.,0.,vP.y-SEA);
      col*=1.-.45*wet;ro=mix(ro,.35,wet);
      col=mix(col,vec3(.075,.10,.045),wet*.4);
    }
  }else if(style==2){                 // bark and beams
    vec2 q=top?vec2(length(fract(uv)-.5)*3.4,.3):vec2(uv.x*1.5,uv.y*.17);
    float s2=texture(tNoise,q*.21+.5).r;
    vec4 k=top?vec4(tn(q*.5).b,.5,.5,0.):sf(vec2(uv.x*.42,uv.y*.17),mat==22?4.:2.);
    float s=k.r;sl=(k.gb*2.-1.)*.9*f2;
    col=mat==22?mix(c*.6,mix(a,b,s),smoothstep(.1,.6,s)):ramp(c*.75,a,b,s);
    col=mix(col,b,smoothstep(.6,.95,s2)*.25);
    if(top)h+=s*.12*f1;
  }else if(style==3){                 // planks
    vec2 q=uv;
    float row=floor(q.y*2.),off=h11(row+7.)*7.,seg=floor((q.x+off)/6.),t=h12(vec2(row,seg));
    float gy=abs(fract(q.y*2.)-.5)*2.,gx=abs(fract((q.x+off)/6.)-.5)*2.;
    float seam=max(smoothstep(.84,.97,gy),smoothstep(.982,.996,gx));
    float g=tn(vec2(q.x*.09+t*3.,q.y*1.1+t)).b,k=smoothstep(.16,.0,texture(tNoise,vec2(q.x*.05+t,q.y*.35)).g);
    col=mix(c,a,.46+.6*g);
    col=mix(col,b,t*.5);
    col*=.84+.3*t;
    col=mix(col,c*.7,k*.4*f1);
    col*=1.-.6*seam*f2;
    h-=seam*.13;h+=g*.05;tone=.03;
  }else if(style==4||style==21){      // dressed stone, brick
    vec2 sz=style==4?vec2(2.,1.):vec2(1.,.5),q=uv/sz;
    float r=floor(q.y);
    q.x+=mod(r,2.)*.5+(style==4?h11(r)*.3:0.);
    vec2 cell=vec2(floor(q.x),r),f=fract(q)*sz;
    float e=min(min(f.x,sz.x-f.x),min(f.y,sz.y-f.y)),t=h12(cell+3.);
    float mo=smoothstep(.075,.02,e-.03*(fine-.5));
    col=mix(a,t>.5?b:c,abs(t-.5)*(style==4?.8:1.1));
    col*=.86+.24*soft+.12*(fine-.5)*f1;
    col=mix(col,style==4?c*.62:mix(b,vec3(.6),.5)*.55,mo*.72*f2);
    h-=smoothstep(.17,.02,e)*.13;h+=fine*.05;tone=.02;
    if(!top)col=mix(col,vec3(.13,.17,.06),smoothstep(.66,.86,texture(tNoise,vec2(uv.x*.09,uv.y*.028)).r)*.4);
  }else if(style==5){                 // fish-scale roof
    vec2 q=top?uv.yx*2.:uv*2.;
    if(top)q=abs(dFdx(vP.x))>=0.?uv*2.:q;
    float r=floor(q.y),x=fract(q.x+mod(r,2.)*.5)-.5,fy=fract(q.y),ce=floor(q.x+mod(r,2.)*.5);
    float rim=.46*(1.-sqrt(max(0.,1.-4.*x*x)));
    if(fy<rim){r-=1.;x=fract(q.x+mod(r,2.)*.5)-.5;ce=floor(q.x+mod(r,2.)*.5);fy+=1.;rim=.46*(1.-sqrt(max(0.,1.-4.*x*x)));}
    float t=h12(vec2(ce,r)+9.),lip=smoothstep(.16,.02,fy-rim);
    col=mix(a,t>.55?b:c,abs(t-.55)*.95);
    float sh=mix(1.12,.5,smoothstep(.15,1.25,fy));
    col*=mix(.84,sh,f2);
    col=mix(col,b*1.1,lip*.35*f1);
    h+=(1.2-fy)*.11*f2-smoothstep(.42,.5,abs(x))*.03;
    col*=.9+.2*soft;tone=0.;
    col=mix(col,vec3(.12,.17,.06),smoothstep(.7,.9,soft)*.3);
  }else if(style==6){                 // clipped leaves
    vec4 q=sf(uv*.25+vec2(.13,.29)*float(face),6.);
    col=ramp(c*.42,a,b,q.r)*.72;
    sl=(q.gb*2.-1.)*1.1*f2;kind=1.;tone=.10;
  }else if(style==7){                 // crystal
    float e=texture(tNoise,uv*.071+vP.y*.013).a,g=texture(tNoise,uv*.071).g;
    col=mix(c,a,smoothstep(.0,.45,e));
    col=mix(col,b,smoothstep(.42,.1,g)*.8);
    float line=smoothstep(.09,.02,e);
    col=mix(col,b,line*.6*f2);
    glow=C.a*(.35+.8*smoothstep(.5,.05,g)+.3*line);
    h+=e*.5;ro=B.a;tone=.12;
    if(mat==13){float s=smoothstep(.30,.56,texture(tNoise,uv*.11+.3).r);col=mix(lin(vec3(.24,.25,.32)),col,s);glow*=s;}
  }else if(style==8){                 // cloth
    float fold=.5+.5*sin(uv.x*3.1+texture(tNoise,uv*.03).r*5.),th=.5+.5*sin(uv.y*38.);
    col=mix(c,a,.35+.65*fold);
    col=mix(col,b,.22*th*f1);
    if(mod(floor(uv.x*.5+.25),4.)<1.)col=mix(col,b,.5);
    h+=fold*.12;tone=0.;kind=1.;
  }else if(style==9){                 // sand
    float r=sin(uv.y*4.2+texture(tNoise,uv*.021).r*17.+uv.x*.6);
    col=mix(a,b,.35+.3*r*f2+.3*(fine-.5));
    col=mix(col,c,smoothstep(.55,.9,soft)*.4);
    h+=r*.035;
    float wet=smoothstep(2.2,.2,vP.y-SEA);
    col*=1.-.5*wet;ro=mix(ro,.3,wet*.8);tone=.03;
  }else if(style==10){                // lit window
    float d1=abs(fract(uv.x+uv.y)-.5),d2=abs(fract(uv.x-uv.y)-.5),le=smoothstep(.43,.475,max(d1,d2));
    float p=h12(vec2(floor(uv.x+uv.y),floor(uv.x-uv.y)));
    col=mix(a,b,p);
    col=mix(col,c*.4,le*f2);
    glow=C.a*(1.-le*f2)*(.55+.5*p)*(.35+.65*uAmb.w);
    h-=le*.03;tone=0.;
  }else if(style==11){                // plaster
    col=mix(a,b,smoothstep(.3,.75,soft)*.7);
    col=mix(col,c,smoothstep(.62,.95,texture(tNoise,uv*.021+.4).r)*.6);
    col*=.96+.08*fine;h+=soft*.045+fine*.010;tone=.02;
    if(!top)col*=mix(.82,1.,smoothstep(0.,.5,texture(tNoise,vec2(uv.x*.2,uv.y*.02)).r));
  }else if(style==12){                // rounded stones
    vec2 q=uv*.055;
    float e=tn(q).a,g=tn(q).g,t=texture(tNoise,q*.5+.21).r;
    col=mix(a,b,smoothstep(.4,.75,t));
    col=mix(col,c,smoothstep(.5,.2,t)*.7);
    col*=mix(1.,.38+.75*smoothstep(.02,.22,e),f2)*(1.1-.35*g*f2);
    h+=smoothstep(.0,.4,e)*.2;h+=fine*.03;tone=.05;
    float wet=smoothstep(2.5,0.,vP.y-SEA);
    col*=1.-.45*wet;ro=mix(ro,.3,wet);
  }else if(style==13){                // weathered copper
    float s=texture(tNoise,vec2(uv.x*.24,uv.y*.018)).r,p=texture(tNoise,uv*.035+.7).r;
    col=mix(a,b,smoothstep(.35,.8,s));
    col=mix(col,c,smoothstep(.55,.2,p)*.7);
    float br=smoothstep(.70,.86,p+.15*s);
    col=mix(col,vec3(.33,.135,.052),br*.75);
    vec2 g=abs(fract(uv*vec2(.5,.33))-.5);
    float se=smoothstep(.455,.485,max(g.x,g.y));
    col*=1.-.3*se*f2;h-=se*.05;kind=br>.5?2.:0.;tone=.03;
  }else if(style==14){                // lantern glass
    float r=length(vU.xy-.5);
    col=mix(b,a,smoothstep(.1,.6,r));
    float rib=smoothstep(.42,.5,abs(fract(uv.x*2.)-.5));
    glow=C.a*(1.15-.6*r)*(1.-.25*rib);
    if(mat==65){col=mix(c,b,smoothstep(.75,.2,texture(tNoise,uv*.06).g));h+=texture(tNoise,uv*.06).a*.2;}
    tone=0.;
  }else if(style==15){                // soil
    float e=tn(uv*.10).a,peb=smoothstep(.17,.06,tn(uv*.061+.33).g);
    col=mix(c,a,.25+.8*fine);
    col=mix(col,b,peb*.7*f2);
    col*=.84+.3*soft;h+=fine*.1+peb*.12+e*.08;tone=.08;
  }else if(style==16){                // snow
    float dr=texture(tNoise,uv*.021).r;
    col=mix(a,b,dr);
    col=mix(col,c,smoothstep(.6,.2,dr)*.4*(top?1.:1.6));
    h+=dr*.35+fine*.03;tone=.0;
    float sp=step(.986,h12(floor(uv*19.)));ro=mix(ro,.2,sp*f1);
  }else if(style==17){                // falling water
    float t=uCam.w;
    float s=texture(tNoise,vec2(uv.x*.31,uv.y*.035+t*.42)).b,s2=texture(tNoise,vec2(uv.x*.87+.3,uv.y*.08+t*.75)).b;
    if(top){s=texture(tNoise,vec2(uv.x*.3,uv.y*.09+t*.3)).b;s2=texture(tNoise,uv*.4+t*.2).b;}
    float f=smoothstep(.3,.78,s*.62+s2*.52);
    col=mix(c,b,f);h+=f*.2;glow=.035*f;ro=.25;tone=0.;
  }else if(style==18){                // thatch
    float r=floor(uv.y),j=h12(vec2(floor(uv.x*3.),r))*.35;
    float s=texture(tNoise,vec2(uv.x*1.4,uv.y*.1)).b,fy=fract(uv.y+j);
    col=mix(c,a,.2+.9*s);
    col=mix(col,b,smoothstep(.6,.9,texture(tNoise,uv*.3).b)*.5);
    if(!top)col*=mix(1.,.6,smoothstep(.55,1.,fy)*f2);
    h+=s*.14;tone=.04;
  }else if(style==19){                // moss and living caps
    float g=tn(uv*.17).g,n=tn(uv*.33+.2).b;
    vec4 q=sf(uv*.42,0.);
    col=ramp(c*.6,a,b,q.r)*(.72+.5*(1.-g));
    // moss takes on the colour of the land it grows in
    if(mat==7)col=mix(col*.42,turfCol(vP.xz)*(.34+.95*q.r),.72)*(top?1.:.86);
    sl=(q.gb*2.-1.)*.8*f2;h+=(1.-g)*.16*f2;kind=1.;tone=.06;
    glow=C.a*(mat==14?smoothstep(.45,.05,g)*2.4:.55+.6*n);
    if(mat==57&&N.y<-.5)glow*=1.7;
  }else if(style==20){                // brass
    float s=texture(tNoise,vec2(uv.x*.08,uv.y*.5)).b,ti=texture(tNoise,uv*.04).r;
    col=mix(a,b,s*.5);
    col=mix(col,c,smoothstep(.55,.9,ti)*.6);
    ro=mix(B.a,.6,smoothstep(.55,.9,ti));h+=s*.015;kind=2.;tone=.02;
  }
  col*=1.+(id-.5)*tone*2.;

  // carved edges: rounded, a little worn, only where a block really has an edge
  if(uO.w<1.5){
    float e=9.;
    if((ed&1)!=0)e=min(e,vU.x);
    if((ed&2)!=0)e=min(e,1.-vU.x);
    if((ed&4)!=0)e=min(e,vU.y);
    if((ed&8)!=0)e=min(e,1.-vU.y);
    float be=smoothstep(.15,0.,e);
    h-=be*be*.17*f2;
    if(kind<1.)col=mix(col,col*1.28+.012,smoothstep(.13,.05,e)*f1*.8);
  }
  vec3 n=px<1.4?bump(vR,N,h*mix(1.,.0,smoothstep(.5,1.4,px))):N;
  n=normalize(n+(abs(N.x)>.5?vec3(0.,sl.y,sl.x):top?vec3(sl.x,0.,sl.y):vec3(sl.x,sl.y,0.)));
  float ao=mix(.36,1.,pow(vU.z,.85));
  // glowing blocks should not also be floodlit by their own light
  gout(col,glow,n,vL.x,ao,ro,kind,vL.yzw*(C.a>.02?.18:1.),D.r);
}`;

  S.voxLiteF = S.voxF.replace("precision highp float;", "#define LITE\nprecision highp float;");

  // depth only, for shadows
  S.voxSV = HEAD + `
layout(location=0) in uvec2 aV;
uniform vec4 uO; uniform mat4 uL;
void main(){uint a=aV.x;gl_Position=uL*vec4(vec3(float(a&63u),float((a>>12)&511u),float((a>>6)&63u))*uO.w+uO.xyz,1.);}`;
  S.nullF = HEAD + `void main(){}`;

  // ------------------------------------------------------------------ grass
  S.grassV = HEAD + LIB + `
layout(location=0) in uvec2 aI;
uniform vec4 uO; uniform vec3 uW;
uniform vec3 uG; // reach, width, height
out vec3 vC; out vec3 vN; out vec4 vL; out float vT;
void main(){
  uint a=aI.x,b=aI.y;
  vec3 c=vec3(float(a&31u)+.5,float((a>>10)&511u)+1.,float((a>>5)&31u)+.5),w=c+uW;
  float hh=float((a>>19)&15u)/15.;
  int bl=gl_VertexID/5,v=gl_VertexID%5;
  vec2 r=h22(w.xz+float(bl)*17.31),r2=h22(w.zx*1.7+float(bl)*5.77+3.);
  float t=v<2?0.:v<4?.52:1.,side=(v==0||v==2)?-1.:(v==1||v==3)?1.:0.;
  // blades stand in tufts and lean away from the middle of their own tuft
  vec2 tuft=(h22(w.xz*1.31+float(bl%4)*9.17)-.5)*1.02,off=(r-.5)*.46;
  float an=atan(off.y,off.x)+(r2.x-.5)*1.7;vec2 fd=vec2(cos(an),sin(an)),sd=vec2(-fd.y,fd.x);
  vec3 q=c;q.xz+=tuft+off;
  float d=length(q+uO.xyz),near=1.-smoothstep(uG.x*.62,uG.x,d);
  float H=(.26+hh*1.55)*(.42+.95*r2.y*r2.y+.12*r.y)*uG.z*near;
  float wd=(.021+.020*hh)*uG.y*(v<2?1.:v<4?.78:0.)*(1.+d*.022);
  q.xz+=fd*(.16+.62*r.x)*H*t*t+sd*side*wd;
  q.y+=H*t*(1.-.1*t)-.02;
  q+=windAt(w,1.,r.y)*t*t*(.14+H*.42);
  // step aside for whoever walks through
  vec2 away=q.xz+uO.xz;float k=1.-smoothstep(.4,2.6,length(away));
  if(abs(q.y+uO.y+3.)<3.)q.xz+=normalize(away+1e-3)*k*t*.7,q.y-=k*t*H*.45;
  vec3 g=turfCol(w.xz);
  float dry=smoothstep(.62,1.,fract(r.x*7.31+r2.y))*.75+smoothstep(.5,1.,hh)*.25;
  vec3 tip=mix(g*vec3(1.22,1.34,1.2),vec3(.44,.37,.17),dry*.55);
  vC=mix(g*.26,tip,t*t*.45+t*.55)*(.74+.52*r.y);
  // rounded across, so each blade has a light and a dark side
  vN=normalize(vec3(fd.x*.45,1.,fd.y*.45)+vec3(sd.x,0.,sd.y)*side*.55);
  vL=vec4(float(b&15u),float((b>>4)&15u),float((b>>8)&15u),float((b>>12)&15u))/15.;
  vT=t;
  gl_Position=uVP*vec4(q+uO.xyz,1.);
}`;
  S.grassF = HEAD + GOUT + `
in vec3 vC; in vec3 vN; in vec4 vL; in float vT;
void main(){gout(vC,0.,normalize(vN),vL.x*(.45+.55*vT),.30+.70*vT,.62,1.,vL.yzw,.30+.30*vT);}`;

  // ------------------------------------------------------------------ leaf cards on leaf blocks
  S.leafV = HEAD + LIB + `
layout(location=0) in uvec2 aI;
uniform vec4 uO; uniform vec3 uW;
out vec3 vC; out vec3 vD; out vec3 vN; out vec4 vL; out vec3 vU;
// body, light, layer for each kind
const vec3 LA[8]=vec3[8](vec3(.05,.145,.065),vec3(.115,.27,.04),vec3(.86,.29,.28),vec3(.95,.68,.54),vec3(.70,.34,.035),vec3(.045,.16,.055),vec3(.25,.39,.07),vec3(.55,.08,.03));
const vec3 LB[8]=vec3[8](vec3(.13,.27,.10),vec3(.30,.46,.085),vec3(1.,.58,.48),vec3(1.,.90,.80),vec3(.93,.60,.11),vec3(.17,.37,.09),vec3(.52,.62,.19),vec3(.82,.23,.06));
const float LY[8]=float[8](6.,0.,2.,2.,3.,5.,6.,0.);
void main(){
  uint a=aI.x,b=aI.y;
  vec3 c=vec3(float(a&31u),float((a>>10)&511u),float((a>>5)&31u))+.5;
  int kd=int((a>>19)&15u);uint mk=(a>>23)&63u;
  vec3 n=vec3(float(mk&1u)-float((mk>>1)&1u),float((mk>>2)&1u)-float((mk>>3)&1u),float((mk>>4)&1u)-float((mk>>5)&1u));
  float r=float(b>>16)/65535.;
  int q=gl_VertexID/6,v=gl_VertexID%6;
  vec2 uv=vec2(v==1||v==2||v==4?1.:0.,v==2||v==4||v==5?1.:0.);
  float an=r*TAU+float(q)*2.1,ti=(h11(r*91.+float(q))-.5)*2.2;
  vec3 f=normalize(vec3(cos(an)*cos(ti),sin(ti),sin(an)*cos(ti))+n*(kd==5?1.6:.25));
  vec3 u=normalize(cross(f,abs(f.y)>.9?vec3(1,0,0):vec3(0,1,0))),w=cross(f,u);
  float s=(kd==5?.95:1.18)*(.8+.45*h11(r*37.+float(q)));
  vec3 p=(c+n*(kd==5?-.42:.34)+u*(uv.x*2.-1.)*s*.72+w*(uv.y*2.-1.)*s*.72)*uO.w;
  vec3 wp=p+uW;
  p+=windAt(wp,.16,r);
  vN=normalize(n+f*.45+vec3(0,.35,0));
  float k=h11(r*13.+float(q)*.7);
  vC=LA[kd]*(.8+.5*k);vD=LB[kd]*(.8+.4*k);
  vU=vec3(uv,LY[kd]);
  vL=vec4(float(b&15u),float((b>>4)&15u),float((b>>8)&15u),float((b>>12)&15u))/15.;
  gl_Position=uVP*vec4(p+uO.xyz,1.);
}`;
  S.leafF = HEAD + LIB + GOUT + `
in vec3 vC; in vec3 vD; in vec3 vN; in vec4 vL; in vec3 vU;
uniform sampler2DArray tLeaves;
void main(){
  vec4 t=texture(tLeaves,vU,uTune.x);
  if(t.a<.42+.16*ign(gl_FragCoord.xy,uMisc.x))discard;
  vec3 c=t.r<.5?mix(vC*.22,vC,t.r*2.):mix(vC,vD,t.r*2.-1.);
  gout(c*.78,0.,normalize(normalize(vN)+vec3(t.g-.5,(t.g+t.b-1.)*.4,t.b-.5)*1.1),vL.x,.62+.38*t.r,.64,1.,vL.yzw,.5);
}`;

  // ------------------------------------------------------------------ small models
  S.detV = HEAD + LIB + `
layout(location=0) in vec3 aP;
layout(location=1) in vec4 aC;
layout(location=2) in vec4 aN;
layout(location=3) in vec4 aL;
layout(location=4) in vec4 aW; // sway, see-through, phase
uniform vec4 uO; uniform vec3 uW;
out vec4 vC; out vec3 vN; out vec4 vL; out float vT;
void main(){
  vec3 p=aP,w=aP+uW;
  p+=windAt(w,aW.x*.75,aW.z);
  if(aN.w>.002)p.y+=.10*sin(uCam.w*1.3+aW.z*TAU+floor(w.x*.1))+.02;
  float d=length(p+uO.xyz);
  vC=aC;vN=aN.xyz;vL=aL;vT=aW.y;
  gl_Position=uVP*vec4(p+uO.xyz,1.);
}`;
  S.detF = HEAD + GOUT + `
in vec4 vC; in vec3 vN; in vec4 vL; in float vT;
void main(){
  vec3 n=normalize(vN);
  vec3 c=pow(vC.rgb,vec3(2.2));
  gout(c,vC.a*(vC.a>.3?mix(.55,1.,uAmb.w):1.),n,vL.x,1.,.7,vT>.05?1.:0.,vL.yzw,vT);
}`;
  S.detSV = HEAD + LIB + `
layout(location=0) in vec3 aP;
layout(location=4) in vec4 aW;
uniform vec4 uO; uniform vec3 uW; uniform mat4 uL;
void main(){gl_Position=uL*vec4(aP+windAt(aP+uW,aW.x*.75,aW.z)+uO.xyz,1.);}`;

  // ------------------------------------------------------------------ trees
  const TREE_IN = `
layout(location=0) in vec3 aP;
layout(location=1) in vec4 aN;
layout(location=2) in vec2 aT;
layout(location=3) in uvec4 aU; // layer, leaf or bark
layout(location=4) in vec4 iA; // place, size
layout(location=5) in vec4 iB; // turn, kind, tint, lamp light
layout(location=6) in vec4 aS; // light, colour shift, see-through
uniform vec4 uO; uniform vec3 uW; uniform vec4 uFade; // comes in over x..y, goes out over z..w
vec3 treePos(out vec3 n,out float d){
  float c=cos(iB.x),s=sin(iB.x);
  vec3 p=aP*iA.w;
  p.xz=mat2(c,s,-s,c)*p.xz;
  n=aN.xyz;n.xz=mat2(c,s,-s,c)*n.xz;
  vec3 b=iA.xyz+uO.xyz;
  d=length(b+vec3(0.,8.,0.));
  vec3 w=iA.xyz+uW;
  float hgt=p.y*.03;
  p+=windAt(w+vec3(0.,0.,p.y*.3),hgt*hgt*1.5,iB.z)+windAt(w+p,aN.w*.34,fract(iB.z+aS.y));
  return b+p;
}`;
  S.treeV = HEAD + LIB + TREE_IN + `
out vec3 vM; out vec3 vN; out vec4 vL; out vec3 vU; out vec4 vX; out vec3 vR; flat out float vF;
void main(){
  vec3 n;float d;vec3 p=treePos(n,d);
  vN=n;vR=p;
  uint l=uint(iB.w);
  float tint=iB.z-.5;
  vM=vec3(1.+tint*.34,1.+tint*.1,1.-tint*.25)*(.88+.24*fract(iB.x*7.))*mix(vec3(.88,.96,.92),vec3(1.16,1.05,.90),aS.y);
  if(aU.y==0u)vM=vec3(1.);
  vU=vec3(aT/1024.,float(aU.x));vF=float(aU.y);
  // lamplight reaches the foot of a tree, not its crown
  vL=vec4(0.,vec3(float(l&15u),float((l>>4)&15u),float((l>>8)&15u))/15.*smoothstep(13.,2.,aP.y*iA.w)*.62);
  float o=1.-smoothstep(uFade.z,uFade.w,d);
  vX=vec4(1.-smoothstep(uFade.x,uFade.y,d),aS.z,aS.x,o);
  gl_Position=o<=0.||vX.x>=1.?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);
}`;
  S.treeF = HEAD + LIB + GOUT + `
in vec3 vM; in vec3 vN; in vec4 vL; in vec3 vU; in vec4 vX; in vec3 vR; flat in float vF;
uniform sampler2DArray tLeaves; uniform sampler2DArray tSurf;
uniform vec3 uT[4]; // leaf in shade, leaf, leaf in light, bark
void main(){
  float g=ign(gl_FragCoord.xy,uMisc.x);
  vec3 dx=dFdx(vR),dy=dFdy(vR),n=normalize(vN);
  float sh=vX.z;
  if(vF>.5){
    vec4 t=texture(tLeaves,vU,uTune.x);
    // a card seen from its edge would be a line: let it thin out instead
    float fr=vU.z==1.||vU.z==7.?.35:1.,e=abs(dot(normalize(cross(dx,dy)),normalize(vR))),a=t.a*smoothstep(.05*fr,.27*fr,e);
    sh=mix(sh,1.,smoothstep(.45,.65,vX.y)*.45); // light finds its way through petals
    if(a<.42+.16*g||g>=vX.w||g<vX.x)discard;
    vec3 c=t.r<.5?mix(uT[0],uT[1],t.r*2.):mix(uT[1],uT[2],t.r*2.-1.);
    n=normalize(n+vec3(t.g-.5,(t.g+t.b-1.)*.4,t.b-.5)*1.15);
    gout(c*vM*(.5+.5*sh),0.,n,mix(.26,1.,sh),.30+.70*sh,.60,1.,vL.yzw,vX.y*(.4+.6*sh));
  }else{
    vec2 u1=dFdx(vU.xy),u2=dFdy(vU.xy);
    vec4 s=texture(tSurf,vU,uTune.x);
    if(g>=vX.w||g<vX.x)discard;
    vec3 p2=cross(dy,n),p1=cross(n,dx),T=p2*u1.x+p1*u2.x,B=p2*u1.y+p1*u2.y;
    float k=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-12));
    n=normalize(n+(T*(s.g*2.-1.)+B*(s.b*2.-1.))*k);
    vec3 c=uT[3]*(.22+1.42*s.r)*vec3(1.,.985,.96);
    // moss creeps up the foot of old trunks
    if(vU.z<3.5||vU.z>4.5)c=mix(c,vec3(.10,.145,.045)*(.5+s.r),smoothstep(.45,.8,texture(tNoise,vR.xz*.05+vU.xy*.2).r+.5*smoothstep(.5,-.2,vL.x)*max(n.y+.35,0.)-.18)*.55);
    gout(c,0.,n,mix(.30,.95,sh),mix(.35,1.,sh)*(.6+.4*s.r),.88,0.,vL.yzw,0.);
  }
}`;
  S.treeSV = HEAD + LIB + TREE_IN + `
uniform mat4 uL;
out vec4 vU;
void main(){
  vec3 n;float d;vec3 p=treePos(n,d);
  vU=vec4(aT/1024.,float(aU.x),float(aU.y));
  gl_Position=uL*vec4(p,1.);
}`;
  S.treeSF = HEAD + `
in vec4 vU;
uniform sampler2DArray tLeaves;
void main(){if(vU.w>.5&&texture(tLeaves,vU.xyz).a<.5)discard;}`;

  // Pictures of each tree, taken once at start-up: four from the side, two from above the
  // shoulder and one from the top. They keep colour, the way each spot faces, and its shade.
  S.shotV = HEAD + `
layout(location=0) in vec3 aP;
layout(location=1) in vec4 aN;
layout(location=2) in vec2 aT;
layout(location=3) in uvec4 aU;
layout(location=6) in vec4 aS;
uniform vec4 uK; uniform mat3 uB; // half width, half height, middle; right, up, towards the eye
out vec3 vN; out vec3 vU; out vec4 vX;
void main(){
  vec3 p=aP-vec3(0.,uK.z,0.);
  vN=aN.xyz;vU=vec3(aT/1024.,float(aU.x));vX=vec4(float(aU.y),aS.xyz);
  gl_Position=vec4(dot(p,uB[0])/uK.x*.97,dot(p,uB[1])/uK.y*.97,-dot(p,uB[2])/(uK.x+uK.z)*.9,1.);
}`;
  S.shotF = HEAD + `
in vec3 vN; in vec3 vU; in vec4 vX;
uniform sampler2DArray tLeaves; uniform sampler2DArray tSurf; uniform vec3 uT[4];
layout(location=0) out vec4 o0;
layout(location=1) out vec4 o1;
void main(){
  vec3 c,n=normalize(vN);float sh=vX.y;
  if(vX.x>.5){
    vec4 t=texture(tLeaves,vU);
    if(t.a<.5)discard;
    c=(t.r<.5?mix(uT[0],uT[1],t.r*2.):mix(uT[1],uT[2],t.r*2.-1.))*mix(vec3(.88,.96,.92),vec3(1.16,1.05,.90),vX.z)*(.5+.5*sh);
    n=normalize(n+vec3(t.g-.5,(t.g+t.b-1.)*.4,t.b-.5)*.8);
  }else c=uT[3]*(.22+1.42*texture(tSurf,vU).r);
  o0=vec4(sqrt(clamp(c,0.,1.)),1.);
  o1=vec4(n*.5+.5,sh);
}`;

  // Far trees: one picture each, always turned to the eye, so it can never be seen edge-on.
  const IMP_IN = `
layout(location=4) in vec4 iA;
layout(location=5) in vec4 iB;
uniform vec4 uO; uniform vec4 uFade; uniform vec4 uK[17]; uniform vec4 uEye; // uEye: a fixed direction to face, for shadows
const vec2 QV[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
vec3 impPos(out vec2 uv,out float d){
  int kd=int(iB.y+.5);vec2 v=QV[gl_VertexID%6];vec4 k=uK[kd]; // half width, height, distance factor
  vec3 b=iA.xyz+uO.xyz,c=b+vec3(0.,k.y*.5*iA.w,0.);
  d=length(b+vec3(0.,8.,0.))/k.z;
  vec3 f=uEye.w>.5?uEye.xyz:-normalize(c);
  float el=asin(clamp(f.y,-1.,1.)),j=(fract(iB.z*7.3+iB.x)-.5)*.16;
  int band=el<.40+j?0:el<1.02+j?1:2;
  float n=band==0?4.:band==1?2.:1.,ec=band==0?.10:band==1?.70:1.35;
  int side=int(mod(floor((atan(f.z,f.x)-iB.x)/TAU*n+.5+j),n));
  int cell=kd*7+(band==0?side:band==1?4+side:6);
  float hh=k.y*.5*cos(ec)+k.x*sin(ec);
  vec3 rt=normalize(vec3(-f.z,1e-5,f.x)),up=cross(rt,f);
  uv=(vec2(float(cell&7),float(cell>>3))+v*.485+.5)/vec2(8.,16.);
  return c+(rt*v.x*k.x+up*v.y*hh)*iA.w;
}`;
  S.impV = HEAD + IMP_IN + `
out vec2 vU; out vec2 vX; out vec4 vL; flat out vec2 vR;
void main(){
  float d;vec3 p=impPos(vU,d);
  uint l=uint(iB.w);
  vL=vec4(1.,float(l&15u)/15.,float((l>>4)&15u)/15.,float((l>>8)&15u)/15.);
  vX=vec2(1.-smoothstep(uFade.x,uFade.y,d),iB.z-.5);
  vR=vec2(cos(iB.x),sin(iB.x));
  gl_Position=vX.x>=1.?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);
}`;
  S.impF = HEAD + LIB + GOUT + `
in vec2 vU; in vec2 vX; in vec4 vL; flat in vec2 vR;
uniform sampler2D tImpA; uniform sampler2D tImpN;
void main(){
  float g=ign(gl_FragCoord.xy,uMisc.x);
  vec2 q=vU*vec2(textureSize(tImpA,0)),dx=dFdx(q),dy=dFdy(q);
  float lod=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))));
  vec4 t=texture(tImpA,vU,uTune.x),m=texture(tImpN,vU,uTune.x);
  // smaller pictures of a tree must stay as leafy as the large one
  if(t.a*(1.+.30*lod)<.40+.2*g||g<vX.x)discard;
  vec3 n=normalize(m.xyz*2.-1.);n.xz=mat2(vR.x,vR.y,-vR.y,vR.x)*n.xz;
  vec3 c=t.rgb*t.rgb*vec3(1.+vX.y*.34,1.+vX.y*.1,1.-vX.y*.25)*(.88+.24*fract(vR.x*7.));
  gout(c,0.,n,mix(.26,1.,m.a),.30+.70*m.a,.7,1.,vL.yzw,.3);
  o1.w=1.; // marks a flat picture, see shaders-light.js
}`;
  S.impSV = HEAD + IMP_IN + `
uniform mat4 uL;
out vec2 vU;
void main(){float d;vec3 p=impPos(vU,d);gl_Position=d<uFade.x?vec4(2.,2.,2.,1.):uL*vec4(p,1.);}`;
  S.impSF = HEAD + `
in vec2 vU; uniform sampler2D tImpA;
void main(){if(texture(tImpA,vU).a<.42)discard;}`;

  // ------------------------------------------------------------------ creatures and moving things: boxes
  const CUBE_IN = `
layout(location=0) in vec4 m0; layout(location=1) in vec4 m1; layout(location=2) in vec4 m2;
layout(location=3) in vec4 iC; // colour, glow
layout(location=4) in vec4 iL; // sky, lamp light
const vec3 CN[6]=vec3[6](vec3(1,0,0),vec3(-1,0,0),vec3(0,1,0),vec3(0,-1,0),vec3(0,0,1),vec3(0,0,-1));
const vec2 CQ[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
vec3 cube(out vec3 n,out vec2 uv){
  int f=gl_VertexID/6;n=CN[f];uv=CQ[gl_VertexID%6];
  vec3 t=f<2?vec3(0,0,-n.x):f<4?vec3(1,0,0):vec3(n.z,0,0),b=f<2?vec3(0,1,0):f<4?vec3(0,0,-n.y):vec3(0,1,0);
  return (n+t*uv.x+b*uv.y)*.5;
}`;
  S.cubeV = HEAD + CUBE_IN + `
out vec3 vN; out vec4 vC; out vec4 vL; out vec2 vU; out vec3 vR; out vec3 vS;
void main(){
  vec3 n;vec3 p=cube(n,vU);vec4 q=vec4(p,1.);
  vR=vec3(dot(m0,q),dot(m1,q),dot(m2,q));
  vN=normalize(vec3(dot(m0.xyz,n),dot(m1.xyz,n),dot(m2.xyz,n)));
  vC=iC;vL=iL;
  vec3 s=vec3(length(vec3(m0.x,m1.x,m2.x)),length(vec3(m0.y,m1.y,m2.y)),length(vec3(m0.z,m1.z,m2.z)));
  int f=gl_VertexID/6;vS=vec3(f<2?s.zy:f<4?s.xz:s.xy,0.);
  gl_Position=uVP*vec4(vR,1.);
}`;
  S.cubeF = HEAD + LIB + GOUT + `
in vec3 vN; in vec4 vC; in vec4 vL; in vec2 vU; in vec3 vR; in vec3 vS;
void main(){
  vec2 e=(1.-abs(vU))*vS.xy*.5;float w=min(min(vS.x,vS.y)*.22,.09),b=smoothstep(w,0.,min(e.x,e.y));
  vec3 n=normalize(vN),dx=dFdx(vR),dy=dFdy(vR),r1=cross(dy,n),r2=cross(n,dx);
  float h=-b*b*w*.9,det=dot(dx,r1);
  vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);
  // a little grain and wear, fixed to each side so it travels with the creature
  vec2 q=vU*vS.xy+vN.xy*1.7+vN.zz*.6;
  float gr=texture(tNoise,q*.10).b,so=texture(tNoise,q*.035+.3).r;
  vec3 c=pow(vC.rgb,vec3(2.2));
  if(vC.a<.1)c*=.66+.36*gr+.32*so;
  gout(mix(c,c*1.25+.01,b*.5),vC.a,normalize(abs(det)*n-g+n*1e-5),vL.x,1.,.75,0.,vL.yzw,0.);
}`;
  S.cubeSV = HEAD + CUBE_IN + `
uniform mat4 uL;
void main(){vec3 n;vec2 u;vec4 q=vec4(cube(n,u),1.);gl_Position=uL*vec4(dot(m0,q),dot(m1,q),dot(m2,q),1.);}`;
})(window.LL);
