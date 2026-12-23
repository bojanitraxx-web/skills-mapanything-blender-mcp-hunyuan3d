export const VERT = `#version 300 es
void main(){ vec2 p=vec2((gl_VertexID<<1)&2, gl_VertexID&2); gl_Position=vec4(p*2.-1.,0.,1.); }`;

/** Shared by every world: camera, noise, sky, subject. */
export const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler3D;
out vec4 outColor;
uniform vec2 uRes, uOff;
uniform vec3 uPos, uRight, uUp, uFwd;
uniform float uFoc, uT, uSeed, uNight, uScale, uProbe;
uniform vec3 uSun, uSunC, uZen, uHor, uFogC, uTgt;
uniform int uSubj, uQ;
uniform sampler3D uNoise;
#define PI 3.14159265

float h11(float p){ p=fract(p*.1031); p*=p+33.33; return fract(p*(p+p)); }
float h21(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
float vnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
/* value noise and its analytic gradient */
vec3 dnoise(vec2 p){ vec2 i=floor(p),f=fract(p); vec2 u=f*f*f*(f*(f*6.-15.)+10.), du=30.*f*f*(f*(f-2.)+1.);
  float a=h21(i),b=h21(i+vec2(1,0)),c=h21(i+vec2(0,1)),d=h21(i+vec2(1,1));
  float k=a-b-c+d; return vec3(a+(b-a)*u.x+(c-a)*u.y+k*u.x*u.y, du*vec2((b-a)+k*u.y,(c-a)+k*u.x)); }
const mat2 M2=mat2(.8,-.6,.6,.8);
float fbm(vec2 p,int n){ float s=0.,a=.5; for(int i=0;i<n;i++){ s+=a*vnoise(p); p=M2*p*2.03+17.1; a*=.5; } return s; }
float n3(vec3 p){ return texture(uNoise,p/32.).r; }
float fbm3(vec3 p,int n){ float s=0.,a=.55; for(int i=0;i<n;i++){ s+=a*n3(p); p=p*2.17+vec3(5.2,1.3,8.7); a*=.48; } return s; }

vec3 stars(vec3 rd,float amt){ if(amt<=0.) return vec3(0); vec3 c=vec3(0);
  for(int k=0;k<2;k++){ float s=k==0?90.:170.; vec3 a=abs(rd); vec2 uv; float f;
    if(a.x>a.y&&a.x>a.z){uv=rd.yz/a.x;f=1.+step(0.,rd.x);} else if(a.y>a.z){uv=rd.xz/a.y;f=3.+step(0.,rd.y);} else {uv=rd.xy/a.z;f=5.+step(0.,rd.z);}
    uv*=s; vec2 id=floor(uv); float r=h21(id+f*71.+uSeed); vec2 o=h22(id+f*13.)*.7+.15; float d=length(fract(uv)-o);
    float b=smoothstep(.985-.02*float(k),1.,r); b*=b; float tw=.75+.25*sin(uT*2.+r*900.);
    c+=b*tw*exp(-d*d*90.)*mix(vec3(1.,.78,.6),vec3(.7,.84,1.),fract(r*77.))*2.4; }
  return c*amt; }

vec3 skyBase(vec3 rd){ float y=max(rd.y,0.); float mu=max(dot(rd,uSun),0.);
  vec3 c=mix(uHor,uZen,1.-exp(-y*4.2));
  c+=uSunC*(pow(mu,5.)*.028+pow(mu,40.)*.065+pow(mu,220.)*.12)*(1.-y*.5);
  return c; }
vec3 sky(vec3 rd,bool disc){ vec3 c=skyBase(rd); float mu=max(dot(rd,uSun),0.);
  c+=stars(rd,uNight*smoothstep(0.,.25,rd.y)*1.2);
  if(disc){ if(uNight>.9){ float m=smoothstep(.99962,.99972,mu); vec3 q=rd-uSun; float cr=fbm(q.xy*260.+q.z*190.,3); c=mix(c,vec3(1.5,1.6,1.75)*(.55+.7*cr),m); c+=vec3(.25,.33,.5)*pow(mu,900.)*.5; }
    else c+=uSunC*(smoothstep(.99985,.99993,mu)*9.+pow(mu,1400.)*1.1); }
  if(rd.y>.012){ vec2 p=rd.xz/(rd.y+.09); p=p*.62+uT*vec2(.006,.003)+uSeed*3.7; float q=fbm(p*vec2(.8,1.5)+fbm(p*1.7,3)*.8,5);
    float k=smoothstep(.5,.86,q)*smoothstep(.012,.2,rd.y)*.75; float lit=clamp((fbm(p*vec2(.8,1.5)+uSun.xz*.22,4)-q)*-2.2+.5,0.,1.);
    vec3 cc=mix(uHor*.62+uZen*.45,uSunC*.3+uHor*.75,lit)+uSunC*pow(mu,10.)*.22; c=mix(c,cc,k); }
  return c; }

/* ---- subject, in its own unit space: feet at y=0, about 1 unit tall ---- */
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float cone(vec3 p,float h,float a,float b){ vec2 q=vec2(length(p.xz),p.y); float t=clamp(q.y/h,0.,1.); return max(q.x-mix(a,b,t),max(-q.y,q.y-h))*.88; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
vec2 subj(vec3 p){
  if(uSubj==1){ float wind=sin(p.y*11.-uT*3.2+p.x*7.)*.012*(1.-p.y); vec3 q=p; q.x+=wind; q.z+=wind*1.6-.05*(1.-p.y)*(1.-p.y);
    float fold=sin(atan(q.x,q.z)*9.+q.y*3.)*.011*(1.-q.y);
    float d=cone(q-vec3(0,.05,0),.76,.2+fold,.085); d=smin(d,length((q-vec3(0,.74,0))*vec3(.82,1.3,1.15))-.115,.09);
    d=smin(d,length((q-vec3(0,.905,.008))*vec3(1.08,.88,1.))-.074,.05);
    d=min(d,box(p-vec3(.052,.04,.02),vec3(.028,.05,.045))-.012); d=min(d,box(p-vec3(-.052,.04,-.02),vec3(.028,.05,.045))-.012);
    float st=length(vec2(p.x-.27-.02*p.y,p.z-.05))-.011; st=max(st,max(-p.y,p.y-1.12)); 
    return st<d?vec2(st,2.):vec2(d,1.); }
  if(uSubj==2) return vec2(box(p-vec3(0,.62,0),vec3(.28,.64,.07))-.004,3.);
  if(uSubj==3) return vec2(length(p-vec3(0,.62+.03*sin(uT*.8),0))-.36,4.);
  if(uSubj==4){ vec3 q=p-vec3(0,.66,0); float d=length(vec2(length(q.xy)-.55,q.z))-.026-.006*sin(atan(q.y,q.x)*14.+uT*5.); return vec2(d,5.); }
  if(uSubj==5){ float d=cone(p,.72,.095,.062); float g=box(p-vec3(0,.725,0),vec3(.085,.007,.085)); float l=cone(p-vec3(0,.73,0),.09,.05,.05); float r=cone(p-vec3(0,.82,0),.06,.07,.004);
    float rock=(length((p-vec3(0,-.1,0))*vec3(.55,1.,.55))-.17-.05*vnoise(p.xz*9.)-.03*vnoise(p.xy*17.))*.7;
    vec2 o=vec2(d,6.); if(min(g,r)<o.x)o=vec2(min(g,r),7.); if(l<o.x)o=vec2(l,8.); if(rock<o.x)o=vec2(rock,9.); return o; }
  if(uSubj==6){ p.xz=mat2(.45,-.893,.893,.45)*p.xz; float ro=.05*sin(uT*.9); p.xy=mat2(cos(ro),-sin(ro),sin(ro),cos(ro))*p.xy; p.y+=.012*sin(uT*1.3)+.01;
    vec3 q=p-vec3(0,.05,0); float w=.095*sqrt(max(0.,1.-pow(abs(q.z)/.42,2.2))); float hu=max(abs(q.x)-w*(.55+q.y*4.),max(abs(q.z)-.42,abs(q.y)-.055))*.6;
    float m=max(length(p.xz-vec2(0,.02))-.006,abs(p.y-.55)-.5);
    float v=p.y-.16; float bel=.075*sin(clamp(v/.8,0.,1.)*PI); float s1=max(abs(p.x-bel*smoothstep(0.,.3,.02-p.z))-.004,max(max(-v,p.z-.01),-(p.z+.36*(1.-v/.84))))*.7;
    float s2=max(abs(p.x-bel*.8)-.004,max(max(-(v+.02),.035-p.z),p.z-.035-.33*(1.-v/.7)))*.7;
    vec2 o=vec2(hu,10.); if(m<o.x)o=vec2(m,7.); if(min(s1,s2)<o.x)o=vec2(min(s1,s2),11.); return o; }
  return vec2(1e5,0.); }
float subjHit(vec3 ro,vec3 rd,float tmax,out float mat){ mat=0.; if(uSubj==0) return -1.; vec3 o=(ro-uTgt)/uScale; vec3 c=vec3(0,.58,0);
  vec3 oc=o-c; float b=dot(oc,rd),q=dot(oc,oc)-.62; q=b*b-q; if(q<0.) return -1.; q=sqrt(q); float t=max(-b-q,0.),e=min(-b+q,tmax/uScale);
  for(int i=0;i<72;i++){ if(t>e) break; vec2 d=subj(o+rd*t); if(d.x<.0011+.0004*t){ mat=d.y; return t*uScale; } t+=d.x*.85; } return -1.; }
vec3 subjN(vec3 p){ vec3 o=(p-uTgt)/uScale; vec2 e=vec2(.0016,-.0016); return normalize(e.xyy*subj(o+e.xyy).x+e.yyx*subj(o+e.yyx).x+e.yxy*subj(o+e.yxy).x+e.xxx*subj(o+e.xxx).x); }
float subjShadow(vec3 p){ if(uSubj==0||uSubj==4) return 1.; vec3 o=(p-uTgt)/uScale; if(dot(o,o)>90.) return 1.; float s=1.,t=.03; vec3 c=vec3(0,.58,0);
  float b=dot(o-c,uSun),q=dot(o-c,o-c)-.75; if(b*b-q<0.) return 1.; t=max(t,-b-sqrt(max(b*b-q,0.)));
  for(int i=0;i<28;i++){ float d=subj(o+uSun*t).x; s=min(s,9.*d/max(t*.35,.05)); if(s<.02||t>12.) break; t+=clamp(d,.02,.4); } return clamp(s,0.,1.); }
vec3 portal(vec3 ro,vec3 rd){ if(uSubj!=4) return vec3(0); vec3 o=(ro-uTgt)/uScale-vec3(0,.66,0); float t=-o.z/rd.z; if(t<0.) return vec3(0); vec2 q=(o+rd*t).xy; float r=length(q);
  float a=atan(q.y,q.x); float ring=exp(-abs(r-.55)*16.); float sw=vnoise(vec2(a*2.6+uT*1.4,r*9.-uT*2.))*vnoise(vec2(a*5.-uT,r*15.)); 
  return vec3(1.,.52,.2)*ring*1.5+vec3(.35,.62,1.)*sw*smoothstep(.56,.1,r)*1.1*(1.+uNight); }
vec3 portalLight(vec3 p,vec3 n){ if(uSubj!=4) return vec3(0); vec3 l=uTgt+vec3(0,.6*uScale,0)-p; float d=length(l); return vec3(1.,.55,.24)*max(dot(n,l/d),0.)*uScale*uScale*1.6/(d*d+.6*uScale*uScale); }
`;

/** Every world defines: ground(xz), world(ro, rd, t) and reflection sky env(rd). */
export const MAIN = `
vec3 shadeSubj(vec3 p,vec3 rd,float mat){ vec3 n=subjN(p); vec3 a=vec3(.02); float sp=0.,re=0.; vec3 em=vec3(0); vec3 o=(p-uTgt)/uScale;
  if(mat<1.5){ a=vec3(.045,.032,.03); a*=.75+.5*vnoise(o.xy*70.); if(o.y>.62&&o.y<.8) a=mix(a,vec3(.34,.05,.035),.85); re=.02; }
  else if(mat<2.5) a=vec3(.12,.08,.05); else if(mat<3.5){ a=vec3(.008); re=.09; sp=1.; } else if(mat<4.5){ a=vec3(0); re=.92; sp=2.; }
  else if(mat<5.5){ a=vec3(.02); em=vec3(3.2,1.5,.55); } else if(mat<6.5){ a=mix(vec3(.75,.72,.68),vec3(.5,.045,.03),step(.5,fract(o.y*3.6+.12))); re=.03; }
  else if(mat<7.5){ a=vec3(.05,.045,.045); re=.05; } else if(mat<8.5){ a=vec3(.1); em=vec3(5.,3.8,2.)*(.25+uNight*1.2); }
  else if(mat<9.5){ a=vec3(.055,.05,.046)*(.6+.8*vnoise(o.xy*40.)); re=.03; } else if(mat<10.5){ a=o.y<.055?vec3(.22,.03,.02):vec3(.3,.17,.08); re=.05; } else a=vec3(.8,.76,.68);
  float nl=max(dot(n,uSun),0.); if(mat>10.5) nl=max(nl,.65*max(dot(-n,uSun),0.)); float sh=1.;
  { vec3 q=o+n*.012; float t=.02; for(int i=0;i<14;i++){ float d=subj(q+uSun*t).x; sh=min(sh,7.*d/t); t+=clamp(d,.03,.2); } sh=clamp(sh,0.,1.); }
  float fr=pow(1.-max(dot(n,-rd),0.),5.); vec3 amb=mix(uFogC*.45+uHor*.12,uZen*1.3+uHor*.35,n.y*.5+.5); vec3 r=reflect(rd,n);
  vec3 c=a*(uSunC*nl*sh+amb+portalLight(p,n)); c+=env(r)*mix(re,1.,fr*(sp>0.?1.:.35)); if(sp>0.) c+=uSunC*pow(max(dot(r,uSun),0.),300.)*sh*sp;
  c+=uSunC*a*4.*pow(max(dot(rd,uSun),0.),4.)*pow(1.-max(dot(n,-rd),0.),2.)*sh+em; return c; }
vec3 beam(vec3 ro,vec3 rd,float t){ if(uSubj!=5) return vec3(0); vec3 l=uTgt+vec3(0,.775*uScale,0); float a=uT*.7; vec3 d=vec3(cos(a),0.,sin(a)); vec3 s=vec3(0);
  float mx=min(t,uScale*26.),gl=0.; for(int i=0;i<22;i++){ float k=(float(i)+.5)/22.*mx; vec3 p=ro+rd*k-l; float x=abs(dot(p,d)); float r=length(p-d*dot(p,d)); gl+=exp(-r*r/(x*x*.0035+uScale*uScale*.0011))/(1.+x*x/(uScale*uScale*30.)); }
  float g=length(cross(rd,l-ro)); s+=vec3(1.,.84,.55)*gl/22.*mx/uScale*.16*(.15+uNight*1.3+.35*step(.2,uNight)); s+=vec3(1.,.8,.5)*exp(-g*g/(uScale*uScale*.006))*(.15+uNight)*step(length(l-ro),t+uScale); return s; }
void main(){
  if(uProbe>.5){ outColor=vec4(ground(uTgt.xz),0.,0.,1.); return; }
  vec2 q=(2.*(gl_FragCoord.xy+uOff)-uRes)/uRes.y; vec3 rd=normalize(uFwd*uFoc+uRight*q.x+uUp*q.y); vec3 ro=uPos; ro.y=max(ro.y,ground(ro.xz)+clearance());
  float t=1e5; vec3 c=world(ro,rd,t); float m; float ts=subjHit(ro,rd,t,m); if(ts>0.){ c=haze(shadeSubj(ro+rd*ts,rd,m),ro,rd,ts); t=ts; }
  float tp=(uTgt.z-ro.z)/rd.z; if(tp>0.&&tp<t+.4*uScale) c+=portal(ro,rd); c+=beam(ro,rd,t);
  outColor=vec4(max(min(c,vec3(60.)),0.),min(t,6e4));
}`;

export const WORLD_GLSL: Record<string, string> = {
ocean: `
float clearance(){ return 1.4; }
float wv(vec2 p,int n){ p+=uSeed*31.; float f=.055,a=1.,s=0.,w=0.,sp=.9,an=.4; for(int i=0;i<n;i++){ vec2 d=vec2(sin(an),cos(an)); float x=dot(p,d)*f+uT*sp; float e=exp(sin(x)-1.); float dx=e*cos(x);
   p-=d*dx*a*2.6; s+=e*a; w+=a; a*=.83; f*=1.24; sp*=1.1; an+=2.399+.31*float(i); } return s/w; }
float H=4.6;
float ground(vec2 p){ return (wv(p,14)-.55)*H; }
vec3 env(vec3 rd){ rd.y=abs(rd.y); return skyBase(rd); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float f=1.-exp(-pow(t*.0007,1.3)); return mix(c,skyBase(vec3(rd.x,.015,rd.z))*.92,f); }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 s=sky(rd,true); float top=H*.47,bot=-H*.42; if(rd.y>=-.0004&&ro.y>top) return s;
  float ta=max((top-ro.y)/rd.y,0.), tb=rd.y<0.?(bot-ro.y)/rd.y:4000.; if(ro.y<top) ta=0.; tb=min(tb,6000.); float d=ta; int N=uQ>1?90:56; bool hit=false; float pd=ta;
  for(int i=0;i<N;i++){ vec3 p=ro+rd*d; float h=p.y-ground(p.xz); if(h<.004*d*.25+.004){ hit=true; break; } pd=d; d+=h*(.75+d*.0016); if(d>tb){ hit=rd.y<0.; d=tb; break; } }
  if(!hit&&rd.y>=0.) return s; t=d; vec3 p=ro+rd*d; float e=max(.018,d*.0011); int ns=d<70.?26:(d<400.?20:14);
  float h0=wv(p.xz,ns)*H,hx=wv(p.xz+vec2(e,0),ns)*H,hz=wv(p.xz+vec2(0,e),ns)*H; vec3 n=normalize(vec3(h0-hx,e,h0-hz)); n=normalize(n*vec3(1.55,1.,1.55)); n=normalize(mix(n,vec3(0,1,0),clamp(d/3200.,0.,.8)));
  float fr=.02+.98*pow(1.-max(dot(n,-rd),0.),5.); vec3 r=reflect(rd,n); r.y=abs(r.y)+.01; r=normalize(r);
  r=normalize(mix(r,vec3(r.x,r.y+.28,r.z),clamp(d/220.,.25,1.))); vec3 refl=skyBase(r)*.82; float crest=clamp((h0/H+.12)*1.9,0.,1.); vec3 deep=mix(vec3(.004,.022,.036),vec3(.008,.05,.062),1.-uNight)*(uZen*1.4+uHor*.8+.05);
  float back=pow(max(dot(rd,vec3(uSun.x,0,uSun.z)),0.),3.); vec3 sss=vec3(.02,.17,.14)*crest*(dot(uSunC,vec3(.33))*.16+back*dot(uSunC,vec3(.33))*.22);
  vec3 c=mix(deep+sss,refl,fr); float sh=subjShadow(p); float sp=pow(max(dot(r,uSun),0.),mix(420.,90.,clamp(d/900.,0.,1.))); c+=uSunC*sp*mix(2.6,.5,clamp(d/900.,0.,1.))*sh;
  if(uSubj!=0){ float m; float q=subjHit(p+vec3(0,.05,0),r,400.,m); if(q>0.) c=mix(c,uFogC*.14,min(fr*1.6,.8)); }
  float foam=smoothstep(1.1,1.42,crest+fbm(p.xz*.5+uT*.1,5)*1.1-.42)*smoothstep(300.,40.,d); foam*=smoothstep(.2,.75,fbm(p.xz*3.1+uT*.3,4)); c=mix(c,(uSunC*.28+uHor*.55+uZen*.4),foam*.62);
  return haze(c+portalLight(p,n)*.25,ro,rd,d); }`,

montagnes: `
float clearance(){ return 1.; }
float terr(vec2 p,int n){ vec2 q=p*.0021+uSeed*7.3+3.1; float a=0.,b=1.; vec2 d=vec2(0); for(int i=0;i<n;i++){ vec3 v=dnoise(q); d+=v.yz*b*.75; a+=b*v.x/(1.+dot(d,d)); b*=.49; q=mat2(-.737,-.675,.675,-.737)*q*2.02+3.7; } return a; }
float ped(vec2 p){ float r=length(p*vec2(1.,.62)+vec2(0,4.)); return smoothstep(44.,6.,r+7.*vnoise(p*.17)); }
float hgt(vec2 p,int n){ float far=smoothstep(60.,900.,length(p)); float ridge=smoothstep(.62,1.25,terr(p*.23+40.,3)); float h=(terr(p,n)-.62)*mix(130.,mix(250.,560.,ridge),far)-mix(105.,70.,far)-50.*exp(-pow(p.x/(120.+abs(p.y)*.22),2.))*step(0.,p.y); float k=ped(p); return mix(h,16.+2.6*vnoise(p*.21+uSeed)+.5*vnoise(p*.9)+.16*vnoise(p*3.1),k); }
float ground(vec2 p){ return hgt(p,7); }
vec3 env(vec3 rd){ return rd.y>0.?skyBase(rd):uFogC*.7; }
const float SEA=-26.;
float seaH(vec2 p){ p+=uT*vec2(2.2,.9); return SEA+34.*(fbm(p*.006+uSeed,4)-.42)+7.*(fbm(p*.03,3)-.5); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float f=1.-exp(-t*.00016-pow(t*.00021,2.)); float mu=max(dot(rd,uSun),0.); vec3 fc=mix(skyBase(normalize(vec3(rd.x,.06,rd.z))),uFogC,.35)+uSunC*pow(mu,8.)*.07; return mix(c,fc,f); }
vec3 seaCol(vec3 p,vec3 rd){ float e=9.; float h=seaH(p.xz); vec3 n=normalize(vec3(h-seaH(p.xz+vec2(e,0)),e*1.15,h-seaH(p.xz+vec2(0,e)))); float l=clamp(dot(n,uSun)*.75+.3,0.,1.); float mu=max(dot(rd,uSun),0.);
  return mix(uZen*.75+uFogC*.42,uSunC*.27+uFogC*.72,l)+uSunC*pow(mu,5.)*.09; }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 s=sky(rd,true); float d=.4; int N=uQ>1?260:170; bool hit=false; float pd=0.; float ds=1e5; bool seaHit=false; float prevS=1.;
  for(int i=0;i<N;i++){ vec3 p=ro+rd*d; if(p.y>420.&&rd.y>0.) break; float h=p.y-hgt(p.xz,d<120.?8:6); float hs=p.y-seaH(p.xz); if(hs<0.&&!seaHit&&d>30.){ ds=mix(pd,d,.5); seaHit=true; if(hs<-26.) break; }
    if(h<.0011*d||(i==N-1&&h<.02*d)){ hit=true; break; } pd=d; d+=max(h*.42,.0016*d); if(d>9000.) break; }
  if(!hit&&!seaHit) return s; vec3 c=s; float th=hit?d:1e5;
  if(hit){ vec3 p=ro+rd*d; float e=max(.012,d*.0009); int n1=d<160.?12:9; float h0=hgt(p.xz,n1); vec3 n=normalize(vec3(h0-hgt(p.xz+vec2(e,0),n1),e,h0-hgt(p.xz+vec2(0,e),n1)));
    float k=ped(p.xz); vec3 rock=mix(vec3(.085,.072,.066),vec3(.17,.145,.125),fbm(p.xz*.06+p.y*.05,4)); rock*=.62+.7*vnoise(vec2(p.y*.7+vnoise(p.xz*.05)*9.,length(p.xz)*.05)); rock*=.7+.6*vnoise(p.xz*4.);
    float sl=n.y+.22*(fbm(p.xz*.045,3)-.5)+.1*(vnoise(p.xz*1.7)-.5); float sn=smoothstep(.56,.75,sl)*smoothstep(-70.,-5.,p.y+18.*fbm(p.xz*.02,3)); vec3 a=mix(rock,vec3(.8,.84,.92),sn);
    float sh=1.; { float q=max(1.2,d*.004); for(int i=0;i<(uQ>1?34:18);i++){ vec3 o=p+uSun*q; float h=o.y-hgt(o.xz,5); sh=min(sh,11.*h/q); if(sh<.01||o.y>330.) break; q+=clamp(h*.7,1.5+q*.03,90.); } sh=clamp(sh,0.,1.); } sh*=subjShadow(p);
    float nl=max(dot(n,uSun),0.); vec3 amb=mix(uFogC*.35,uZen*1.25+uHor*.32,n.y*.5+.5); c=a*(uSunC*nl*sh+amb+uHor*.1*max(dot(n,-uSun),0.)+portalLight(p,n)); c+=sn*uSunC*sh*pow(max(dot(reflect(rd,n),uSun),0.),18.)*.12;
    c=haze(c,ro,rd,d); if(p.y<SEA+45.&&d>40.){ float f=smoothstep(14.,-9.,p.y-seaH(p.xz)); c=mix(c,haze(seaCol(p,rd),ro,rd,d),f); } }
  if(seaHit&&ds<th){ vec3 p=ro+rd*ds; float thick=hit?clamp((th-ds)*.035,0.,1.):1.; c=mix(c,haze(seaCol(p,rd),ro,rd,ds),thick*smoothstep(28.,110.,ds)); if(thick>.5) th=ds; }
  t=th; return c; }`,

desert: `
float clearance(){ return .9; }
float dune(vec2 p){ p+=uSeed*57.; vec2 w=vec2(vnoise(p*.0065),vnoise(p*.0065+9.2)); float h=0.; vec2 q=p*M2; float x=q.x*.013+w.x*3.4+.55*vnoise(q*.017); float f=fract(x); float c=f<.7?smoothstep(0.,.7,f):1.-smoothstep(.7,1.,f); c=mix(c,sin(f*PI),.18); h+=c*19.*(.35+w.y);
  q=p*mat2(.6,.8,-.8,.6); x=q.x*.041+w.y*4.+vnoise(q*.05); f=fract(x); c=f<.68?smoothstep(0.,.68,f):1.-smoothstep(.68,1.,f); h+=c*3.6*w.x; h+=9.*vnoise(p*.004); return h; }
