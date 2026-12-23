/** Photo and video, projected on a relief and seen by a moving camera. Camera space: base camera at the origin, looking at +z, subject at z = 1. */
export const RELIEF = `#version 300 es
precision highp float; out vec4 outColor;
uniform vec2 uRes,uOff,uFitA,uFitB; uniform vec3 uPos,uRight,uUp,uFwd; uniform float uFoc,uFoc0,uNear,uFar,uMix,uT,uFlat; uniform int uSteps;
uniform sampler2D uImg,uDep,uBg,uImgB,uDepB,uBgB;
vec2 mir(vec2 u){ return 1.-abs(mod(u,2.)-1.); }
vec2 toUv(vec3 p,vec2 fit){ vec2 q=uFoc0*p.xy/p.z; q.x/=uRes.x/uRes.y; return mir(vec2(q.x,-q.y)*.5*fit+.5); }
float Z(float d){ return 1./mix(1./uFar,1./uNear,d); }
vec4 shootRay(vec3 ro,vec3 rd,vec2 fit,sampler2D img,sampler2D dep,sampler2D bg){
  if(uFlat>.5){ float t=(1.-ro.z)/rd.z; return vec4(texture(img,toUv(ro+rd*t,fit)).rgb,1.); }
  float i0=1./(uNear*.96),i1=1./(uFar*1.02); float prev=0.; bool behind=false; float za=1./i0; int hit=0; vec2 uv; float z=za;
  for(int i=0;i<uSteps;i++){ z=1./mix(i0,i1,(float(i)+.5)/float(uSteps)); vec3 p=ro+rd*((z-ro.z)/rd.z); uv=toUv(p,fit); float zf=Z(texture(dep,uv).r),zb=Z(texture(bg,uv).a);
    float th=.003*z+1.5*(z-za); if(z>=zf){ if(!behind&&z-zf<th){ hit=1; break; } behind=true; } else behind=false; if(z>=zb){ hit=2; break; } za=z; }
  float lo=za,hi=z,w=.003*z+1.5*(z-za); for(int i=0;i<6;i++){ float m=.5*(lo+hi); vec2 u=toUv(ro+rd*((m-ro.z)/rd.z),fit); float s=hit==1?Z(texture(dep,u).r):Z(texture(bg,u).a); if(m>=s&&(hit==2||m-s<w)) hi=m; else lo=m; } z=hi; uv=toUv(ro+rd*((z-ro.z)/rd.z),fit);
  vec4 D=texture(dep,uv),G=texture(bg,uv); vec3 c=texture(img,uv).rgb; vec2 e=1.2/vec2(textureSize(dep,0)); float up=max(max(texture(dep,uv+vec2(e.x,0)).r,texture(dep,uv-vec2(e.x,0)).r),max(texture(dep,uv+vec2(0,e.y)).r,texture(dep,uv-vec2(0,e.y)).r)); if(hit==2||D.r-G.a<.06||up-D.r>.035) c=mix(c,G.rgb,smoothstep(.2,.8,D.g)); return vec4(c,z); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 lin(vec3 c){ return pow(max(c,0.),vec3(2.2)); }
/* undo the tone curve applied at the end, so that a photo comes out as it went in */
vec3 inv(vec3 y){ y=clamp(y,0.,.975); vec3 A=2.51-2.43*y,B=.03-.59*y,C=-.14*y; return (-B+sqrt(max(B*B-4.*A*C,0.)))/(2.*A)/.86; }
void main(){ vec2 q=(2.*(gl_FragCoord.xy+uOff)-uRes)/uRes.y; vec3 rd=normalize(uFwd*uFoc+uRight*q.x+uUp*q.y); vec4 a=shootRay(uPos,rd,uFitA,uImg,uDep,uBg); vec3 ca=lin(a.rgb);
  if(uMix>0.){ vec4 b=shootRay(uPos,rd,uFitB,uImgB,uDepB,uBgB); vec3 cb=lin(b.rgb); float l=dot(cb,vec3(.3,.6,.1)); float n=vn(gl_FragCoord.xy/uRes.y*7.)*.6+vn(gl_FragCoord.xy/uRes.y*23.)*.25+.15*l; float k=smoothstep(-.18,.18,uMix*1.36-.18-n); float e=k*(1.-k)*4.; a.a=mix(a.a,b.a,k); ca=mix(ca,cb,k)*(1.+e*.45); }
  outColor=vec4(inv(ca),a.a*10.); }`;

