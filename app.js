'use strict';
const $=id=>document.getElementById(id), canvas=$('world'), map=$('minimap'), ctx=map.getContext('2d');
const BBOX=[34.8805,128.6735,34.9095,128.7105], LAT=34.895,LON=128.692, M=111195, MX=M*Math.cos(LAT*Math.PI/180);
const toXZ=p=>[(p[0]-LON)*MX,(LAT-p[1])*M];
const toLL=(x,z)=>[LON+x/MX,LAT-z/M];
const bounds={x0:toXZ([BBOX[1],BBOX[2]])[0],x1:toXZ([BBOX[3],BBOX[0]])[0],z0:toXZ([BBOX[1],BBOX[2]])[1],z1:toXZ([BBOX[3],BBOX[0]])[1]};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
let gl,prog,staticMesh,actorMesh,carMesh,signMesh=null,world=null,loaded=false,running=false,quality=1.5,sens=1,third=true,runMode=false,dem=null;
const player={x:0,z:0,y:0,heading:0,walk:0,moving:false,jumpHeight:0,jumpVelocity:0}, spawn={x:0,z:0};
let yaw=0.45,pitch=.38,joy=[0,0],keys=new Set(),last=0,miniTime=0;
const vehicle={active:false,speed:0,heading:0};
let terrainStatus='',noticeTimer=null;let showPlaces=true,poiTime=0;const placeNodes=[];
const WALK_SPEED=3.2,RUN_SPEED=6.5,CAR_MAX=100/3.6,CAR_REVERSE=5,JUMP_SPEED=5.6,GRAVITY=13.3;
let lastFrame=0,lastMini=0;
const VERT=`
attribute vec3 aP;attribute vec3 aC;attribute vec2 aUV;attribute float aM;
uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uOffset;uniform float uHeading;
varying vec3 vC;varying vec2 vUV;varying float vM;varying float vDist;varying vec3 vP;
void main(){float c=cos(uHeading),s=sin(uHeading);vec3 p=vec3(c*aP.x-s*aP.z,aP.y,s*aP.x+c*aP.z)+uOffset;gl_Position=uVP*vec4(p,1.);vC=aC;vUV=aUV;vM=aM;vP=p;vDist=length(p-uEye);}
`;
const FRAG=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vC;varying vec2 vUV;varying float vM;varying float vDist;varying vec3 vP;
uniform sampler2D uShadow;
uniform vec4 uMapBounds;
uniform float uShadowEnabled;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
vec3 c=vC;
float closeDetail=1.-smoothstep(35.,125.,vDist);
if((vM>.5&&vM<1.5)||(vM>3.5&&vM<6.5)){
 float apartment=step(3.5,vM)*(1.-step(4.5,vM)),retail=step(4.5,vM)*(1.-step(5.5,vM)),school=step(5.5,vM);
 float bay=mix(3.0,3.65,apartment),floorH=mix(3.1,3.25,school);
 vec2 f=fract(vUV/vec2(bay,floorH));
 float w=step(.16,f.x)*step(f.x,.84)*step(.26,f.y)*step(f.y,.78);
 vec3 glass=mix(vec3(.23,.34,.39),vec3(.45,.58,.61),step(.48,f.x));
 c=mix(c,glass,w*.91);
 c*=mix(1.,.85,apartment*step(.83,f.y));c=mix(c,c*.65,apartment*step(.45,f.x)*step(f.x,.52));
 float store=retail*(1.-step(3.5,vUV.y));c=mix(c,mix(vec3(.19,.29,.34),vec3(.67,.77,.78),.25+step(.07,f.x)*step(f.x,.93)*.34),store*step(.18,f.y));
 c=mix(c,vec3(.24,.43,.50),retail*step(3.15,vUV.y)*step(vUV.y,3.75));
 float grain=(hash(floor(vUV*20.))-.5)*.045*closeDetail;
 c*=.96+.04*step(.08,f.y);c+=grain;
 c=mix(c,c*vec3(.82,.91,.96)+vec3(.08,.11,.12)*f.y,w*.42);
}
if(vM>1.5&&vM<2.5){float b=step(.92,fract(vUV.x*.41))*step(.92,fract(vUV.y*.43));c-=b*.023;}
if(vM>2.5&&vM<3.5){c+=.027*sin(vUV.x*.085+sin(vUV.y*.115));c+=.011*sin(vUV.y*.25);}
if(vM>6.5&&vM<8.5){
  vec2 sz=vM<7.5?vec2(.22,.075):vec2(.31,.24);
  vec2 q=vUV/sz; if(vM<7.5)q.x+=.5*mod(floor(q.y),2.);
  vec2 f=fract(q);float mortar=max(1.-step(.075,f.x),1.-step(.085,f.y));
  float variation=(hash(floor(q))-.5)*.12;
  c=c*(1.+variation*closeDetail);c=mix(c,c*.70,mortar*.55*closeDetail);
}
if(vM>8.5&&vM<9.5){
  float sheen=.5+.5*sin(vUV.x*.37+vUV.y*.18);
  float bands=fract(vUV.y*.31);
  vec3 sky=vec3(.40,.69,.81),street=vec3(.17,.25,.29);
  vec3 refl=mix(street,sky,smoothstep(.02,.9,bands));
  c=mix(c,refl,.48+sheen*.12);
  float stripes=pow(.5+.5*sin(vUV.x*2.3+vUV.y*1.28),14.);
  c+=vec3(.16,.19,.20)*stripes*.22;
}
if(vM>9.5&&vM<10.5){
  float small=hash(floor(vUV*45.)),large=hash(floor(vUV*1.8));
  c*=.94+.10*large+(small-.5)*.10*closeDetail;
  float crack=step(.985,fract(sin(vUV.x*.28)*7.1+vUV.y*.10));
  c-=crack*.015*closeDetail;
}
if(vM>10.5&&vM<11.5){
  vec2 p=vUV/vec2(.34,.19);p.x+=.5*mod(floor(p.y),2.);
  vec2 f=fract(p);float gr=1.-step(.055,min(f.x,f.y));
  c*=.93+.13*hash(floor(p));c=mix(c,c*.72,gr*closeDetail);
}
if(vM>11.5&&vM<12.5)c*=.96+.08*hash(floor(vUV*13.))*closeDetail;
if(vM>12.5&&vM<13.5)c*=.94+.07*step(.10,fract(vUV.y*7.))*closeDetail;
if(vM>14.5&&vM<15.5){
  vec2 f=fract(vUV/vec2(3.45,3.05));float w=step(.11,f.x)*step(f.x,.86)*step(.18,f.y)*step(f.y,.87);
  vec3 win=mix(vec3(.27,.40,.47),vec3(.57,.68,.70),smoothstep(.23,.84,f.y));
  c=mix(c,win,w*.91);c=mix(c,c*.65,w*step(.44,f.x)*step(f.x,.46));c*=1.-.08*step(.91,f.y);
}
if(uShadowEnabled>.5&&((vM>1.5&&vM<2.5)||(vM>9.5&&vM<11.5)||(vM>13.5&&vM<14.5))){
 vec2 uv=(vP.xz-uMapBounds.xy)/uMapBounds.zw;
 float sh=texture2D(uShadow,clamp(uv,0.,1.)).r;
 c=mix(c*vec3(.57,.65,.76),c,sh);
}
float luminance=dot(c,vec3(.299,.587,.114));
c=mix(vec3(luminance),c,.86);
c=(c-.42)*1.055+.42+mix(vec3(.015,.022,.032),vec3(.045,.021,-.013),luminance);
float fog=smoothstep(95.,1450.,vDist);c=mix(c,vec3(.69,.80,.87),fog);
gl_FragColor=vec4(clamp(c,0.,1.),1.);
}
`;
function shader(type,s){let a=gl.createShader(type);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(a));return a}
function initGL(){gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,preserveDrawingBuffer:false});if(!gl)throw new Error('이 기기에서 WebGL을 시작할 수 없습니다.');prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);prog.a=['aP','aC','aUV','aM'].map(n=>gl.getAttribLocation(prog,n));prog.u={vp:gl.getUniformLocation(prog,'uVP'),eye:gl.getUniformLocation(prog,'uEye'),off:gl.getUniformLocation(prog,'uOffset'),heading:gl.getUniformLocation(prog,'uHeading')};gl.enable(gl.DEPTH_TEST);gl.clearColor(.43,.68,.89,0);prog.u.shadow=gl.getUniformLocation(prog,'uShadow');prog.u.shadowEnabled=gl.getUniformLocation(prog,'uShadowEnabled');prog.u.mapBounds=gl.getUniformLocation(prog,'uMapBounds');resize()}
function resize(){if(!gl)return;const p=Math.min(quality,window.devicePixelRatio||1);canvas.width=Math.max(1,Math.floor(innerWidth*p));canvas.height=Math.max(1,Math.floor(innerHeight*p));gl.viewport(0,0,canvas.width,canvas.height)}
addEventListener('resize',resize);
function perspective(fov,aspect,near,far){const f=1/Math.tan(fov/2),r=1/(near-far);return [f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*r,-1, 0,0,2*far*near*r,0]}
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>a.map(v=>v/(Math.hypot(...a)||1));
function lookAt(e,t){let z=norm(sub(e,t)),x=norm(cross([0,1,0],z)),y=cross(z,x);return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,e),-dot(y,e),-dot(z,e),1]}
function mul(a,b){let r=new Float32Array(16);for(let c=0;c<4;c++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)r[c*4+i]+=a[k*4+i]*b[c*4+k];return r}
class Mesh{
 constructor(){this.data=[];this.buf=null;this.count=0}
 v(p,c,uv=[0,0],m=0){this.data.push(...p,...c,...uv,m)}
 tri(a,b,c,col,mat=0,uv){this.v(a,col,uv?uv[0]:[a[0],a[2]],mat);this.v(b,col,uv?uv[1]:[b[0],b[2]],mat);this.v(c,col,uv?uv[2]:[c[0],c[2]],mat)}
 quad(a,b,c,d,col,mat=0,uv){this.tri(a,b,c,col,mat,uv&&[uv[0],uv[1],uv[2]]);this.tri(a,c,d,col,mat,uv&&[uv[0],uv[2],uv[3]])}
 upload(){if(!this.buf)this.buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(this.data),gl.STATIC_DRAW);this.count=this.data.length/9;this.data=[];return this}
 draw(off=[0,0,0],heading=0){gl.bindBuffer(gl.ARRAY_BUFFER,this.buf);let sizes=[3,3,2,1],offset=0;for(let i=0;i<4;i++){gl.enableVertexAttribArray(prog.a[i]);gl.vertexAttribPointer(prog.a[i],sizes[i],gl.FLOAT,false,36,offset);offset+=sizes[i]*4}gl.uniform3fv(prog.u.off,off);gl.uniform1f(prog.u.heading,heading);gl.drawArrays(gl.TRIANGLES,0,this.count)}
}
// Chunk the static world so nearby detailed geometry does not force the
// iPad to draw the opposite half of the town every frame.
class WorldMesh extends Mesh{
 constructor(){super();this.chunks=new Map();this.step=220}
 tri(a,b,c,color,mat=0,uv){
  const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3,ix=Math.floor(x/this.step),iz=Math.floor(z/this.step),key=ix+','+iz;
  let chunk=this.chunks.get(key);if(!chunk){chunk={x:(ix+.5)*this.step,z:(iz+.5)*this.step,mesh:new Mesh()};this.chunks.set(key,chunk)}
  chunk.mesh.tri(a,b,c,color,mat,uv)
 }
 upload(){for(const c of this.chunks.values()){c.mesh.upload();this.count+=c.mesh.count}return this}
 draw(eye,forward){let n=0;for(const c of this.chunks.values()){
  const dx=c.x-eye[0],dz=c.z-eye[2],dist=Math.hypot(dx,dz);if(dist>2500)continue;
  if(dist>300&&(dx*forward[0]+dz*forward[1])<dist*.24-165)continue;
  c.mesh.draw();n+=c.mesh.count
 }this.visibleCount=n}
}
const rgb=(r,g,b)=>[r/255,g/255,b/255];
function box(mesh,x,y,z,w,h,d,col){
 const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2],up=p=>[p[0],p[1]+h,p[2]];
 for(const [p,q,f] of [[a,b,.86],[b,c,.74],[c,e,.93],[e,a,.82]])mesh.quad(p,q,up(q),up(p),col.map(v=>v*f));mesh.quad(up(a),up(b),up(c),up(e),col)
}
async function loadTerrain(){
 try{const r=await fetch('data/terrain.json');if(!r.ok)return false;let t=await r.json();if(t.values.length!==t.width*t.height)return false;dem=t;gradeUboraParcel();$('demCredit').innerHTML='<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain: Mapzen / AWS</a>';return true}catch(e){return false}
}
function height(x,z){
 if(!dem)return 0;let fx=clamp((x-bounds.x0)/(bounds.x1-bounds.x0)*(dem.width-1),0,dem.width-1),fy=clamp((z-bounds.z0)/(bounds.z1-bounds.z0)*(dem.height-1),0,dem.height-1);
 let ix=Math.min(dem.width-2,Math.floor(fx)),iy=Math.min(dem.height-2,Math.floor(fy)),u=fx-ix,v=fy-iy,w=dem.width,i=iy*w+ix,a=dem.values[i],b=dem.values[i+1],c=dem.values[i+w+1],d=dem.values[i+w];
 return u>=v?a+u*(b-a)+v*(c-b):a+v*(d-a)+u*(c-d);
}
function segClosest(x,z,a,b){let dx=b[0]-a[0],dz=b[1]-a[1],t=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1),px=a[0]+t*dx,pz=a[1]+t*dz;return [px,pz,(x-px)**2+(z-pz)**2,dx*(z-pz)-dz*(x-px)]}
function inside(x,z,p){let c=false;for(let i=0,j=p.length-1;i<p.length;j=i++){if((p[i][1]>z)!=(p[j][1]>z)&&x<(p[j][0]-p[i][0])*(z-p[i][1])/(p[j][1]-p[i][1])+p[i][0])c=!c}return c}
function sea(x,z){if(!world.coast.length)return false;if(dem&&height(x,z)>=4)return false;let best=Infinity,sign=-1;for(const p of world.coast)for(let i=1;i<p.length;i++){const d=segClosest(x,z,p[i-1],p[i]);if(d[2]<best){best=d[2];sign=d[3]}}return sign>0}
function clean(p){const a=p.map(toXZ),r=[];for(const v of a)if(!r.length||Math.hypot(v[0]-r.at(-1)[0],v[1]-r.at(-1)[1])>.08)r.push(v);if(r.length>2&&Math.hypot(r[0][0]-r.at(-1)[0],r[0][1]-r.at(-1)[1])<.08)r.pop();return r}
function triangles(p){let result=[],idx=p.map((_,i)=>i),sum=0;for(let i=0;i<p.length;i++){let a=p[i],b=p[(i+1)%p.length];sum+=a[0]*b[1]-b[0]*a[1]}if(sum<0)idx.reverse();let area=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let limit=p.length*p.length;
 while(idx.length>2&&limit--){let found=false;for(let k=0;k<idx.length;k++){let ia=idx[(k+idx.length-1)%idx.length],ib=idx[k],ic=idx[(k+1)%idx.length],a=p[ia],b=p[ib],c=p[ic];if(area(a,b,c)<=.00001)continue;let obstruct=idx.some(j=>j!==ia&&j!==ib&&j!==ic&&area(a,b,p[j])>=-1e-7&&area(b,c,p[j])>=-1e-7&&area(c,a,p[j])>=-1e-7);if(obstruct)continue;result.push([a,b,c]);idx.splice(k,1);found=true;break}if(!found)break}
 return result;
}
const roadWidths={motorway:16,trunk:14,primary:12,secondary:10,tertiary:8,residential:6,unclassified:6,service:3.4,living_street:4.8,pedestrian:4,footway:1.8,path:1.4,cycleway:2,steps:1.7,track:3};
const palette=[rgb(199,194,178),rgb(176,190,186),rgb(202,200,191),rgb(181,176,166),rgb(166,177,186),rgb(215,208,197),rgb(179,168,156)];
function addRoad(m,r){
 const p=r.p,w=r.w,small=w<3.3,col=small?rgb(151,148,137):rgb(77,79,80),border=small?0:.85;
 for(let i=1;i<p.length;i++){
 const a=p[i-1],b=p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.1)continue;let nx=-(b[1]-a[1])/len,nz=(b[0]-a[0])/len,n=Math.ceil(len/(surveyZoneAt((a[0]+b[0])/2,(a[1]+b[1])/2,135)?5:14));
 for(let k=0;k<n;k++){const A=[mix(a[0],b[0],k/n),mix(a[1],b[1],k/n)],B=[mix(a[0],b[0],(k+1)/n),mix(a[1],b[1],(k+1)/n)];
  const q=(v,l,dy)=>[v[0]+nx*l,height(v[0]+nx*l,v[1]+nz*l)+dy,v[1]+nz*l];
  const zone=surveyZoneAt((A[0]+B[0])/2,(A[1]+B[1])/2),street=zone&&w>=4&&r.name;
  const sidewalk=street?(zone.yellow?rgb(174,143,123):rgb(152,163,153)):rgb(151,154,148);
  const surface=street&&zone.yellow&&w<10?rgb(112,98,82):col;
  const curb=street?1.2:border;
  const nearJunction=street&&Math.hypot((A[0]+B[0])/2-zone.p[0],(A[1]+B[1])/2-zone.p[1])<8;
  if(curb&&!nearJunction){for(let sg of [-1,1]){
   const l=w/2*sg,r=(w/2+curb)*sg;
   m.quad(q(A,l,.26),q(B,l,.26),q(B,r,.26),q(A,r,.26),sidewalk,MAT.pavers);
   m.quad(q(A,l,.16),q(B,l,.16),q(B,l,.26),q(A,l,.26),rgb(130,131,127));
  }}
  m.quad(q(A,w/2,.16),q(B,w/2,.16),q(B,-w/2,.16),q(A,-w/2,.16),surface,MAT.asphalt);
  if(street&&!nearJunction){
   const line=rgb(219,178,51);
   for(const j of [-1,1])m.quad(q(A,j*(w/2-.18),.192),q(B,j*(w/2-.18),.192),q(B,j*(w/2-.25),.192),q(A,j*(w/2-.25),.192),line,MAT.mark);
   if(w>=5.8){m.quad(q(A,.065,.193),q(B,.065,.193),q(B,-.065,.193),q(A,-.065,.193),line,MAT.mark)}
  }
  if(w>=9&&!street){const d=Math.hypot(B[0]-A[0],B[1]-A[1]);if(d>2){let C=[mix(A[0],B[0],.35),mix(A[1],B[1],.35)],D=[mix(A[0],B[0],.65),mix(A[1],B[1],.65)];m.quad(q(C,.12,.19),q(D,.12,.19),q(D,-.12,.19),q(C,-.12,.19),rgb(221,180,65))}}
 }
 if(i<p.length-1&&w>=3.4){const x=b[0],z=b[1],center=[x,height(x,z)+.158,z];for(let j=0;j<16;j++){const p0=(k)=>{const t=k*Math.PI/8,X=x+w*.495*Math.cos(t),Z=z+w*.495*Math.sin(t);return [X,height(X,Z)+.157,Z]};m.tri(center,p0(j),p0(j+1),col,MAT.asphalt)}}
 }
}
const CELL=40;
function cell(x,z){return Math.floor(x/CELL)+','+Math.floor(z/CELL)}
function addBuilding(m,b,i){
 if(b.p.length<3||b.p.length>400)return;let p=b.p,y=Math.max(...p.map(v=>height(...v))),h=b.h,col=palette[i%palette.length],material=1;
 if(b.type==='apartments'){material=4;col=[rgb(216,215,204),rgb(190,201,196),rgb(228,220,204),rgb(177,191,201)][i%4]}
 if(['retail','commercial','hotel'].includes(b.type)){material=5;col=[rgb(184,192,188),rgb(207,197,174),rgb(179,187,198)][i%3]}
 if(['school','public','hospital','kindergarten'].includes(b.type)){material=6;col=[rgb(218,207,180),rgb(211,221,218),rgb(179,127,109)][i%3]}
 if(b.type==='house')col=[rgb(206,186,164),rgb(226,216,199),rgb(185,190,184)][i%3];
 if(b.detail){col=b.detail.wall;material=SPECIAL.has(b.sourceId)?0:b.detail.style==='brick'||b.detail.style==='church'?MAT.brick:b.detail.style==='glass'?MAT.tile:MAT.stone}
 let area=p.reduce((sum,a,j)=>{const c=p[(j+1)%p.length];return sum+a[0]*c[1]-c[0]*a[1]},0);
 let roof=col.map(v=>v*.76);if(b.type==='house')roof=[rgb(111,119,119),rgb(113,88,68),rgb(91,124,128)][i%3];
 for(let j=0;j<p.length;j++){let a=p[j],c=p[(j+1)%p.length],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);if(len<.1)continue;let sg=area>0?1:-1,nx=dz/len*sg,nz=-dx/len*sg;let side=.70+.30*Math.max(0,(nx*.52+nz*.85));let ca=col.map(v=>v*side);m.quad([a[0],height(...a)-.1,a[1]],[c[0],height(...c)-.1,c[1]],[c[0],y+h,c[1]],[a[0],y+h,a[1]],ca,material,[[0,0],[len,0],[len,h],[0,h]]);if(b.detail){if(SPECIAL.has(b.sourceId))addSpecialFacade(m,b,a,c,y,side,area);else surveyFacade(m,b,a,c,y,side,area)}}
 for(const t of triangles(p))m.tri(...t.map(v=>[v[0],y+h,v[1]]),roof);
 if(b.detail){surveyRoof(m,b,y);detailsRoof(m,b,y)}
 const x0=Math.min(...p.map(v=>v[0])),x1=Math.max(...p.map(v=>v[0])),z0=Math.min(...p.map(v=>v[1])),z1=Math.max(...p.map(v=>v[1]));
 for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)for(let z=Math.floor(z0/CELL);z<=Math.floor(z1/CELL);z++){let k=x+','+z;if(!world.grid.has(k))world.grid.set(k,[]);world.grid.get(k).push(b)}
}
function blocked(x,z){
 if(uboraObstacle(x,z))return true;
 if(x<bounds.x0+3||x>bounds.x1-3||z<bounds.z0+3||z>bounds.z1-3||sea(x,z))return true;
 const check=new Set();for(let dx of [-.4,.4])for(let dz of [-.4,.4])for(const b of world.grid.get(cell(x+dx,z+dz))||[])check.add(b);
 for(const b of check){if(inside(x,z,b.p))return true;for(let i=0;i<b.p.length;i++)if(segClosest(x,z,b.p[i],b.p[(i+1)%b.p.length])[2]<.2)return true}return false
}
function addMarketCanopy(m){
 const roads=world.roads.filter(r=>r.name==='옥포로19길'&&r.type==='footway');
 for(const r of roads)for(let i=1;i<r.p.length;i++){
  const a=r.p[i-1],b=r.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1)continue;
  const ux=dx/len,uz=dz/len,nx=-uz,nz=ux,sections=Math.ceil(len/4),half=2.45;
  const arch=(d,k)=>{const t=Math.PI*k/8,off=half*Math.cos(t),x=a[0]+ux*d+nx*off,z=a[1]+uz*d+nz*off;return [x,height(x,z)+3.4+1.65*Math.sin(t),z]};
  for(let j=0;j<sections;j++){
   const d0=j*len/sections,d1=(j+1)*len/sections;
   for(let k=0;k<8;k++)m.quad(arch(d0,k),arch(d1,k),arch(d1,k+1),arch(d0,k+1),k%2===0?rgb(125,174,184):rgb(148,190,194));
   for(const side of [-1,1]){const x=a[0]+ux*d0+nx*half*side,z=a[1]+uz*d0+nz*half*side;box(m,x,height(x,z),z,.09,3.4,.09,rgb(117,134,138))}
  }
 }
}
function roadIndex(){
 world.roadGrid=new Map();
 for(const r of world.roads)for(let i=1;i<r.p.length;i++){
  const a=r.p[i-1],b=r.p[i],w=r.w/2+2;
  for(let ix=Math.floor((Math.min(a[0],b[0])-w)/CELL);ix<=Math.floor((Math.max(a[0],b[0])+w)/CELL);ix++)
   for(let iz=Math.floor((Math.min(a[1],b[1])-w)/CELL);iz<=Math.floor((Math.max(a[1],b[1])+w)/CELL);iz++){
    const key=ix+','+iz;if(!world.roadGrid.has(key))world.roadGrid.set(key,[]);world.roadGrid.get(key).push([a,b,w])
   }
 }
}
function nearRoad(x,z,pad=0){for(const [a,b,w] of world.roadGrid.get(cell(x,z))||[])if(segClosest(x,z,a,b)[2]<(w+pad)**2)return true;return false}
function seed(i,j){const x=Math.sin(i*127.1+j*311.7)*43758.5453;return x-Math.floor(x)}
function addTree(m,x,z,t){
 if(surveyZoneAt(x,z,115))return realisticTree(m,x,z,t);
 const y=height(x,z),h=3.6+t*2.8,r=1.1+t*.7;box(m,x,y,z,.19,h*.52,.19,rgb(99,88,66));
 const col=t>.5?rgb(65,116,77):rgb(81,128,82),levels=[[-.45,0],[0,.88],[.65,.64],[1.25,0]];
 const p=(k,j)=>{let a=j*Math.PI/3,[dy,rad]=levels[k];return [x+Math.cos(a)*r*rad,y+h*.58+dy*h*.42,z+Math.sin(a)*r*rad]};
 for(let k=0;k<levels.length-1;k++)for(let j=0;j<6;j++)m.quad(p(k,j),p(k,(j+1)%6),p(k+1,(j+1)%6),p(k+1,j),col.map(v=>v*(.84+.16*Math.cos(j*Math.PI/3))))
}
function addScenery(m){
 roadIndex();let trees=0,lamps=0;
 // Original decorative vegetation, not measured tree positions.
 for(let ix=0;ix<85&&trees<500;ix++)for(let iz=0;iz<85&&trees<500;iz++){
  const x=mix(bounds.x0+10,bounds.x1-10,(ix+seed(ix,iz))/85),z=mix(bounds.z0+10,bounds.z1-10,(iz+seed(iz,ix+13))/85),h=height(x,z),r=seed(ix+9,iz+27);
  if(h<48&&!(h>3&&r>.74&&world.parks.some(p=>inside(x,z,p))))continue;
  if(h>=48&&r>.13)continue;
  if(blocked(x,z)||nearRoad(x,z,3))continue;addTree(m,x,z,r);trees++;
 }
 for(const r of world.roads){
  if(r.w<7||!r.name||lamps>=155)continue;
  let dNext=24;
  for(let i=1;i<r.p.length&&lamps<155;i++){
   const a=r.p[i-1],b=r.p[i],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<.1)continue;
   while(dNext<=len&&lamps<155){
    const side=lamps%2?1:-1,nx=-dz/len*side,nz=dx/len*side,x=a[0]+dx*dNext/len+nx*(r.w/2+1.05),z=a[1]+dz*dNext/len+nz*(r.w/2+1.05),y=height(x,z);
    if(!blocked(x,z)){box(m,x,y,z,.12,5.2,.12,rgb(111,125,127));box(m,x-nx*.27,y+5.14,z-nz*.27,.48,.10,.48,rgb(128,144,145));lamps++}dNext+=42
   }
   dNext-=len;
  }
 }
}
function defaultBuildingHeight(r,p){
 const known=parseFloat(r[2])||parseFloat(r[3])*3.1;if(known&&Number.isFinite(known))return known;
 if(r[1]==='apartments')return 14;if(r[1]==='house')return 6.5;
 let area=0;for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length];area+=a[0]*b[1]-b[0]*a[1]}area=Math.abs(area)/2;
 return area<35?3.3:area<100?6.2:area<320?9:12
}
function makeWorld(data){
 world={roads:data.roads.map(r=>({p:r[0].map(toXZ),type:r[1],name:r[2],w:clamp(parseFloat(r[3])||parseFloat(r[4])*3||roadWidths[r[1]]||4,1,24)})),buildings:data.buildings.map((r,sourceId)=>{const p=clean(r[0]);return {p,sourceId,type:r[1],name:r[4],h:clamp(defaultBuildingHeight(r,p),2.7,120)}}).filter(b=>b.p.length>=3),coast:data.coast.map(p=>p.map(toXZ)),parks:data.parks.map(clean),grid:new Map()};
 configureSurvey();
 let mesh=new WorldMesh(),nx=dem?dem.width-1:110,nz=dem?dem.height-1:110,sx=(bounds.x1-bounds.x0)/nx,sz=(bounds.z1-bounds.z0)/nz;const pt=(x,z)=>[x,height(x,z)-.12,z];for(let ix=0;ix<nx;ix++)for(let iz=0;iz<nz;iz++){let a=bounds.x0+ix*sx,b=bounds.z0+iz*sz,c=a+sx,d=b+sz,isSea=sea((a+c)/2,(b+d)/2);let h=height((a+c)/2,(b+d)/2),base=isSea?rgb(61,133,160):Math.abs(a-uboraCenter[0])<95&&Math.abs(c-uboraCenter[1])<60?rgb(125,145,94):h>100?rgb(66,107,76):h>40?rgb(104,141,95):rgb(166,173,143);
 const dx=(height(c,b)-height(a,b))/sx,dz=(height(a,d)-height(a,b))/sz,shade=isSea?1:clamp(1.04+(dx*.35-dz*.24),.68,1.2),col=base.map(v=>clamp(v*shade,0,1));
 if(isSea)mesh.quad([a,.04,b],[c,.04,b],[c,.04,d],[a,.04,d],col,3);else mesh.quad(pt(a,b),pt(c,b),pt(c,d),pt(a,d),col,2)}
 for(const p of world.parks)if(p.length>2&&p.length<220)for(const t of triangles(p))mesh.tri(...t.map(v=>[v[0],height(...v)+.02,v[1]]),rgb(111,151,100),2);
 for(const r of world.roads)addRoad(mesh,r);
 world.buildings.forEach((b,i)=>addBuilding(mesh,b,i));addMarketCanopy(mesh);addScenery(mesh);surveyCrossings(mesh);addStreetDetails(mesh);addUboraEntrance(mesh);staticMesh=mesh.upload();makePlaces(data.landmarks||[]);makeGroundShadow();
 let best=Infinity;for(const r of world.roads){if(r.w<3.5||['service','track'].includes(r.type))continue;for(let i=1;i<r.p.length;i++){let q=segClosest(0,0,r.p[i-1],r.p[i]);if(q[2]<best&&!blocked(q[0],q[1])){best=q[2];spawn.x=q[0];spawn.z=q[1]}}}resetPlayer();
}
function resetPlayer(){player.x=spawn.x;player.z=spawn.z;player.y=height(player.x,player.z);player.walk=0;player.jumpHeight=0;player.jumpVelocity=0;vehicle.active=false;vehicle.speed=0;syncModeHUD()}
function syncModeHUD(){
 const v=vehicle.active;
 $('vehicle').textContent=v?'하차 E':'자동차 E';
 $('vehicle').setAttribute('aria-pressed',String(v));$('vehicle').classList.toggle('active',v);
 $('mode').textContent=v?'자동차':'보행';
 $('speed').textContent=v?Math.round(Math.abs(vehicle.speed)*3.6)+' km/h':'';
 $('jump').hidden=v;$('run').textContent=v?'정지':'달리기';$('run').classList.toggle('active',!v&&runMode);
 $('walkPad').setAttribute('aria-label',v?'자동차 조향 및 가속 조이스틱':'이동 조이스틱');
 $('hint').innerHTML=v?'<span>W/S</span> 가속·후진 · <span>A/D</span> 조향 · <span>방향키</span> 시점':'<span>WASD</span> 이동 · <span>방향키</span> 시점 · <span>Space</span> 점프 · <span>E</span> 자동차';
}
function notice(message){clearTimeout(noticeTimer);$('status').textContent=message||terrainStatus;noticeTimer=setTimeout(()=>$('status').textContent=terrainStatus,3200)}
function rotateLocal(x,z,heading){const c=Math.cos(heading),s=Math.sin(heading);return [c*x-s*z,s*x+c*z]}
function carBlocked(x,z,heading){
 for(const [lx,lz] of [[0,0],[-.73,-1.78],[.73,-1.78],[-.73,1.78],[.73,1.78],[-.73,0],[.73,0],[0,-1.78],[0,1.78]]){const p=rotateLocal(lx,lz,heading);if(blocked(x+p[0],z+p[1]))return true}return false
}
function toggleVehicle(){
 if(!running||!loaded||player.jumpHeight>0||player.jumpVelocity>0)return;
 if(vehicle.active){
  vehicle.active=false;vehicle.speed=0;
  for(const side of [-1,1]){const p=rotateLocal(1.55*side,0,vehicle.heading),x=player.x+p[0],z=player.z+p[1];if(!blocked(x,z)){player.x=x;player.z=z;break}}
  player.y=height(player.x,player.z);player.walk=0;syncModeHUD();return;
 }
 let candidate=null,best=Infinity;
 // Prefer a nearby road aligned with the camera; do not jump across the map.
 for(const r of world.roads){if(r.w<3.3||['footway','path','steps','cycleway','track','pedestrian'].includes(r.type))continue;for(let i=1;i<r.p.length;i++){
  const a=r.p[i-1],b=r.p[i],q=segClosest(player.x,player.z,a,b);if(q[2]>625||q[2]>=best)continue;
  let h=Math.atan2(b[0]-a[0],-(b[1]-a[1]));if(Math.cos(h-yaw)<0)h+=Math.PI;
  if(!carBlocked(q[0],q[1],h)){best=q[2];candidate=[q[0],q[1],h]}
 }}
 if(!candidate&&!carBlocked(player.x,player.z,yaw))candidate=[player.x,player.z,yaw];
 if(!candidate){notice('차량을 놓을 공간이 없어요. 가까운 도로로 이동하세요.');return}
 player.x=candidate[0];player.z=candidate[1];vehicle.heading=candidate[2];vehicle.speed=0;vehicle.active=true;player.heading=vehicle.heading;player.y=height(player.x,player.z);yaw=vehicle.heading;pitch=.42;syncModeHUD()
}
function approach(v,target,amount){return v<target?Math.min(v+amount,target):Math.max(v-amount,target)}
function movementInput(){
 return [clamp(joy[0]+(keys.has('d')?1:0)-(keys.has('a')?1:0),-1,1),clamp(joy[1]+(keys.has('s')?1:0)-(keys.has('w')?1:0),-1,1)]
}
function updateCameraKeys(dt){
 yaw+=((keys.has('arrowright')?1:0)-(keys.has('arrowleft')?1:0))*1.8*dt*sens;
 pitch=clamp(pitch+((keys.has('arrowdown')?1:0)-(keys.has('arrowup')?1:0))*1.05*dt*sens,.045,1.08)
}
function jump(){
 if(!running||!loaded||vehicle.active||player.jumpHeight>0||player.jumpVelocity>0)return false;
 player.jumpVelocity=JUMP_SPEED;return true
}
function stepJump(dt){
 if(vehicle.active){player.jumpHeight=0;player.jumpVelocity=0;return}
 if(player.jumpHeight===0&&player.jumpVelocity===0)return;
 player.jumpHeight+=player.jumpVelocity*dt-.5*GRAVITY*dt*dt;player.jumpVelocity-=GRAVITY*dt;
 if(player.jumpHeight<=0&&player.jumpVelocity<0){player.jumpHeight=0;player.jumpVelocity=0}
}
function stepMovement(dt){
 const [jx,jy]=movementInput();
 if(vehicle.active){
  const target=-jy*(jy>0?CAR_REVERSE:CAR_MAX),accelerating=Math.abs(target)>Math.abs(vehicle.speed)&&target*vehicle.speed>=0;
  vehicle.speed=approach(vehicle.speed,target,(accelerating?7.5:target===0?9:15)*dt);
  if(Math.abs(vehicle.speed)<.01)vehicle.speed=0;
  const turn=jx*clamp(Math.abs(vehicle.speed)/3,0,1)*1.45*dt*Math.sign(vehicle.speed);
  let h=vehicle.heading+turn;if(!carBlocked(player.x,player.z,h)){vehicle.heading=h;yaw+=turn}
  player.heading=vehicle.heading;
  const x=player.x+Math.sin(vehicle.heading)*vehicle.speed*dt,z=player.z-Math.cos(vehicle.heading)*vehicle.speed*dt;
  if(!carBlocked(x,z,vehicle.heading)){player.x=x;player.z=z}else vehicle.speed=0;
  player.walk=0;player.moving=Math.abs(vehicle.speed)>.05;
 }else{
  const len=Math.hypot(jx,jy);player.moving=len>.08;
  if(player.moving){const scale=Math.max(1,len),dx=(Math.cos(yaw)*jx-Math.sin(yaw)*jy)/scale,dz=(Math.sin(yaw)*jx+Math.cos(yaw)*jy)/scale;
   const speed=runMode||keys.has('shift')?RUN_SPEED:WALK_SPEED;
   player.heading=Math.atan2(dx,-dz);let x=player.x+dx*speed*dt,z=player.z+dz*speed*dt;
   if(!blocked(x,z)){player.x=x;player.z=z}else{if(!blocked(x,player.z))player.x=x;if(!blocked(player.x,z))player.z=z}
   player.walk+=dt*speed*3.8;
  }else player.walk=0;
 }
 player.y=mix(player.y,height(player.x,player.z),Math.min(1,dt*(vehicle.active?20:12)));stepJump(dt);
}
function makeActor(){
 let mesh=new Mesh();box(mesh,0,.83,0,.45,.58,.3,rgb(80,110,112));box(mesh,0,1.40,0,.28,.28,.28,rgb(214,177,145));box(mesh,0,1.65,0,.30,.09,.30,rgb(57,56,51));box(mesh,0,.74,0,.46,.13,.30,rgb(49,59,63));actorMesh=mesh.upload()
}
function makeCar(){
 const m=new Mesh(),paint=rgb(42,105,128),trim=rgb(35,43,46),glass=rgb(59,93,108);
 box(m,0,.32,0,1.75,.48,4.05,paint);box(m,0,.8,-1.3,1.66,.19,1.28,paint);
 box(m,0,.8,1.32,1.68,.18,1.24,paint);
 // Tapered cabin with separate shaded side windows and roof.
 const a=[-.76,.82,-.92],b=[.76,.82,-.92],c=[.76,.82,1.05],d=[-.76,.82,1.05];
 const A=[-.64,1.34,-.50],B=[.64,1.34,-.50],C=[.64,1.34,.67],D=[-.64,1.34,.67];
 m.quad(a,b,B,A,glass);m.quad(b,c,C,B,glass.map(v=>v*.81));m.quad(c,d,D,C,glass.map(v=>v*.9));m.quad(d,a,A,D,glass.map(v=>v*.88));m.quad(A,B,C,D,paint);
 box(m,0,.3,-2.02,1.68,.16,.12,trim);box(m,0,.3,2.02,1.68,.16,.12,trim);
 for(const side of [-1,1]){
  box(m,side*.57,.60,-2.035,.38,.15,.055,rgb(245,241,190));box(m,side*.57,.60,2.035,.37,.15,.055,rgb(192,58,52));
  for(const z of [-1.27,1.27]){const x=side*.82,r=.34,axis=.13,n=12;
   for(let i=0;i<n;i++){const t=i*2*Math.PI/n,u=(i+1)*2*Math.PI/n;const p=[x-axis,.34+r*Math.sin(t),z+r*Math.cos(t)],q=[x-axis,.34+r*Math.sin(u),z+r*Math.cos(u)],P=[x+axis,p[1],p[2]],Q=[x+axis,q[1],q[2]];
    m.quad(p,q,Q,P,trim);m.tri([x-axis,.34,z],p,q,rgb(68,74,77));m.tri([x+axis,.34,z],Q,P,rgb(68,74,77));
   }
  }
 }
 carMesh=m.upload()
}
function drawActor(){
 if(!third)return;
 const feetY=player.y+player.jumpHeight;
 if(vehicle.active){carMesh.draw([player.x,feetY+.12,player.z],vehicle.heading);return}
 actorMesh.draw([player.x,feetY,player.z],player.heading);
 // Limbs are short low-poly forms, with a stride driven by actual movement.
 let m=new Mesh(),s=player.jumpHeight>.05?.10:Math.sin(player.walk)*.16;
 for(const side of [-1,1]){let dx=Math.cos(player.heading)*.115*side,dz=Math.sin(player.heading)*.115*side,front=[Math.sin(player.heading)*s*side,-Math.cos(player.heading)*s*side];box(m,player.x+dx+front[0],feetY+.13,player.z+dz+front[1],.15,.66,.17,rgb(55,66,71));box(m,player.x+dx+front[0],feetY+.01,player.z+dz+front[1],.18,.13,.27,rgb(45,50,50));dx=Math.cos(player.heading)*.31*side;dz=Math.sin(player.heading)*.31*side;box(m,player.x+dx-front[0],feetY+.79,player.z+dz-front[1],.135,.52,.15,rgb(80,110,112))}
 if(!drawActor.limbs)drawActor.limbs=new Mesh();let l=drawActor.limbs;l.data=m.data;l.upload();l.draw()
}
const normalizeName=n=>n.replace(/옥포시장$/,'옥포국제시장').replace(/^TOPmart$/,'탑마트').replace(/^Lotte Mart$/,'롯데마트').replace(/^Okpo Nuri Garden$/,'옥포누리정원');
const complexName=n=>n.replace(/\s*\d+동$/,'').replace(/\s*동$/,'').trim();
function makePlaces(landmarks){
 const places=[],seen=new Set(),groups=new Map();
 const major=new Set(['시장','공원','학교','공공시설','지형','체육시설','병원','상업시설']);
 function add(name,x,z,category,priority,y,kind){
  name=normalizeName(name);if(!name||!Number.isFinite(x)||!Number.isFinite(z))return;
  const tag=name+'|'+Math.round(x/120)+'|'+Math.round(z/120);if(seen.has(tag))return;seen.add(tag);
  if(x<bounds.x0||x>bounds.x1||z<bounds.z0||z>bounds.z1)return;
  places.push({name,x,z,y,category,priority,kind})
 }
 for(const l of landmarks){
  if(!l.name||/호텔|모텔|교습소|학원|의원|치료실|레지던스/.test(l.name))continue;
  const [x,z]=toXZ([l.lon,l.lat]);let y=height(x,z)+5;
  for(const b of world.grid.get(cell(x,z))||[])if(inside(x,z,b.p))y=Math.max(y,Math.max(...b.p.map(p=>height(...p)))+b.h+1.1);
  if(l.category==='지형')y=height(x,z)+4;
  add(l.name,x,z,l.category,major.has(l.category)?3:2,y,'place')
 }
 for(const b of world.buildings){
  if(!b.name||b.type==='house')continue;
  const x=b.p.reduce((n,p)=>n+p[0],0)/b.p.length,z=b.p.reduce((n,p)=>n+p[1],0)/b.p.length,y=Math.max(...b.p.map(p=>height(...p)))+b.h+1;
  if(b.type==='apartments'){
   const name=complexName(b.name);if(!name)continue;
   let g=groups.get(name);if(!g)groups.set(name,{x:0,z:0,y:-1,n:0});g=groups.get(name);g.x+=x;g.z+=z;g.n++;g.y=Math.max(g.y,y);continue
  }
  if(!/호텔|모텔|교습소|학원/.test(b.name))add(b.name,x,z,'건물',1,y,'building')
 }
 for(const [name,g] of groups)add(name,g.x/g.n,g.z/g.n,'아파트',2,g.y,'complex');
 world.places=places;
 // Named road markers sit at the midpoint of an original named OSM road segment.
 world.roadLabels=[];const names=new Map();
 for(const r of world.roads)if(r.name&&r.w>=4){let best=null,len=0;for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d>len){len=d;best=[(a[0]+b[0])/2,(a[1]+b[1])/2]}}if(best){const [x,z]=best,key=r.name+'|'+Math.round(x/170)+'|'+Math.round(z/170);if(!names.has(key)){names.set(key,1);world.roadLabels.push({name:r.name,x,z,y:height(x,z)+2.5,category:'도로',priority:0,kind:'road'})}}}
}
function projectPoint(vp,x,y,z){
 const a=vp[0]*x+vp[4]*y+vp[8]*z+vp[12],b=vp[1]*x+vp[5]*y+vp[9]*z+vp[13],w=vp[3]*x+vp[7]*y+vp[11]*z+vp[15];
 if(w<=.5)return null;const sx=(a/w*.5+.5)*innerWidth,sy=(.5-b/w*.5)*innerHeight;
 return sx>35&&sx<innerWidth-35&&sy>80&&sy<innerHeight-105?[sx,sy]:null
}
function updatePlaceLabels(vp,eye){
 const container=$('placeLabels');if(!showPlaces){container.hidden=true;return}container.hidden=false;
 const candidates=[];
 for(const l of [...world.places,...world.roadLabels]){
  const dist=Math.hypot(l.x-player.x,l.z-player.z),limit=l.category==='지형'?1500:l.kind==='road'?105:vehicle.active?500:330;if(dist>limit||dist<3)continue;
  const pt=projectPoint(vp,l.x,l.y,l.z);if(!pt)continue;candidates.push({l,pt,dist,score:dist-l.priority*65})
 }
 candidates.sort((a,b)=>a.score-b.score);const used=[],shown=[];
 for(const c of candidates){const [x,y]=c.pt,w=clamp(c.l.name.length*12+30,80,220);if(used.some(p=>Math.abs(x-p[0])<(w+p[2])/2+12&&Math.abs(y-p[1])<39))continue;used.push([x,y,w]);shown.push(c);if(shown.length>=8)break}
 for(let i=0;i<8;i++){let el=placeNodes[i];if(!el){el=document.createElement('div');el.className='place-marker';el.append(document.createElement('b'),document.createElement('span'));container.appendChild(el);placeNodes[i]=el}const c=shown[i];el.hidden=!c;if(!c)continue;el.classList.toggle('road-marker',c.l.kind==='road');el.children[0].textContent=c.l.name;el.children[1].textContent=c.l.kind==='road'?'도로':c.l.category+' · '+Math.round(c.dist)+'m';el.style.transform='translate('+c.pt[0]+'px,'+c.pt[1]+'px) translate(-50%,-100%)'}
 const nearby=world.places.filter(l=>l.priority>=2).map(l=>[l,Math.hypot(player.x-l.x,player.z-l.z)]).sort((a,b)=>a[1]-b[1])[0];
 $('nearPlace').textContent=nearby&&nearby[1]<650?'인근 '+nearby[0].name+' · '+Math.round(nearby[1])+'m':'';
}
function makeSigns(){
 const atlas=document.createElement('canvas');atlas.width=atlas.height=2048;
 const dc=atlas.getContext('2d');if(!dc)return;
 const verts=[],signs=ARCH_SIGNS.slice(0,180),used=new Set();
 const sorted=world.buildings.filter(b=>!SPECIAL.has(b.sourceId)&&(b.detail?.sign||(b.name&&b.type!=='house'&&!/호텔|모텔|교습소|학원/.test(b.name)))).sort((a,b)=>Number(!!b.detail?.sign)-Number(!!a.detail?.sign)||(a.type==='apartments'?1:0)-(b.type==='apartments'?1:0));
 for(const b of sorted){
  const name=b.detail?.sign||normalizeName(b.type==='apartments'?complexName(b.name):b.name);
  if(!name||used.has(name)||signs.length>=238)continue;
  let edge=null,score=-Infinity,area=0;
  for(let i=0;i<b.p.length;i++){const a=b.p[i],q=b.p[(i+1)%b.p.length];area+=a[0]*q[1]-q[0]*a[1]}
  for(let i=0;i<b.p.length;i++){
   const a=b.p[i],q=b.p[(i+1)%b.p.length],dx=q[0]-a[0],dz=q[1]-a[1],len=Math.hypot(dx,dz);if(len<3)continue;
   const mid=[(a[0]+q[0])/2,(a[1]+q[1])/2],sgn=area>0?1:-1,n=[dz/len*sgn,-dx/len*sgn];
   let distance=36;for(const [u,v] of world.roadGrid.get(cell(mid[0],mid[1]))||[]){const d=segClosest(mid[0],mid[1],u,v);if((d[0]-mid[0])*n[0]+(d[1]-mid[1])*n[1]>0)distance=Math.min(distance,Math.sqrt(d[2]))}
   const value=len*.22-distance;if(value>score){score=value;edge={mid,n,dx:dx/len,dz:dz/len,len}}
  }
  if(!edge)continue;used.add(name);
  const w=Math.min(edge.len*.81,clamp(name.length*.83,3.0,b.type==='apartments'?11:8)),h=clamp(w/4,.68,1.6),[x,z]=edge.mid,base=b.detail?.sign?b.detail.ground+Math.min(2.52,b.h*.68):height(x,z)+(b.type==='apartments'?Math.min(8,b.h*.25):Math.min(2.7,b.h*.40));
  const dx=edge.dx*w/2,dz=edge.dz*w/2,ox=edge.n[0]*.13,oz=edge.n[1]*.13;
  signs.push({name,type:b.type,bg:b.detail?.bg,a:[x-dx+ox,base,z-dz+oz],b:[x+dx+ox,base,z+dz+oz],h,flip:area>0})
 }
 // Market arch sign at the actual OSM footway entrances. Text and styling are original.
 for(const r of world.roads.filter(r=>r.name==='옥포로19길'&&r.type==='footway')){
  for(const [a,b] of [[r.p[0],r.p[1]],[r.p[r.p.length-1],r.p[r.p.length-2]]]){
   const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);if(len<1||signs.length>=256)continue;const nx=-dz/len*2.1,nz=dx/len*2.1,y=height(...a)+3.38;
   signs.push({name:'옥포국제시장',type:'market',a:[a[0]-nx,y,a[1]-nz],b:[a[0]+nx,y,a[1]+nz],h:.92})
  }
 }
 for(let i=0;i<signs.length;i++){
  const t=signs[i],cx=(i%8)*256,cy=Math.floor(i/8)*64;
  dc.fillStyle=t.bg|| (t.type==='market'?'#245f5a':t.type==='apartments'?'#e5e4d9':'#355761');dc.fillRect(cx,cy,256,64);
  if(!t.custom){dc.strokeStyle=t.type==='apartments'?'#6b7c76':'#d2e8d5';dc.lineWidth=2;dc.strokeRect(cx+2,cy+2,252,60);}
  dc.fillStyle=t.fg||(t.type==='apartments'?'#2b4545':'#fff4d7');dc.font='bold 44px sans-serif';let size=44;while(dc.measureText(t.name).width>238&&size>15){size--;dc.font='bold '+size+'px sans-serif'}dc.textAlign='center';dc.textBaseline='middle';dc.fillText(t.name,cx+128,cy+32);
  const u0=(cx+2)/2048,u1=(cx+254)/2048,v0=(cy+2)/2048,v1=(cy+62)/2048,a=t.a,b=t.b,A=[a[0],a[1]+t.h,a[2]],B=[b[0],b[1]+t.h,b[2]];
  // Texture directions account for camera viewing the outside face.
  const put=(p,u,v)=>verts.push(...p,u,v),left=t.flip?u1:u0,right=t.flip?u0:u1;put(a,left,v1);put(b,right,v1);put(B,right,v0);put(a,left,v1);put(B,right,v0);put(A,left,v0);
 }
 if(!verts.length)return;
 const p=gl.createProgram(),vs='attribute vec3 aPosition;attribute vec2 aUV;uniform mat4 uVP;varying vec2 vUV;void main(){vUV=aUV;gl_Position=uVP*vec4(aPosition,1.0);}',fs='precision mediump float;uniform sampler2D uAtlas;varying vec2 vUV;void main(){gl_FragColor=texture2D(uAtlas,vUV);}';
 gl.attachShader(p,shader(gl.VERTEX_SHADER,vs));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,fs));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))return;
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(verts),gl.STATIC_DRAW);
 const texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,atlas);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 signMesh={p,buffer,texture,count:verts.length/5,pos:gl.getAttribLocation(p,'aPosition'),uv:gl.getAttribLocation(p,'aUV'),vp:gl.getUniformLocation(p,'uVP'),sampler:gl.getUniformLocation(p,'uAtlas')}
}
function makeGroundShadow(){
 const c=document.createElement('canvas');c.width=c.height=2048;const dc=c.getContext('2d');if(!dc)return;
 dc.fillStyle='#fff';dc.fillRect(0,0,c.width,c.height);dc.fillStyle='#303030';
 const W=bounds.x1-bounds.x0,H=bounds.z1-bounds.z0,pt=v=>[(v[0]-bounds.x0)/W*c.width,(v[1]-bounds.z0)/H*c.height];
 const polygon=p=>{dc.beginPath();for(let i=0;i<p.length;i++){const q=pt(p[i]);if(i===0)dc.moveTo(...q);else dc.lineTo(...q)}dc.closePath();dc.fill()};
 for(const b of world.buildings){const p=b.p,dx=-b.h*.50,dz=-b.h*.67;polygon(p);polygon(p.map(v=>[v[0]+dx,v[1]+dz]));for(let i=0;i<p.length;i++){const a=p[i],v=p[(i+1)%p.length];polygon([a,v,[v[0]+dx,v[1]+dz],[a[0]+dx,a[1]+dz]])}}
 const tx=gl.createTexture();gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,tx);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.uniform1i(prog.u.shadow,1);gl.uniform4f(prog.u.mapBounds,bounds.x0,bounds.z0,W,H);gl.uniform1f(prog.u.shadowEnabled,1);gl.activeTexture(gl.TEXTURE0)
}
function renderSigns(vp){
 if(!signMesh)return;const s=signMesh;gl.useProgram(s.p);gl.uniformMatrix4fv(s.vp,false,vp);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,s.texture);gl.uniform1i(s.sampler,0);gl.bindBuffer(gl.ARRAY_BUFFER,s.buffer);
 // Disable the base program's extra attributes so its stride cannot affect this draw.
 for(const i of prog.a)gl.disableVertexAttribArray(i);
 gl.enableVertexAttribArray(s.pos);gl.vertexAttribPointer(s.pos,3,gl.FLOAT,false,20,0);
 gl.enableVertexAttribArray(s.uv);gl.vertexAttribPointer(s.uv,2,gl.FLOAT,false,20,12);gl.drawArrays(gl.TRIANGLES,0,s.count);
 gl.disableVertexAttribArray(s.pos);gl.disableVertexAttribArray(s.uv);gl.useProgram(prog)
}
function drawMini(){if(!world)return;const W=map.width,H=map.height,scale=vehicle.active?.55:1.1;ctx.fillStyle='#263938';ctx.fillRect(0,0,W,H);let p=(x,z)=>[W/2+(x-player.x)*scale,H/2+(z-player.z)*scale];for(const r of world.roads){ctx.beginPath();let shown=false;for(let i=0;i<r.p.length;i++){let a=p(...r.p[i]);if(i===0)ctx.moveTo(...a);else ctx.lineTo(...a);if(a[0]>-100&&a[0]<W+100&&a[1]>-100&&a[1]<H+100)shown=true}if(shown){ctx.strokeStyle=r.w>8?'#d2c68a':'#8f9c98';ctx.lineWidth=Math.max(1,r.w*.45);ctx.stroke()}}
 if(showPlaces)for(const l of world.places){if(l.priority<2)continue;const [x,z]=p(l.x,l.z);if(x<18||x>W-18||z<22||z>H-18)continue;ctx.beginPath();ctx.arc(x,z,3.8,0,Math.PI*2);ctx.fillStyle=l.category==='공원'?'#a4d7a0':'#f3cf8e';ctx.fill();ctx.font='bold 17px sans-serif';ctx.textAlign='center';ctx.strokeStyle='#192c29';ctx.lineWidth=4;ctx.strokeText(l.name,x,z-8);ctx.fillStyle='#fcf1dc';ctx.fillText(l.name,x,z-8)}
 ctx.save();ctx.translate(W/2,H/2);ctx.rotate(vehicle.active?vehicle.heading:yaw);ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(9,9);ctx.lineTo(0,5);ctx.lineTo(-9,9);ctx.closePath();ctx.fillStyle='#e3f8b5';ctx.fill();ctx.restore();ctx.fillStyle='#d6e5dc';ctx.fillRect(14,H-23,55,2);$('scale').textContent=vehicle.active?'100 m':'50 m'}
function nearestRoad(){let best=Infinity,name='옥포동';for(const r of world.roads){if(!r.name)continue;for(let i=1;i<r.p.length;i++){let d=segClosest(player.x,player.z,r.p[i-1],r.p[i])[2];if(d<best){best=d;name=r.name}}}$('road').textContent=best<3600?name:'옥포동'}
function frame(t){
 if(!loaded){requestAnimationFrame(frame);return}
 // Use real elapsed time rather than slowing walking to match the display frame rate.
 const dt=last?clamp((t-last)/1000,0,.12):0;last=t;
 if(running){
  updateCameraKeys(dt);
  const steps=Math.max(1,Math.ceil(dt/.012));for(let i=0;i<steps;i++)stepMovement(dt/steps);
 }
 let forward=[Math.sin(yaw),-Math.cos(yaw)],eye,target;const feetY=player.y+player.jumpHeight;
 if(third){
  const radius=vehicle.active?9:5.6,base=vehicle.active?1.75:1.48,dist=radius*Math.cos(pitch);
  eye=[player.x-forward[0]*dist,feetY+base+radius*Math.sin(pitch),player.z-forward[1]*dist];target=[player.x+forward[0]*7,feetY+(vehicle.active?1.6:1.85),player.z+forward[1]*7];
  if(blocked(eye[0],eye[2])){const close=vehicle.active?3.0:1.6;eye=[player.x-forward[0]*close,feetY+(vehicle.active?3.3:2.15),player.z-forward[1]*close]}
 }else{
  eye=[player.x,feetY+(vehicle.active?1.37:1.65),player.z];
  const a=pitch-.38;target=[player.x+forward[0]*10*Math.cos(a),eye[1]-10*Math.sin(a),player.z+forward[1]*10*Math.cos(a)]
 }
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);const vp=mul(perspective(Math.PI/2.75,canvas.width/canvas.height,.12,2700),lookAt(eye,target));gl.uniformMatrix4fv(prog.u.vp,false,vp);gl.uniform3fv(prog.u.eye,eye);staticMesh.draw(eye,forward);drawActor();renderSigns(vp);
 if(t-poiTime>100){updatePlaceLabels(vp,eye);poiTime=t}if(t-miniTime>180){drawMini();nearestRoad();$('speed').textContent=vehicle.active?Math.round(Math.abs(vehicle.speed)*3.6)+' km/h':'';miniTime=t}requestAnimationFrame(frame)
}
const pad=$('walkPad'),stick=$('stick');let padId=null,lookId=null,prev=null;
function setJoy(e){let r=pad.getBoundingClientRect(),dx=(e.clientX-r.left-r.width/2)/(r.width*.33),dy=(e.clientY-r.top-r.height/2)/(r.height*.33),l=Math.max(1,Math.hypot(dx,dy));joy=[dx/l,dy/l];stick.style.transform='translate('+joy[0]*r.width*.27+'px,'+joy[1]*r.height*.27+'px)'}
pad.addEventListener('pointerdown',e=>{if(padId!==null)return;padId=e.pointerId;pad.setPointerCapture(e.pointerId);setJoy(e)});pad.addEventListener('pointermove',e=>{if(e.pointerId===padId)setJoy(e)});function endJoy(e){if(e.pointerId!==padId)return;padId=null;joy=[0,0];stick.style.transform='none'}pad.addEventListener('pointerup',endJoy);pad.addEventListener('pointercancel',endJoy);pad.addEventListener('lostpointercapture',endJoy);
const look=$('look');look.addEventListener('pointerdown',e=>{if(lookId!==null)return;lookId=e.pointerId;prev=[e.clientX,e.clientY];look.setPointerCapture(e.pointerId)});look.addEventListener('pointermove',e=>{if(lookId!==e.pointerId)return;yaw+= (e.clientX-prev[0])*.005*sens;pitch=clamp(pitch+(e.clientY-prev[1])*.004*sens,.045,1.08);prev=[e.clientX,e.clientY]});for(const ev of ['pointerup','pointercancel','lostpointercapture'])look.addEventListener(ev,e=>{if(e.pointerId===lookId)lookId=null});
const keyboardCodes={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyE:'e',KeyV:'v',ArrowUp:'arrowup',ArrowDown:'arrowdown',ArrowLeft:'arrowleft',ArrowRight:'arrowright',ShiftLeft:'shift',ShiftRight:'shift',Space:' '};
const keyOf=e=>keyboardCodes[e.code]||e.key.toLowerCase();
function switchView(){third=!third;$('view').textContent=third?'시점':'1인칭'}
addEventListener('keydown',e=>{if(!running)return;const k=keyOf(e);
 if(['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright','shift',' ','e','v'].includes(k)){e.preventDefault();keys.add(k)}
 if(k==='v'&&!e.repeat)switchView();if(k==='e'&&!e.repeat)toggleVehicle();
 if(k===' '){if(vehicle.active)vehicle.speed=0;else if(!e.repeat)jump()}
});
addEventListener('keyup',e=>keys.delete(keyOf(e)));
addEventListener('blur',()=>{keys.clear();joy=[0,0];padId=null;lookId=null;stick.style.transform='none';vehicle.speed=0});
$('view').onclick=switchView;$('vehicle').onclick=toggleVehicle;$('jump').onclick=jump;$('placesToggle').onclick=()=>{showPlaces=!showPlaces;$('placesToggle').setAttribute('aria-pressed',String(showPlaces));$('placesToggle').classList.toggle('active',showPlaces);$('placeLabels').hidden=!showPlaces};
$('run').onclick=()=>{if(vehicle.active){vehicle.speed=0;return}runMode=!runMode;syncModeHUD()};
$('menu').onclick=()=>{running=false;vehicle.speed=0;keys.clear();joy=[0,0];stick.style.transform='none';$('settings').hidden=false};$('resume').onclick=()=>{$('settings').hidden=true;running=true};$('reset').onclick=()=>{resetPlayer();$('settings').hidden=true;running=true};$('quality').onchange=e=>{quality=Number(e.target.value);resize()};$('sensitivity').oninput=e=>sens=Number(e.target.value);$('miniToggle').onclick=()=>{let c=$('miniToggle').parentElement.classList.toggle('collapsed');$('miniToggle').textContent=c?'+':'−'};
for(let i=0;i<SURVEY_ZONES.length;i++){for(const target of ['surveyJump','startZone']){let o=document.createElement('option');o.value=String(i);o.textContent=SURVEY_ZONES[i].name;$(target).appendChild(o)}}
$('startZone').value='8';$('surveyJump').value='8';
$('goSurvey').onclick=()=>{if(jumpSurvey(Number($('surveyJump').value))){$('settings').hidden=true;running=true;stick.style.transform='none'}};
$('start').onclick=()=>{jumpSurvey(Number($('startZone').value));$('overlay').hidden=true;running=true;setTimeout(()=>$('hint').style.opacity='.45',7000)};
$('retry').onclick=()=>location.reload();
async function boot(){try{initGL();$('bar').style.width='22%';const terrain=loadTerrain();const extraRequest=fetch('data/extra-buildings.json').then(r=>{if(!r.ok)throw Error('추가 건물 데이터 파일을 열 수 없습니다.');return r.json()}).catch(()=>({buildings:[]}));const landmarkRequest=fetch('data/landmarks.json').then(r=>r.ok?r.json():{places:[]}).catch(()=>({places:[]}));const res=await fetch('data/okpo-index.json');if(!res.ok)throw new Error('지도 파일을 열 수 없습니다 ('+res.status+').');const index=await res.json(),data={roads:[],buildings:[],coast:[],parks:[]};const parts=await Promise.all(index.parts.map(async p=>{const r=await fetch('data/'+p);if(!r.ok)throw new Error('지도 파일 일부를 열 수 없습니다.');return r.json()}));for(const part of parts)for(const k of Object.keys(data))if(part[k])data[k].push(...part[k]);if(!data.roads?.length||!data.buildings?.length)throw new Error('지도 데이터가 비어 있습니다.');const extra=(await extraRequest).buildings||[];data.buildings.push(...extra);$('extraCredit').hidden=!extra.length;$('loadingText').textContent='옥포의 도로 '+data.roads.length+'개와 건물 '+data.buildings.length+'개를 불러왔어요.';$('bar').style.width='49%';const terrainOK=await terrain;data.landmarks=(await landmarkRequest).places||[];$('loadingText').textContent='3D 지형과 건물을 생성하는 중...';$('bar').style.width='78%';await new Promise(r=>setTimeout(r,30));makeWorld(data);makeActor();makeCar();try{makeSigns()}catch(e){console.warn("Signs:",e.message)}loaded=true;$('bar').style.width='100%';$('loadingText').textContent='옥포 지도를 준비했어요.';$('loadDetail').textContent=data.roads.length+'개 도로 · '+data.buildings.length+'개 건물 (추가 '+extra.length+'개) · '+data.landmarks.length+'곳 지명 자료 · 사진 참고 8구역 · 반도유보라 (배치 추정) · '+(terrainOK?'실제 표고 데이터':'표고 서버 연결 불가: 평탄 지형');$('start').disabled=false;$('start').textContent='옥포 탐험하기';terrainStatus=terrainOK?'':'표고 로딩 실패 · 평탄 지형';$('status').textContent=terrainStatus;requestAnimationFrame(frame)
 }catch(e){console.error(e);$('loadingText').textContent='시작하지 못했습니다: '+e.message;$('loadDetail').textContent='웹 서버에서 게임을 열고 다시 시도하세요.';$('retry').hidden=false;$('bar').style.width='0%'}}
boot();