float ped(vec2 p){ return smoothstep(34.,5.,length(p*vec2(1.,.75)+vec2(0,4.))); }
float base(){ return 19.; }
float ground(vec2 p){ float far=smoothstep(50.,420.,length(p)); return mix(dune(p)*mix(.85,1.5,far),base()+1.7*vnoise(p*.07+uSeed)+.3*sin(p.x*.18+p.y*.11),ped(p)); }
vec3 env(vec3 rd){ return rd.y>0.?skyBase(rd):uFogC*.55; }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float f=1.-exp(-t*.00062-pow(t*.0007,2.)); float mu=max(dot(rd,uSun),0.); vec3 fc=mix(skyBase(normalize(vec3(rd.x,.05,rd.z))),uFogC,.45)+uSunC*pow(mu,7.)*.09; return mix(c,fc,f); }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 s=sky(rd,true); float d=.3; int N=uQ>1?240:160; bool hit=false;
  for(int i=0;i<N;i++){ vec3 p=ro+rd*d; if(p.y>62.&&rd.y>0.) break; float h=p.y-ground(p.xz); if(h<.0012*d||(i==N-1&&h<.03*d)){ hit=true; break; } d+=max(h*.5,.0022*d); if(d>3500.) break; }
  if(!hit) return s; t=d; vec3 p=ro+rd*d; float e=max(.02,d*.0011); float h0=ground(p.xz); vec3 n=normalize(vec3(h0-ground(p.xz+vec2(e,0)),e,h0-ground(p.xz+vec2(0,e))));
  float rip=smoothstep(85.,8.,d); if(rip>0.){ vec2 q=p.xz*M2; float w=fbm(p.xz*.24,3)*7.; vec2 g=vec2(cos(q.x*8.5+w+q.y*.6),.24*cos(q.x*8.5+w+q.y*.6)); g+=.55*vec2(vnoise(p.xz*46.)-.5,vnoise(p.xz*46.+7.)-.5); n=normalize(n+vec3(g.x,0,g.y)*.17*rip); }
  float sh=1.; { float q=max(.8,d*.004); for(int i=0;i<(uQ>1?30:18);i++){ vec3 o=p+uSun*q; float h=o.y-ground(o.xz); sh=min(sh,9.*h/q); if(sh<.01||o.y>62.) break; q+=clamp(h*.8,.8+q*.03,40.); } sh=clamp(sh,0.,1.); } sh*=subjShadow(p);
  vec3 a=mix(vec3(.46,.265,.135),vec3(.62,.4,.225),fbm(p.xz*.03,3)); a*=.9+.2*vnoise(p.xz*90.); float nl=max(dot(n,uSun),0.); vec3 amb=mix(uFogC*.35,uZen*1.05+uHor*.34,n.y*.5+.5);
  vec3 c=a*(uSunC*nl*sh+amb+portalLight(p,n)); float gl=step(.9965,h21(floor(p.xz*60.)))*smoothstep(22.,3.,d); c+=uSunC*gl*sh*.5*pow(max(dot(reflect(rd,n),uSun),0.),6.);
  float blow=fbm(vec2(p.x*.05-uT*.9,p.z*.16)+uSeed,4); c=mix(c,uFogC*.6+uSunC*.16,smoothstep(.5,.85,blow)*.26*smoothstep(4.,40.,d)); return haze(c,ro,rd,d); }`,

ville: `
float clearance(){ return .5; }
const float C=26.; const float HW=8.6;
float ground(vec2 p){ return 0.; }
vec3 pal(float h){ return .5+.5*cos(6.2831*(h+vec3(0.,.36,.62))); }
vec3 neon(float h){ return h<.3?vec3(1.,.09,.42):h<.55?vec3(.08,.72,1.):h<.72?vec3(1.,.45,.08):h<.88?vec3(.55,.16,1.):vec3(.1,1.,.62); }
vec3 env(vec3 rd){ vec3 g=mix(uFogC,uHor,.4)*.8+vec3(.05,.012,.05)*(.3+uNight); return mix(g,skyBase(rd),smoothstep(.35,.9,rd.y))+(.25+uNight)*neon(fract(floor(atan(rd.x,rd.z)*3.)*.37))*.16*smoothstep(.5,0.,abs(rd.y-.12)); }
vec3 glowC(){ return mix(uFogC*.8,vec3(.085,.03,.095),.35+.45*uNight); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float f=1.-exp(-t*.0052); vec3 g=glowC()+uSunC*pow(max(dot(rd,uSun),0.),12.)*.05*(1.-uNight); return mix(c,g,min(f,.94)); }
/* cell: x index skips the street, buildings on both sides */
vec4 bld(vec2 id){ float h=h21(id*1.37+uSeed*3.1); float side=abs(id.x)-.5; float ht=mix(18.,62.,h*h)+side*15.*h21(id+4.7); return vec4(ht,h21(id+11.3),h21(id+23.1),h21(id+31.7)); }
vec2 cellC(vec2 id){ return vec2((id.x>0.?1.:-1.)*(HW+C*.5+(abs(id.x)-.5)*(C+1.5)),(id.y+.5)*C); }
vec2 idAt(vec2 p){ float s=p.x>0.?1.:-1.; return vec2(s*(max(floor((abs(p.x)-HW)/(C+1.5)),0.)+.5),floor(p.y/C)); }
bool aabb(vec3 ro,vec3 rd,vec3 c,vec3 b,out float t,out vec3 n){ vec3 m=1./rd,q=m*(ro-c),k=abs(m)*b; vec3 a=-q-k,z=-q+k; float tn=max(max(a.x,a.y),a.z),tf=min(min(z.x,z.y),z.z); t=tn; n=-sign(rd)*step(a.yzx,a.xyz)*step(a.zxy,a.xyz); return tn<tf&&tn>0.; }
float trace(vec3 ro,vec3 rd,out vec3 n,out vec2 id,float mx){ float best=1e5; n=vec3(0,1,0); id=vec2(0); float t=0.; float s=sign(rd.x);
  for(int i=0;i<(uQ>1?44:30);i++){ vec3 p=ro+rd*(t+.05); if(t>mx||best<t) break; float stepL=1e5;
    if(abs(p.x)<HW){ float e=((rd.x>0.?HW:-HW)-p.x)/rd.x; t+=max(e,0.)+.06; if(abs(rd.x)<1e-4) break; continue; }
    vec2 c=idAt(p.xz); vec4 b=bld(c); vec2 cc=cellC(c); vec3 nn; float th; if(aabb(ro,rd,vec3(cc.x,b.x*.5,cc.y),vec3(C*.5-.6*step(.5,b.y),b.x*.5,C*.5-.9),th,nn)&&th<best){ best=th; n=nn; id=c; }
    if(b.z>.45){ if(aabb(ro,rd,vec3(cc.x,b.x*.5+b.w*7.,cc.y),vec3(C*.28,b.x*.5+b.w*7.,C*.28),th,nn)&&th<best){ best=th; n=nn; id=c; } }
    float ex=1e5,ez=1e5; if(rd.x!=0.){ float edge=cc.x+s*(C+1.5)*.5; ex=(edge-p.x)/rd.x; if(ex<=0.) ex=1e5; } if(rd.z!=0.){ float edge=cc.y+sign(rd.z)*C*.5; ez=(edge-p.z)/rd.z; if(ez<=0.) ez=1e5; } t+=min(ex,ez)+.06; }
  return best; }