export const COPY = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uTex; uniform float uK; void main(){ o=texelFetch(uTex,ivec2(gl_FragCoord.xy),0)*uK; }`;

/** Depth of field. Alpha carries the distance. */
export const DOF = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uTex; uniform vec2 uRes; uniform float uAp,uFocus; uniform int uTaps; uniform float uAna;
float coc(float z){ return clamp(uAp*(1.-uFocus/max(z,.01)),-1.,1.); }
void main(){ vec2 uv=gl_FragCoord.xy/uRes; vec4 c0=texture(uTex,uv); float r0=coc(c0.a); float mx=uRes.y*.02; vec3 s=c0.rgb; float w=1.; float ga=2.39996; 
  for(int i=1;i<=uTaps;i++){ float fi=float(i); float r=sqrt(fi/float(uTaps)); float a=fi*ga; vec2 d=vec2(cos(a)*mix(1.,.62,uAna),sin(a)*mix(1.,1.25,uAna))*r*mx; vec4 c=texture(uTex,uv+d/uRes); float rc=coc(c.a); if(c.a>c0.a) rc=min(abs(rc),abs(r0)*1.3); rc=abs(rc); float k=smoothstep(r-.12,r+.06,rc); float l=dot(c.rgb,vec3(.3,.6,.1)); k*=1.+min(l,8.)*.35; s+=min(c.rgb,vec3(24.))*k; w+=k; }
  o=vec4(s/w,c0.a); }`;

export const DOWN = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uTex; uniform vec2 uRes; uniform float uFirst; void main(){ vec2 uv=gl_FragCoord.xy/uRes, p=.5/uRes; vec3 s=vec3(0); float w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 c=texture(uTex,uv+vec2(x,y)*p*1.6).rgb; if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c=min(c,vec3(30.))*smoothstep(.55,2.2,l); } float k=float((2-abs(x))*(2-abs(y))); if(uFirst>.5) k/=1.+max(c.r,max(c.g,c.b)); s+=c*k; w+=k; } o=vec4(s/w,1.); }`;
export const UP = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uTex; uniform vec2 uRes; uniform float uAna; void main(){ vec2 uv=gl_FragCoord.xy/uRes, p=1./vec2(textureSize(uTex,0)); vec3 s=vec3(0); float w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ float k=float((2-abs(x))*(2-abs(y))); s+=texture(uTex,uv+vec2(float(x)*mix(1.,2.6,uAna),float(y)*mix(1.,.55,uAna))*p).rgb*k; w+=k; } o=vec4(s/w,1.); }`;