vec3 face(vec3 p,vec3 n,vec2 id,float d){ vec4 b=bld(id); vec2 uv=abs(n.x)>.5?vec2(p.z,p.y):vec2(p.x,p.y); if(n.y>.5) return vec3(.02)*(uSunC*max(uSun.y,0.)+uZen*2.); 
  float lod=clamp(d/170.,0.,1.); vec2 g=vec2(mix(1.15,1.9,b.y),mix(2.7,3.3,b.z)); vec2 q=uv/g; vec2 w=floor(q),f=fract(q)-.5; float r=h21(w+id*17.); float on=step(mix(.78,.4,uNight),r); float fr=smoothstep(.41,.34,abs(f.x))*smoothstep(.37,.3,abs(f.y)); fr=mix(fr,.5,lod);
  vec3 wc=mix(vec3(1.,.62,.3),vec3(.62,.82,1.),step(.72,h21(w+3.3)))*(.25+.9*h21(w+8.1)); float br=.35+1.25*uNight; wc*=(.2+1.1*pow(vnoise(vec2(uv.x*2.2,uv.y*3.)+w*7.),1.5))*mix(.55,1.,lod);
  vec3 wall=mix(vec3(.035,.036,.042),vec3(.075,.062,.058),b.w); wall*=.75+.4*vnoise(uv*vec2(.6,2.3)); vec3 amb=uZen*.9+uHor*.35+glowC()*.9; vec3 c=wall*(uSunC*max(dot(n,uSun),0.)*.55+amb);
  c=mix(c,mix(skyBase(reflect(vec3(0,.2,1),n))*.12+.004,wc*br,on*min(1.,.35+uNight+.3)),fr); c+=vec3(.12)*uSunC*max(dot(n,uSun),0.)*fr*.1;
  if(p.y<4.6){ float sh=h21(vec2(floor(uv.x/6.5),id.x*3.+id.y)); vec3 sc=mix(vec3(1.,.72,.42),neon(sh),.45); float win=smoothstep(3.1,2.9,p.y)*smoothstep(.35,.5,p.y)*smoothstep(.47,.44,abs(fract(uv.x/6.5)-.5)); c+=sc*win*(.12+.42*uNight)*step(.42,sh)*(.12+1.1*pow(vnoise(uv*vec2(2.7,1.6)+sh*40.),2.)); float aw=smoothstep(.16,.02,abs(p.y-3.6)); c+=neon(fract(sh*7.3))*aw*1.7*(.3+uNight)*step(.5,sh); }
  return c; }
vec3 signs(vec3 ro,vec3 rd,float mx,out float ts){ ts=1e5; vec3 c=vec3(0); for(int s=0;s<2;s++){ float sx=s==0?-1.:1.; float x=sx*(HW-1.1); float t=(x-ro.x)/rd.x; for(int k=0;k<1;k++){ } 
    /* flags perpendicular to the facade, one every C/2 */
    float z0=ro.z; for(int i=0;i<9;i++){ float zi=(floor(ro.z/13.)+float(i)*sign(rd.z)+(rd.z>0.?1.:0.))*13.; float tt=(zi-ro.z)/rd.z; if(tt<0.||tt>mx) continue; vec3 p=ro+rd*tt; float h=h21(vec2(zi*.77+uSeed,sx*3.)); if(h<.22) continue; float w=mix(.45,.95,fract(h*13.)),hh=mix(1.2,4.4,fract(h*29.)); vec2 q=vec2(p.x-sx*(HW-w-.25),p.y-mix(5.,12.5,fract(h*7.))); vec2 e=abs(q)-vec2(w,hh); float sd=max(e.x,e.y); 
      vec3 nc=neon(fract(h*3.7)); float flick=1.-.5*step(.93,h11(floor(uT*11.)+zi))*step(.6,fract(h*51.)); float gl=exp(-max(sd,0.)*1.5)*.13*exp(-tt*.012); c+=nc*gl*(.35+uNight)*flick; if(sd<0.&&tt<ts){ ts=tt; float gy=q.y*(1.6/w); vec2 id=vec2(floor(gy),zi); vec2 f=vec2(q.x/w,fract(gy)*2.-1.); float r1=h21(id),r2=h21(id+5.),r3=h21(id+9.);
        float str=smoothstep(.17,.06,min(min(abs(abs(f.x)-.5*r1-.12),abs(f.y-.8*r2+.4)),abs(f.x+f.y*(r3-.5)*2.)))*step(abs(f.x),.72)*step(abs(f.y),.72); float bd=smoothstep(.12,.04,abs(sd+.08)); c=c*.0+nc*(.1+2.1*str+1.5*bd)*(.4+.8*uNight)*flick; } } } return c; }