/** Weather, particles, colour, film. One pass. */
export const FINISH = `#version 300 es
precision highp float; precision highp int; out vec4 o;
uniform sampler2D uTex,uBloom,uTitle; uniform vec2 uRes; uniform float uT,uU,uDur,uSeed,uExp,uFx[12],uGlow,uVig,uGrain,uScope,uAna,uSat,uCon,uLookAmt,uMono,uTitleA,uTitleS,uZs; uniform vec3 uLift,uGam,uGain,uShad,uHigh,uSunC,uFogC; uniform vec2 uSunP,uDrift; uniform float uSunV,uFrame,uSharp;
float h11(float p){ p=fract(p*.1031); p*=p+33.33; return fract(p*(p+p)); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ return vn(p)*.5+vn(p*2.1+3.)*.27+vn(p*4.3+7.)*.14+vn(p*8.7)*.09; }
vec3 aces(vec3 x){ x*=.86; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){
  float as=uRes.x/uRes.y; vec2 uv=gl_FragCoord.xy/uRes; vec2 c=uv-.5; float px=1./uRes.y;
  /* geometry of the frame */
  if(uFx[10]>0.){ float b=floor(uT*3.1); float hit=exp(-fract(uT*3.1)*5.)*step(.35,h11(b+uSeed)); vec2 s=vec2(vn(vec2(uT*31.,1.)),vn(vec2(uT*29.,9.)))-.5; c=c*(1.-.05*uFx[10])+s*.075*uFx[10]*hit; uv=c+.5; }
  float gl=0.; if(uFx[8]>0.){ float k=floor(uT*13.); float on=step(1.-.62*uFx[8],h11(k*1.7+uSeed)); vec2 b=vec2(floor(uv.y*mix(9.,34.,h11(k))),k); float r=h21(b); gl=on*step(.7,r)*uFx[8]; uv.x+=gl*(h21(b+4.)-.5)*.17; vec2 g=vec2(floor(uv.x*14.),floor(uv.y*9.)); if(on*step(.965,h21(g+k))>0.) uv=mix(uv,(g+h22(g+k))/vec2(14.,9.),.55*uFx[8]); }
  if(uFx[9]>0.){ float y=uv.y; uv.x+=uFx[9]*(.0022*sin(y*190.+uT*42.)+.004*(vn(vec2(y*30.,uT*17.))-.5)+.035*smoothstep(.055,0.,y)*(vn(vec2(y*320.,uT*50.))-.2)); }
  float ca=.0011+.0011*uAna+.012*gl+.0035*uFx[9]; vec2 cd=c*dot(c,c)*ca*7.+vec2(ca*(gl*3.+uFx[9]),0.);
  vec4 m=texture(uTex,uv); vec3 col=vec3(texture(uTex,uv+cd).r,m.g,texture(uTex,uv-cd).b); float z=m.a*uZs;
  if(uSharp>0.){ vec3 b=(texture(uTex,uv+vec2(px/as,0)).rgb+texture(uTex,uv-vec2(px/as,0)).rgb+texture(uTex,uv+vec2(0,px)).rgb+texture(uTex,uv-vec2(0,px)).rgb)*.25; vec3 d=col-b; col=max(col+d*uSharp*clamp(1.-abs(dot(d,vec3(1)))*.8,0.,1.),0.); }
  vec2 q=vec2(uv.x*as,uv.y);
  /* fog and lightning */
  if(uFx[4]>0.){ float n=fb(q*2.1+vec2(uT*.07,uT*.015)+uDrift*.3)*.75+fb(q*4.7-vec2(uT*.11,0.))*.35; float f=(1.-exp(-z*.022*(.4+n*1.7)))*smoothstep(1.25,.1,uv.y+.25*n); col=mix(col,uFogC*(.8+.4*n)+uSunC*.05*uSunV,clamp(f*uFx[4]*.95,0.,.92)); }
  float fl=0.; if(uFx[5]>0.){ float k=floor(uT*.62+uSeed*3.); float s=h11(k+uSeed)*.55; float e=fract(uT*.62+uSeed*3.)-s; if(e>0.) fl=(exp(-e*16.)+.75*exp(-abs(e-.085)*42.))*uFx[5]; col*=1.+fl*2.3; col+=vec3(.42,.52,.85)*fl*(.1+.32*smoothstep(8.,160.,z)); 
    if(e>0.&&e<.13&&z>90.){ float bx=.18+.64*h11(k*3.1+uSeed); float x=bx+(fb(vec2(uv.y*3.2,k))-.45)*.36+(vn(vec2(uv.y*21.,k*7.))-.5)*.035; float d=abs(uv.x-x)*as; float y=step(.42,uv.y); col+=vec3(.75,.85,1.35)*(exp(-d*520.)*9.+exp(-d*42.)*.5)*y*uFx[5]*step(.02,fl); } }
  /* rain, snow, embers, dust: three depths each */
  for(int i=0;i<3;i++){ float fi=float(i); float layZ=i==0?3.:i==1?9.:26.; float vis=smoothstep(layZ*.5,layZ,z); if(vis<=0.) continue; vec2 par=uDrift*(1.6/(1.+fi*1.3));
    if(uFx[0]>0.){ float s=9.+fi*11.; vec2 p=(q+par); p.x+=p.y*.11; p*=vec2(s*2.4,s*.3); p.y+=uT*(4.6-fi*.7)+h11(floor(p.x))*17.; vec2 id=floor(p),f=fract(p); float r=h21(id+fi*31.); float w=smoothstep(.5,.0,abs(f.x-.5)*(5.4-fi)); float l=smoothstep(0.,.35,f.y)*smoothstep(1.,.55,f.y); col+=(uSunC*.05+uFogC*.2+.045+fl*.5)*w*l*step(1.-.5*uFx[0],r)*vis*(.95-.2*fi); }
    if(uFx[1]>0.){ float s=4.2+fi*6.5; vec2 p=(q+par)*s; p.y+=uT*(.95+.3*fi); p.x+=sin(uT*.6+p.y*.7+fi*2.)*.35+uT*.22; vec2 id=floor(p),f=fract(p)-.5; vec2 o2=(h22(id+fi*17.)-.5)*.62; float r=h21(id+fi*9.); float rad=mix(.05,.16,r)*(i==0?1.35:1.); float b=i==0?.09:.035; col=mix(col,(uFogC*.75+uSunC*.12+.16),smoothstep(rad+b,rad-b,length(f-o2))*step(1.-.75*uFx[1],h21(id+3.))*vis*(i==0?.5:.85)); }
    if(uFx[2]>0.){ float s=3.4+fi*4.6; vec2 p=(q+par)*s; p.y-=uT*(1.15-.18*fi); p.x+=sin(uT*1.1+p.y*1.4+fi*4.)*.4+vn(p*.6+uT*.3)*.7; vec2 id=floor(p),f=fract(p)-.5; vec2 o2=(h22(id+fi*23.)-.5)*.66; float r=h21(id+fi*5.); vec2 d=f-o2; d.y*=.8; float dd=length(d); float fk=.55+.45*sin(uT*(5.+9.*r)+r*50.); col+=vec3(3.4,1.02,.16)*step(1.-.55*uFx[2],r)*(smoothstep(.052,.012,dd)*2.3+exp(-dd*dd*70.)*.16)*fk*vis; }
    if(uFx[3]>0.){ float s=5.5+fi*6.; vec2 p=(q+par*1.2)*s+vec2(uT*.09,sin(uT*.21+fi)*.3+uT*.05); p+=vn(p*.5+uT*.08)*.6; vec2 id=floor(p),f=fract(p)-.5; vec2 o2=(h22(id+fi*41.)-.5)*.72; float r=h21(id+fi*7.); float rad=i==0?.11:.045; col+=(uSunC*.075+uFogC*.09)*smoothstep(rad,rad*.25,length(f-o2))*step(1.-.55*uFx[3],r)*vis*(i==0?.45:1.)*(.55+.45*sin(uT*.9+r*40.)); } }
  /* glow, flare, leaks */
  vec3 bl=texture(uBloom,uv).rgb; col+=bl*uGlow*.42; col+=bl*vec3(.35,.6,1.)*uAna*.13;
  if(uFx[7]>0.||uAna>0.){ float fk=max(uFx[7],uAna*.35)*uSunV; vec2 s=uSunP; vec2 d=(uv-s)*vec2(as,1.); vec3 f=vec3(.25,.5,1.1)*exp(-abs(d.y)*150.)*exp(-abs(d.x)*1.5)*.7; f+=vec3(1.,.7,.4)*exp(-dot(d,d)*16.)*.22; vec2 ax=vec2(.5)-s; for(int i=1;i<7;i++){ float k=float(i)*.36+.1*h11(float(i)); vec2 g=(uv-(s+ax*k*1.4))*vec2(as,1.); float r=.018+.055*h11(float(i)*3.7); float dd=length(g); f+=mix(vec3(1.,.5,.2),vec3(.2,.8,.9),h11(float(i)*9.1))*(smoothstep(r,r*.82,dd)*.06+smoothstep(.012,.0,abs(dd-r))*.045); } col+=f*fk*min(dot(uSunC,vec3(.4)),2.4); }
  if(uFx[6]>0.){ float a=fb(vec2(uv.x*1.3+uT*.23,uv.y*.7-uT*.11)+uSeed); float e=smoothstep(.55,1.05,abs(c.x)*1.5+a*.75); col+=(vec3(1.5,.42,.08)*e+vec3(1.1,.12,.3)*smoothstep(.72,1.1,abs(c.x)*1.4+fb(uv*1.9-uT*.17)*.7))*uFx[6]*.95; }
  /* exposure and colour */
  col*=uExp; float lum=dot(col,vec3(.2126,.7152,.0722)); vec3 g=aces(col); g=pow(g,vec3(1./2.2)); vec3 k=g;
  k=k*uGain+uLift*(1.-k); k=pow(max(k,0.),1./uGam); k=(k-.46)*uCon+.46; float l=clamp(dot(k,vec3(.3,.59,.11)),0.,1.); k+=uShad*(1.-smoothstep(0.,.62,l))*(1.-.4*uMono)*smoothstep(-.02,.12,l)+uHigh*smoothstep(.36,1.,l); k=mix(vec3(dot(k,vec3(.34,.55,.11))),k,uSat); k=mix(g,k,uLookAmt);
  if(uFx[9]>0.){ float ln=.93+.07*sin(uv.y*uRes.y*3.14159/max(1.,uRes.y/480.)); k*=mix(1.,ln,uFx[9]); k=mix(k,k*.88+vec3(.05,.035,.065),uFx[9]*.7); float dr=step(.9975,h21(vec2(floor(uv.y*240.),floor(uT*24.))))*step(vn(vec2(uv.x*7.,uT*9.)),.45); k=mix(k,vec3(.85),dr*uFx[9]*.75); }
  /* image turning to ash */
  if(uFx[11]>0.){ float p=clamp((uU-.5)*2.,0.,1.); p=(p>0.?mix(.08,1.02,pow(p,1.5)):0.)*uFx[11]; float n=fb(q*5.5+uSeed)*.65+uv.x*.42; float dz=n-p; float ed=smoothstep(.055,0.,abs(dz-.02)); float gone=smoothstep(.02,-.015,dz); vec2 gq=q*vec2(115.)-vec2(uT*21.,uT*13.); float ash=step(.83,h21(floor(gq)))*smoothstep(-.34,-.01,dz)*gone*step(length(fract(gq)-.5),.36); vec3 bg=vec3(.012); k=mix(k,bg,gone); k+=vec3(1.,.42,.1)*ed*step(.001,p)*.95; k=mix(k,vec3(.62,.32,.17)*(.4+h21(floor(gq)+2.)),ash); }
  float v=dot(c*vec2(mix(1.,as,.45),1.),c*vec2(mix(1.,as,.45),1.)); k*=1.-uVig*smoothstep(.1,1.15,v*1.35)*.85;
  float gs=max(1.,uRes.y/1080.); vec2 gp=floor(gl_FragCoord.xy/gs); float gr=h21(gp+uFrame*vec2(17.13,9.71))+h21(gp*1.31+uFrame*vec2(3.7,29.3))-1.; float gr2=vn(gl_FragCoord.xy/gs*.62+uFrame*11.7)-.5; k+=(gr*.55+gr2*.9)*uGrain*.17*(1.-smoothstep(.25,1.05,l)*.72);
  if(uTitleA>0.){ vec2 tu=(vec2(uv.x,uv.y)-.5)/uTitleS+.5; vec4 tt=texture(uTitle,vec2(tu.x,1.-tu.y)); k=k*(1.-tt.a*uTitleA)+tt.rgb*uTitleA; }
  if(uScope>0.){ float h=min(.5,.5*as/2.39); k*=mix(1.,step(abs(gl_FragCoord.y/uRes.y-.5),h),uScope); }
  k+=(h21(gl_FragCoord.xy+uFrame)-.5)/255.; o=vec4(clamp(k,0.,1.),1.); }`;