vec3 cars(vec3 ro,vec3 rd,float mx){ vec3 c=vec3(0); for(int l=0;l<2;l++){ float sx=l==0?-1.:1.; for(int i=0;i<7;i++){ float sp=l==0?9.:-11.; float z=mod(float(i)*34.+h11(float(i)+float(l)*7.+uSeed)*18.+uT*sp-ro.z+120.,238.)-120.+ro.z; if(abs(z-uTgt.z)<9.) continue; for(int k=0;k<2;k++){ vec3 q=vec3(sx*4.3+(float(k)-.5)*1.35,.72,z); vec3 o=q-ro; float t=dot(o,rd); if(t<0.||t>mx) continue; float d2=dot(o,o)-t*t; vec3 col=(l==0)==(rd.z>0.)?vec3(1.,.05,.03):vec3(1.,.86,.66); c+=col*(exp(-d2*60.)*3.2+exp(-d2*2.2)*.18)*exp(-t*.01); } } } return c*(.4+.7*uNight); }
vec3 road(vec3 p,vec3 rd,out vec3 n,out float wet){ float pud=fbm(p.xz*.23+uSeed*3.,4); wet=smoothstep(.36,.56,pud); vec2 g=vec2(vnoise(p.xz*13.)-.5,vnoise(p.xz*13.+4.)-.5)*mix(.09,.008,wet); vec2 rp=p.xz*1.7; vec2 ri=floor(rp); vec2 o=h22(ri)*.6+.2; float ph=fract(uT*1.3+h21(ri)); float dd=length(fract(rp)-o); g+=normalize(fract(rp)-o+1e-4)*sin((dd-ph*.5)*50.)*exp(-dd*7.)*(1.-ph)*.05*wet; n=normalize(vec3(g.x,1.,g.y));
  vec3 a=vec3(.022,.022,.025)*(.7+.6*vnoise(p.xz*31.)); float side=step(HW-2.6,abs(p.x)); a=mix(a,vec3(.05,.048,.047)*(.75+.35*step(.05,fract(p.z*.55))*step(.05,fract(p.x*.55))),side); float ln=smoothstep(.09,.06,abs(p.x))*step(.42,fract(p.z*.16)); a=mix(a,vec3(.32,.3,.26),ln*.7); return a; }