/** Joins two finished shots. */
export const JOIN = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uA,uB; uniform vec2 uRes; uniform float uK; uniform int uMode;
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 A(vec2 u){ return texture(uA,clamp(u,0.,1.)).rgb; } vec3 B(vec2 u){ return texture(uB,clamp(u,0.,1.)).rgb; }
void main(){ vec2 u=gl_FragCoord.xy/uRes; float k=uK,s=k*k*(3.-2.*k); vec3 c;
  if(uMode==1) c=mix(A(u),B(u),s);
  else if(uMode==2) c=k<.5?A(u)*(1.-smoothstep(0.,.5,k)):B(u)*smoothstep(.5,1.,k);
  else if(uMode==3){ c=k<.35?A(u):B(u); c=mix(c,vec3(1.),pow(1.-abs(k-.35)/(k<.35?.35:.65),2.)); }
  else if(uMode==4){ float v=k*(1.-k)*4.; vec3 q=vec3(0); for(int i=0;i<18;i++){ float d=((float(i)+h21(gl_FragCoord.xy))/18.-.5)*.34*v; float x=u.x+s*1.+d; q+=x<1.?A(vec2(x,u.y)):B(vec2(x-1.,u.y)); } c=q/18.; }
  else if(uMode==5){ float v=k*(1.-k)*4.; vec3 q=vec3(0); for(int i=0;i<18;i++){ float f=(float(i)+h21(gl_FragCoord.xy))/18.; vec2 a=(u-.5)/(1.+s*1.8+f*.5*v)+.5; vec2 b=(u-.5)/(.45+s*.55+f*.28*v)+.5; q+=mix(A(a),B(b),smoothstep(.35,.65,k)); } c=q/18.; }
  else if(uMode==6){ float t=floor(k*9.); vec2 b=vec2(floor(u.y*17.),t); float x=(h21(b)-.5)*.32*k*(1.-k)*4.; bool w=h21(vec2(floor(u.x*7.),floor(u.y*11.))+t)<k; vec2 e=vec2(.016,0.)*k*(1.-k)*4.; vec2 p=vec2(fract(u.x+x),u.y); c=w?vec3(B(p+e).r,B(p).g,B(p-e).b):vec3(A(p+e).r,A(p).g,A(p-e).b); }
  else if(uMode==7){ float as=uRes.x/uRes.y; vec2 p=(u-.5)*vec2(as,1.)*2.; float mx=max(as,1.); float op=k<.5?1.-smoothstep(0.,.5,k):smoothstep(.5,1.,k); float h=mix(.0,1.9*mx,pow(op,.7)),w=mix(0.,1.9*mx,pow(op,1.9)); /* vertical pupil: two arcs */ float y=clamp(abs(p.y)/max(h,1e-3),0.,1.); float x=w*(1.-y*y); float d=abs(p.x)-x; float m=smoothstep(.012,-.012,d)*step(abs(p.y),h); vec3 im=k<.5?A(u):B(u); float r=length(p); float iris=.5+.5*sin(atan(p.y,p.x)*64.+sin(r*21.)*1.6); vec3 ic=mix(vec3(.86,.6,.09),vec3(.98,.83,.32),iris*smoothstep(1.1,.15,r))*smoothstep(1.35*mx,.2,r)*(1.-.75*smoothstep(.06,0.,d)); c=mix(ic,im,m); c=mix(c,im,smoothstep(.72,1.,op)); }
  else c=k<.5?A(u):B(u);
  o=vec4(c,1.); }`;