vec3 world(vec3 ro,vec3 rd,out float t){ vec3 n; vec2 id; float tb=trace(ro,rd,n,id,420.); float tg=rd.y<0.?-ro.y/rd.y:1e5; t=min(tb,tg); vec3 c; 
  if(t>400.){ c=sky(rd,true); c=mix(c,glowC(),smoothstep(.55,.0,rd.y)); t=1e5; }
  else if(tb<tg) c=haze(face(ro+rd*tb,n,id,tb),ro,rd,tb);
  else { vec3 p=ro+rd*tg; vec3 rn; float wet; vec3 a=road(p,rd,rn,wet); float sh=subjShadow(p); vec3 amb=uZen*.8+uHor*.3+glowC()*1.3; c=a*(uSunC*max(uSun.y,0.)*sh*.8+amb+portalLight(p,rn)); 
    vec3 r=reflect(rd,rn); r.y=abs(r.y); float fr=.035+.965*pow(1.-max(dot(rn,-rd),0.),5.); fr=min(fr*mix(.65,1.5,wet)+.03,1.); vec3 n2; vec2 i2; float tr=trace(p+vec3(0,.02,0),r,n2,i2,160.); vec3 rc=tr<160.?haze(face(p+r*tr,n2,i2,tr+40.),p,r,tr):mix(glowC(),skyBase(r),smoothstep(.1,.7,r.y)); float q; rc+=signs(p,r,min(tr,160.),q); rc+=cars(p,r,min(tr,160.)); 
    float m; float sq=subjHit(p+vec3(0,.02,0),r,40.,m); if(sq>0.) rc=m>4.5&&m<5.5?vec3(3.,1.4,.5):vec3(.012,.01,.014)+uFogC*.05; c+=rc*fr; c=haze(c,ro,rd,tg); }
  float q; vec3 sg=signs(ro,rd,min(t,240.),q); if(q<t){ c=haze(sg,ro,rd,q); t=q; } else c+=sg; c+=cars(ro,rd,min(t,240.)); return c; }`,

foret: `
float clearance(){ return .7; }
const float C=5.4;
float ground(vec2 p){ float h=2.3*vnoise(p*.05+uSeed)+.5*vnoise(p*.21)+.05*vnoise(p*1.7); float r=length(p); return h+smoothstep(26.,120.,r)*9.*vnoise(p*.013+4.); }
bool clear(vec2 c){ vec2 q=c; q.y+=5.; return length(q*vec2(1.25,.62))<8.4; }
vec4 tree(vec2 id){ vec2 o=(h22(id+uSeed*5.)-.5)*C*.46; vec2 c=(id+.5)*C+o; float h=mix(6.5,13.5,h21(id+7.7)); if(h21(id+2.9)<.13||clear(c)) h=0.; return vec4(c,h,h21(id+15.)); }
float fir(vec3 p,float h,float s,float det){ float y=p.y/h; if(y>1.02) return length(vec3(p.x,p.y-h,p.z)); float r=length(p.xz); float a=atan(p.z,p.x); float tr=max(r-.17*(1.-y*.8),-p.y);
  float lay=y*h*1.15; float saw=fract(-lay+.13*sin(a*5.+floor(lay)*2.1+s*20.)); float R=(1.02-y)*h*.205*(.52+.48*saw)*(.86+.2*sin(a*7.+floor(lay)*4.)); R+=det*(.16*(n3(vec3(p.x,p.y*1.4,p.z)*2.6+s*9.)-.5)+.07*(n3(p*8.)-.5)); float d=max(r-R,(.1-y)*h); return min(tr,d*.62); }
vec2 map(vec3 p,float det){ float g=(p.y-ground(p.xz))*.8; vec2 id=floor(p.xz/C); float d=1e5,s=0.; vec4 t=tree(id); vec2 l=p.xz-(id+.5)*C; float bd=C*.5-max(abs(l.x),abs(l.y))+.35; if(t.z>0.){ float gy=ground(t.xy); d=fir(vec3(p.x-t.x,p.y-gy+.1,p.z-t.y),t.z,t.w,det); s=t.w; } 
  vec2 nb=abs(l.x)>abs(l.y)?vec2(sign(l.x),0):vec2(0,sign(l.y)); vec4 t2=tree(id+nb); if(t2.z>0.){ float d2=fir(vec3(p.x-t2.x,p.y-ground(t2.xy)+.1,p.z-t2.y),t2.z,t2.w,det); if(d2<d){ d=d2; s=t2.w; } } d=min(d,bd+C*.42); return g<d?vec2(g,0.):vec2(d,1.+s); }
vec3 env(vec3 rd){ return mix(uFogC*.45,skyBase(rd),smoothstep(-.05,.5,rd.y)); }
vec3 fogCol(vec3 rd){ float mu=max(dot(rd,uSun),0.); return mix(uFogC,uHor,.3)*.82+uSunC*(pow(mu,5.)*.13+pow(mu,30.)*.14); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float n=fbm3(vec3(ro+rd*min(t,26.))*vec3(.16,.32,.16)+uT*vec3(.1,0.,.05),3); float f=1.-exp(-t*.0155*(.45+1.1*n)); return mix(c,fogCol(rd),min(f,.97)); }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 s=sky(rd,true); float d=.15; vec2 m=vec2(0); bool hit=false; int N=uQ>1?200:140;
  for(int i=0;i<N;i++){ vec3 p=ro+rd*d; if(p.y>34.&&rd.y>0.) break; m=map(p,d<34.?1.:.5); if(m.x<.0014*d+.002||(i==N-1&&m.x<.03*d)){ hit=true; break; } d+=m.x*.82; if(d>210.) break; }
  if(!hit) { s=mix(s,fogCol(rd),smoothstep(.62,.02,rd.y)*.92); return s; } t=d; vec3 p=ro+rd*d; vec3 n; vec2 e=vec2(1,-1)*max(.007,d*.0011);
  if(m.y<.5){ float q=max(.02,d*.001); float g0=ground(p.xz)+.03*vnoise(p.xz*7.); n=normalize(vec3(g0-ground(p.xz+vec2(q,0))-.03*vnoise((p.xz+vec2(q,0))*7.),q,g0-ground(p.xz+vec2(0,q))-.03*vnoise((p.xz+vec2(0,q))*7.))); } else n=normalize(e.xyy*map(p+e.xyy,1.).x+e.yyx*map(p+e.yyx,1.).x+e.yxy*map(p+e.yxy,1.).x+e.xxx*map(p+e.xxx,1.).x);
  float sh=1.,q=.12; for(int i=0;i<(uQ>1?34:18);i++){ float h=map(p+n*.05+uSun*q,0.).x; sh=min(sh,7.*h/q); if(sh<.02||q>42.) break; q+=clamp(h,.09,1.7); } sh=clamp(sh,0.,1.)*subjShadow(p); float ao=clamp(.35+map(p+n*.55,0.).x/.62,0.,1.);
  vec3 a; float sn=1.; if(m.y<.5){ a=vec3(.74,.79,.88); } else { sn=smoothstep(.2,.62,n.y+.42*(n3(p*1.9)-.5)); a=mix(vec3(.012,.026,.018)*(.7+.6*fract(m.y*7.)),vec3(.7,.76,.86),sn); }
  float nl=max(dot(n,uSun),0.); nl=mix(nl,.25+.75*nl,m.y>.5?.35:.12); vec3 amb=mix(uFogC*.45,uZen*1.25+uHor*.42,n.y*.5+.5)*ao; vec3 c=a*(uSunC*nl*sh*.85+amb+portalLight(p,n)); float gl=step(.997,h21(floor(p.xz*48.)))*smoothstep(14.,2.,d)*step(m.y,.5); c+=uSunC*gl*sh*.6; return haze(c,ro,rd,d); }`,

nuages: `
float clearance(){ return 3.; }
float ground(vec2 p){ return -4.; }
vec3 env(vec3 rd){ return rd.y>0.?skyBase(rd):mix(uFogC,uSunC*.2+uHor*.6,.5); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ float f=1.-exp(-pow(t*.0011,1.6)); return mix(c,skyBase(normalize(vec3(rd.x,.03,rd.z)))+uSunC*pow(max(dot(rd,uSun),0.),9.)*.05,f); }
float dens(vec3 p,int n){ vec3 q=p*.026+vec3(uSeed*5.,0.,uSeed*9.)+uT*vec3(.045,0.,-.1); float top=-3.+36.*smoothstep(.34,.72,n3(q*.42)*.6+n3(q*.17+3.)*.42); float h=(p.y+10.)/(top+10.); if(h>1.2) return -1.; float f=0.,a=.55; vec3 k=q*vec3(1.,1.2,1.)*1.15; for(int i=0;i<n;i++){ f+=a*(1.-abs(2.*n3(k)-1.)); k=k*2.23+vec3(5.2,1.3,8.7); a*=.47; } return clamp((f-.5-.46*h*h)*3.4,-1.,1.); }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 s=sky(rd,true); float top=33.,bot=-10.; float ta=0.,tb=1400.; if(ro.y>top){ if(rd.y>=0.) return s; ta=(top-ro.y)/rd.y; } if(rd.y<0.) tb=min(tb,(bot-ro.y)/rd.y); else if(ro.y<top) tb=min(tb,(top-ro.y)/rd.y);
  float tr=1.; vec3 c=vec3(0); int N=uQ>1?110:58; float mu=dot(rd,uSun); float ph=.42+.95*pow(max(mu,0.),7.)+.3*pow(max(mu,0.),40.)*2.; float d=ta+h21(gl_FragCoord.xy+uOff*31.)*1.2; float dt=.6; float acc=0.,w=0.;
  for(int i=0;i<N;i++){ dt=max(.85,d*(uQ>1?.017:.032)); if(d>tb||tr<.02) break; vec3 p=ro+rd*d; float a=dens(p,d<160.?5:4); if(a>0.){ float l=max(dens(p+uSun*2.6,3),0.)*2.6+max(dens(p+uSun*8.,3),0.)*6.+max(dens(p+uSun*19.,2),0.)*9.; float li=exp(-l*.42)*.86+exp(-l*.085)*.2; float hh=clamp((p.y+10.)/38.,0.,1.); float pw=1.-exp(-a*5.);
      vec3 e=uSunC*li*ph*(.3+.7*pw)*.46+mix(uFogC*.1+uZen*.16,uZen*.62+uHor*.17,hh); e=haze(e,ro,rd,d); float k=1.-exp(-a*dt*.42); c+=tr*k*e; acc+=tr*k*d; w+=tr*k; tr*=1.-k; } d+=dt*(a<-.4?1.9:1.); }
  if(rd.y<0.&&tb<1399.){ vec3 e=haze(uFogC*.14+uZen*.3,ro,rd,tb); c+=tr*e; w+=tr; acc+=tr*tb; tr=0.; } if(w>.25) t=acc/w; return c+s*tr; }`,

espace: `
float clearance(){ return -1e4; }
float ground(vec2 p){ return -1e4; }
vec3 env(vec3 rd){ return vec3(.002); }
vec3 haze(vec3 c,vec3 ro,vec3 rd,float t){ return c; }
vec3 rot(vec3 p,float a){ float c=cos(a),s=sin(a); return vec3(c*p.x+s*p.z,p.y,-s*p.x+c*p.z); }
float f3(vec3 p,int n){ return fbm3(p+uSeed*3.3+7.,n); }
vec3 neb(vec3 rd){ vec3 q=rd*2.1+uSeed; float a=f3(q*2.+f3(q*3.,3)*1.7,5); float b=f3(q*1.5+4.,4); vec3 c=mix(vec3(.012,.03,.09),vec3(.24,.05,.09),smoothstep(.35,.7,b))*pow(smoothstep(.38,.82,a),1.6)*1.5; c+=vec3(.5,.27,.14)*pow(smoothstep(.52,.86,a),3.)*.7; return c*mix(uZen*2.+.35,vec3(1),.72); }
vec3 world(vec3 ro,vec3 rd,out float t){ t=1e5; vec3 L=normalize(uSun*vec3(1.,.55,1.)+vec3(.62,.06,-.32)); vec3 SC=mix(vec3(4.2,3.9,3.5),uSunC,.35); vec3 c=stars(rd,1.35)+neb(rd); float mu=max(dot(rd,L),0.); c+=SC*(smoothstep(.99965,.9999,mu)*7.+pow(mu,600.)*.8+pow(mu,30.)*.04);
  vec3 o=ro-uTgt; float R=1.; float b=dot(o,rd),q=b*b-dot(o,o)+R*R; vec3 air=mix(vec3(.2,.45,1.),vec3(1.,.5,.28),.12+.25*smoothstep(3.,4.4,uSunC.r));
  float tc=-b; vec3 pc=o+rd*tc; float rc=length(pc); if(tc>0.&&rc>R*.985){ float day=clamp(dot(normalize(pc),L)*1.4+.38,0.,1.); c+=air*exp(-(rc-R)*30.)*day*1.25*smoothstep(.985,1.004,rc); }
  if(q>0.){ float d=-b-sqrt(q); if(d>0.){ t=d; vec3 p=o+rd*d,n=normalize(p); vec3 g=rot(n,uT*.02+uSeed); float e=f3(g*3.2+f3(g*6.,3)*.6,6); float land=smoothstep(.485,.515,e); float ice=smoothstep(.72,.86,abs(g.y)+.16*(f3(g*9.,3)-.5)); vec3 a=mix(vec3(.008,.03,.075),mix(vec3(.05,.09,.035),vec3(.27,.19,.1),smoothstep(.5,.66,f3(g*5.+2.,4))),land); a=mix(a,vec3(.72,.77,.82),ice);
      float cl=smoothstep(.47,.72,f3(rot(g,uT*.012)*vec3(4.,7.,4.)+f3(g*8.,3)*1.1,6)); float bump=(f3((g+L*.012)*13.,4)-f3(g*13.,4))*1.1*land; float nl=dot(n,L)-bump; float dy=smoothstep(-.08,.22,nl); vec3 h=normalize(L-rd); vec3 lit=a*SC*max(nl,0.)*.75; lit+=SC*pow(max(dot(n,h),0.),160.)*(1.-land)*(1.-ice)*.5*dy; float cs=smoothstep(.47,.72,f3(rot(normalize(g+rot(L,uT*.02+uSeed)*.018),uT*.012)*vec3(4.,7.,4.)+f3(g*8.,3)*1.1,5)); lit*=1.-.55*cs; lit=mix(lit,vec3(.82)*SC*max(dot(n,L),0.)*.62+.004,cl*.92);
      float cit=pow(smoothstep(.55,.9,f3(g*22.,3)),2.)*step(.985-.35*smoothstep(.45,.7,f3(g*7.,3)),h21(floor(g.xy*260.)+floor(g.z*260.)))*land; lit+=vec3(1.,.62,.26)*cit*(1.-dy)*(1.-cl)*2.2; float rim=pow(1.-max(dot(n,-rd),0.),3.2); lit+=air*rim*dy*1.5+vec3(1.,.36,.12)*rim*smoothstep(.2,0.,abs(nl))*.55; c=lit; } }
  if(h11(uSeed+.5)>.28){ vec3 N=normalize(vec3(.32,1.,.24)); float tr=-dot(o,N)/dot(rd,N); if(tr>0.&&tr<t){ vec3 p=o+rd*tr; float r=length(p); if(r>1.42&&r<2.45){ float k=.25+.75*vnoise(vec2(r*42.+uSeed,1.)); k*=.35+.65*vnoise(vec2(r*11.,3.))*1.4; k*=smoothstep(1.42,1.5,r)*smoothstep(2.45,2.3,r)*(1.-.92*smoothstep(.035,.0,abs(r-2.02))); float s=dot(p,L); float sh=length(p-L*s); float shade=s<0.?smoothstep(.95,1.04,sh):1.; vec3 rcol=mix(vec3(.62,.5,.38),vec3(.8,.74,.66),vnoise(vec2(r*19.,7.)))*SC*.34*shade*(.6+.9*pow(max(dot(rd,L),0.),4.)); c=mix(c,rcol,clamp(k*.85,0.,.93)); } } }
  return c; }`,
};
