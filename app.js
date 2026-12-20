'use strict';
const $=id=>document.getElementById(id), canvas=$('world'), map=$('minimap'), ctx=map.getContext('2d');
const BBOX=[34.8805,128.6735,34.9095,128.7105], LAT=34.895,LON=128.692, M=111195, MX=M*Math.cos(LAT*Math.PI/180);
const toXZ=p=>[(p[0]-LON)*MX,(LAT-p[1])*M];
const toLL=(x,z)=>[LON+x/MX,LAT-z/M];
const bounds={x0:toXZ([BBOX[1],BBOX[2]])[0],x1:toXZ([BBOX[3],BBOX[0]])[0],z0:toXZ([BBOX[1],BBOX[2]])[1],z1:toXZ([BBOX[3],BBOX[0]])[1]};
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const mix=(a,b,t)=>a+(b-a)*t;
let gl,prog,staticMesh,actorMesh,carMesh,world=null,loaded=false,running=false,quality=1,sens=1,third=true,runMode=false,dem=null;
const player={x:0,z:0,y:0,heading:0,walk:0,moving:false}, spawn={x:0,z:0};
let yaw=0.45,pitch=.38,joy=[0,0],keys=new Set(),last=0,miniTime=0;
const vehicle={active:false,speed:0,heading:0};
let terrainStatus='',noticeTimer=null;
const WALK_SPEED=3.2,RUN_SPEED=6.5,CAR_MAX=18,CAR_REVERSE=5;
let lastFrame=0,lastMini=0;
const VERT=`
attribute vec3 aP;attribute vec3 aC;attribute vec2 aUV;attribute float aM;
uniform mat4 uVP;uniform vec3 uEye;uniform vec3 uOffset;uniform float uHeading;
varying vec3 vC;varying vec2 vUV;varying float vM;varying float vDist;
void main(){float c=cos(uHeading),s=sin(uHeading);vec3 p=vec3(c*aP.x-s*aP.z,aP.y,s*aP.x+c*aP.z)+uOffset;gl_Position=uVP*vec4(p,1.);vC=aC;vUV=aUV;vM=aM;vDist=length(p-uEye);}
`;
const FRAG=`
precision mediump float;varying vec3 vC;varying vec2 vUV;varying float vM;varying float vDist;
void main(){
vec3 c=vC;
if(vM>0.5&&vM<1.5){vec2 f=fract(vUV/vec2(3.0,3.1));float w=step(.18,f.x)*step(f.x,.81)*step(.27,f.y)*step(f.y,.79);vec3 glass=mix(vec3(.28,.39,.43),vec3(.47,.59,.60),step(.52,f.x));c=mix(c,glass,w*.85);c*=.96+.04*step(.08,f.y);}
if(vM>1.5&&vM<2.5){float b=step(.92,fract(vUV.x*.41))*step(.92,fract(vUV.y*.43));c-=b*.023;}
if(vM>2.5){c+=.015*sin(vUV.x*.10+sin(vUV.y*.13));}
float fog=smoothstep(95.,1300.,vDist);c=mix(c,vec3(.69,.79,.83),fog);gl_FragColor=vec4(c,1.);
}
`;
function shader(type,s){let a=gl.createShader(type);gl.shaderSource(a,s);gl.compileShader(a);if(!gl.getShaderParameter(a,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(a));return a}
function initGL(){gl=canvas.getContext('webgl',{alpha:false,antialias:false,depth:true,preserveDrawingBuffer:false});if(!gl)throw new Error('이 기기에서 WebGL을 시작할 수 없습니다.');prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,VERT));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,FRAG));gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(prog));gl.useProgram(prog);prog.a=['aP','aC','aUV','aM'].map(n=>gl.getAttribLocation(prog,n));prog.u={vp:gl.getUniformLocation(prog,'uVP'),eye:gl.getUniformLocation(prog,'uEye'),off:gl.getUniformLocation(prog,'uOffset'),heading:gl.getUniformLocation(prog,'uHeading')};gl.enable(gl.DEPTH_TEST);gl.clearColor(.69,.79,.83,1);resize()}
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
const rgb=(r,g,b)=>[r/255,g/255,b/255];
function box(mesh,x,y,z,w,h,d,col){
 const a=[x-w/2,y,z-d/2],b=[x+w/2,y,z-d/2],c=[x+w/2,y,z+d/2],e=[x-w/2,y,z+d/2],up=p=>[p[0],p[1]+h,p[2]];
 for(const [p,q,f] of [[a,b,.86],[b,c,.74],[c,e,.93],[e,a,.82]])mesh.quad(p,q,up(q),up(p),col.map(v=>v*f));mesh.quad(up(a),up(b),up(c),up(e),col)
}
async function loadTerrain(){
 try{const r=await fetch('data/terrain.json');if(!r.ok)return false;let t=await r.json();if(t.values.length!==t.width*t.height)return false;dem=t;$('demCredit').innerHTML='<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain: Mapzen / AWS</a>';return true}catch(e){return false}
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
 const p=r.p,w=r.w,small=w<3.3,col=small?rgb(151,148,137):rgb(76,82,81),border=small?0:.85;
 for(let i=1;i<p.length;i++){
 const a=p[i-1],b=p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len<.1)continue;let nx=-(b[1]-a[1])/len,nz=(b[0]-a[0])/len,n=Math.ceil(len/14);
 for(let k=0;k<n;k++){const A=[mix(a[0],b[0],k/n),mix(a[1],b[1],k/n)],B=[mix(a[0],b[0],(k+1)/n),mix(a[1],b[1],(k+1)/n)];
  const q=(v,l,dy)=>[v[0]+nx*l,height(v[0]+nx*l,v[1]+nz*l)+dy,v[1]+nz*l];
  if(border)m.quad(q(A,w/2+border,.08),q(B,w/2+border,.08),q(B,-w/2-border,.08),q(A,-w/2-border,.08),rgb(151,154,148));
  m.quad(q(A,w/2,.16),q(B,w/2,.16),q(B,-w/2,.16),q(A,-w/2,.16),col);
  if(w>=9){const d=Math.hypot(B[0]-A[0],B[1]-A[1]);if(d>2){let C=[mix(A[0],B[0],.35),mix(A[1],B[1],.35)],D=[mix(A[0],B[0],.65),mix(A[1],B[1],.65)];m.quad(q(C,.12,.19),q(D,.12,.19),q(D,-.12,.19),q(C,-.12,.19),rgb(221,180,65))}}
 }
 }
}
const CELL=40;
function cell(x,z){return Math.floor(x/CELL)+','+Math.floor(z/CELL)}
function addBuilding(m,b,i){
 if(b.p.length<3||b.p.length>400)return;let p=b.p,y=Math.max(...p.map(v=>height(...v))),h=b.h,col=palette[i%palette.length];let roof=col.map(v=>v*.80);
 for(let j=0;j<p.length;j++){let a=p[j],c=p[(j+1)%p.length],dx=c[0]-a[0],dz=c[1]-a[1],len=Math.hypot(dx,dz);if(len<.1)continue;let side=.78+.19*Math.abs(dx/len);let ca=col.map(v=>v*side);m.quad([a[0],height(...a)-.1,a[1]],[c[0],height(...c)-.1,c[1]],[c[0],y+h,c[1]],[a[0],y+h,a[1]],ca,1,[[0,0],[len,0],[len,h],[0,h]])}
 for(const t of triangles(p))m.tri(...t.map(v=>[v[0],y+h,v[1]]),roof);
 const x0=Math.min(...p.map(v=>v[0])),x1=Math.max(...p.map(v=>v[0])),z0=Math.min(...p.map(v=>v[1])),z1=Math.max(...p.map(v=>v[1]));
 for(let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)for(let z=Math.floor(z0/CELL);z<=Math.floor(z1/CELL);z++){let k=x+','+z;if(!world.grid.has(k))world.grid.set(k,[]);world.grid.get(k).push(b)}
}
function blocked(x,z){
 if(x<bounds.x0+3||x>bounds.x1-3||z<bounds.z0+3||z>bounds.z1-3||sea(x,z))return true;
 const check=new Set();for(let dx of [-.4,.4])for(let dz of [-.4,.4])for(const b of world.grid.get(cell(x+dx,z+dz))||[])check.add(b);
 for(const b of check){if(inside(x,z,b.p))return true;for(let i=0;i<b.p.length;i++)if(segClosest(x,z,b.p[i],b.p[(i+1)%b.p.length])[2]<.2)return true}return false
}
function makeWorld(data){
 world={roads:data.roads.map(r=>({p:r[0].map(toXZ),type:r[1],name:r[2],w:clamp(parseFloat(r[3])||parseFloat(r[4])*3||roadWidths[r[1]]||4,1,24)})),buildings:data.buildings.map(r=>({p:clean(r[0]),type:r[1],name:r[4],h:clamp(parseFloat(r[2])||parseFloat(r[3])*3.1||(r[1]==='apartments'?14:r[1]==='house'?7:10),2.7,120)})).filter(b=>b.p.length>=3),coast:data.coast.map(p=>p.map(toXZ)),parks:data.parks.map(clean),grid:new Map()};
 let mesh=new Mesh(),nx=dem?dem.width-1:110,nz=dem?dem.height-1:110,sx=(bounds.x1-bounds.x0)/nx,sz=(bounds.z1-bounds.z0)/nz;const pt=(x,z)=>[x,height(x,z)-.12,z];for(let ix=0;ix<nx;ix++)for(let iz=0;iz<nz;iz++){let a=bounds.x0+ix*sx,b=bounds.z0+iz*sz,c=a+sx,d=b+sz,isSea=sea((a+c)/2,(b+d)/2);let h=height((a+c)/2,(b+d)/2),col=isSea?rgb(88,154,178):h>90?rgb(100,128,92):h>25?rgb(146,161,122):rgb(171,174,148);
 if(isSea)mesh.quad([a,.04,b],[c,.04,b],[c,.04,d],[a,.04,d],col,3);else mesh.quad(pt(a,b),pt(c,b),pt(c,d),pt(a,d),col,2)}
 for(const p of world.parks)if(p.length>2&&p.length<220)for(const t of triangles(p))mesh.tri(...t.map(v=>[v[0],height(...v)+.02,v[1]]),rgb(111,151,100),2);
 for(const r of world.roads)addRoad(mesh,r);
 world.buildings.forEach((b,i)=>addBuilding(mesh,b,i));staticMesh=mesh.upload();
 let best=Infinity;for(const r of world.roads){if(r.w<3.5||['service','track'].includes(r.type))continue;for(let i=1;i<r.p.length;i++){let q=segClosest(0,0,r.p[i-1],r.p[i]);if(q[2]<best&&!blocked(q[0],q[1])){best=q[2];spawn.x=q[0];spawn.z=q[1]}}}resetPlayer();
}
function resetPlayer(){player.x=spawn.x;player.z=spawn.z;player.y=height(player.x,player.z);player.walk=0;vehicle.active=false;vehicle.speed=0;syncModeHUD()}
function syncModeHUD(){
 const v=vehicle.active;
 $('vehicle').textContent=v?'하차 E':'자동차 E';
 $('vehicle').setAttribute('aria-pressed',String(v));$('vehicle').classList.toggle('active',v);
 $('mode').textContent=v?'자동차':'보행';
 $('speed').textContent=v?Math.round(Math.abs(vehicle.speed)*3.6)+' km/h':'';
 $('run').textContent=v?'정지':'달리기';$('run').classList.toggle('active',!v&&runMode);
 $('walkPad').setAttribute('aria-label',v?'자동차 조향 및 가속 조이스틱':'이동 조이스틱');
 $('hint').innerHTML=v?'<span>W/S</span> 가속·후진 · <span>A/D</span> 조향 · <span>방향키</span> 시점':'<span>WASD</span> 이동 · <span>방향키</span> 시점 · <span>E</span> 자동차';
}
function notice(message){clearTimeout(noticeTimer);$('status').textContent=message||terrainStatus;noticeTimer=setTimeout(()=>$('status').textContent=terrainStatus,3200)}
function rotateLocal(x,z,heading){const c=Math.cos(heading),s=Math.sin(heading);return [c*x-s*z,s*x+c*z]}
function carBlocked(x,z,heading){
 for(const [lx,lz] of [[0,0],[-.73,-1.78],[.73,-1.78],[-.73,1.78],[.73,1.78],[-.73,0],[.73,0],[0,-1.78],[0,1.78]]){const p=rotateLocal(lx,lz,heading);if(blocked(x+p[0],z+p[1]))return true}return false
}
function toggleVehicle(){
 if(!running||!loaded)return;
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
 player.y=mix(player.y,height(player.x,player.z),Math.min(1,dt*(vehicle.active?20:12)));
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
 if(vehicle.active){carMesh.draw([player.x,player.y+.12,player.z],vehicle.heading);return}
 actorMesh.draw([player.x,player.y,player.z],player.heading);
 // Limbs are short low-poly forms, with a stride driven by actual movement.
 let m=new Mesh(),s=Math.sin(player.walk)*.16;
 for(const side of [-1,1]){let dx=Math.cos(player.heading)*.115*side,dz=Math.sin(player.heading)*.115*side,front=[Math.sin(player.heading)*s*side,-Math.cos(player.heading)*s*side];box(m,player.x+dx+front[0],player.y+.13,player.z+dz+front[1],.15,.66,.17,rgb(55,66,71));box(m,player.x+dx+front[0],player.y+.01,player.z+dz+front[1],.18,.13,.27,rgb(45,50,50));dx=Math.cos(player.heading)*.31*side;dz=Math.sin(player.heading)*.31*side;box(m,player.x+dx-front[0],player.y+.79,player.z+dz-front[1],.135,.52,.15,rgb(80,110,112))}
 if(!drawActor.limbs)drawActor.limbs=new Mesh();let l=drawActor.limbs;l.data=m.data;l.upload();l.draw()
}
function drawMini(){if(!world)return;const W=map.width,H=map.height,scale=vehicle.active?.55:1.1;ctx.fillStyle='#263938';ctx.fillRect(0,0,W,H);let p=(x,z)=>[W/2+(x-player.x)*scale,H/2+(z-player.z)*scale];for(const r of world.roads){ctx.beginPath();let shown=false;for(let i=0;i<r.p.length;i++){let a=p(...r.p[i]);if(i===0)ctx.moveTo(...a);else ctx.lineTo(...a);if(a[0]>-100&&a[0]<W+100&&a[1]>-100&&a[1]<H+100)shown=true}if(shown){ctx.strokeStyle=r.w>8?'#d2c68a':'#8f9c98';ctx.lineWidth=Math.max(1,r.w*.45);ctx.stroke()}}
 ctx.save();ctx.translate(W/2,H/2);ctx.rotate(vehicle.active?vehicle.heading:yaw);ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(9,9);ctx.lineTo(0,5);ctx.lineTo(-9,9);ctx.closePath();ctx.fillStyle='#e3f8b5';ctx.fill();ctx.restore();ctx.fillStyle='#d6e5dc';ctx.fillRect(14,H-23,55,2);$('scale').textContent=vehicle.active?'100 m':'50 m'}
function nearestRoad(){let best=Infinity,name='옥포동';for(const r of world.roads){if(!r.name)continue;for(let i=1;i<r.p.length;i++){let d=segClosest(player.x,player.z,r.p[i-1],r.p[i])[2];if(d<best){best=d;name=r.name}}}$('road').textContent=best<3600?name:'옥포동'}
function frame(t){
 if(!loaded){requestAnimationFrame(frame);return}
 // Use real elapsed time rather than slowing walking to match the display frame rate.
 const dt=last?clamp((t-last)/1000,0,.12):0;last=t;
 if(running){
  updateCameraKeys(dt);
  const steps=Math.max(1,Math.ceil(dt/.018));for(let i=0;i<steps;i++)stepMovement(dt/steps);
 }
 let forward=[Math.sin(yaw),-Math.cos(yaw)],eye,target;
 if(third){
  const radius=vehicle.active?9:5.6,base=vehicle.active?1.75:1.48,dist=radius*Math.cos(pitch);
  eye=[player.x-forward[0]*dist,player.y+base+radius*Math.sin(pitch),player.z-forward[1]*dist];target=[player.x,player.y+(vehicle.active?.9:1.12),player.z];
  if(blocked(eye[0],eye[2])){const close=vehicle.active?3.0:1.6;eye=[player.x-forward[0]*close,player.y+(vehicle.active?3.3:2.15),player.z-forward[1]*close]}
 }else{
  eye=[player.x,player.y+(vehicle.active?1.37:1.65),player.z];
  const a=pitch-.38;target=[player.x+forward[0]*10*Math.cos(a),eye[1]-10*Math.sin(a),player.z+forward[1]*10*Math.cos(a)]
 }
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(prog.u.vp,false,mul(perspective(Math.PI/3.05,canvas.width/canvas.height,.12,2700),lookAt(eye,target)));gl.uniform3fv(prog.u.eye,eye);staticMesh.draw();drawActor();
 if(t-miniTime>180){drawMini();nearestRoad();$('speed').textContent=vehicle.active?Math.round(Math.abs(vehicle.speed)*3.6)+' km/h':'';miniTime=t}requestAnimationFrame(frame)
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
 if(k===' '&&vehicle.active)vehicle.speed=0
});
addEventListener('keyup',e=>keys.delete(keyOf(e)));
addEventListener('blur',()=>{keys.clear();joy=[0,0];padId=null;lookId=null;stick.style.transform='none';vehicle.speed=0});
$('view').onclick=switchView;$('vehicle').onclick=toggleVehicle;
$('run').onclick=()=>{if(vehicle.active){vehicle.speed=0;return}runMode=!runMode;syncModeHUD()};
$('menu').onclick=()=>{running=false;vehicle.speed=0;keys.clear();joy=[0,0];stick.style.transform='none';$('settings').hidden=false};$('resume').onclick=()=>{$('settings').hidden=true;running=true};$('reset').onclick=()=>{resetPlayer();$('settings').hidden=true;running=true};$('quality').onchange=e=>{quality=Number(e.target.value);resize()};$('sensitivity').oninput=e=>sens=Number(e.target.value);$('miniToggle').onclick=()=>{let c=$('miniToggle').parentElement.classList.toggle('collapsed');$('miniToggle').textContent=c?'+':'−'};
$('start').onclick=()=>{$('overlay').hidden=true;running=true;setTimeout(()=>$('hint').style.opacity='.45',7000)};
$('retry').onclick=()=>location.reload();
async function boot(){try{initGL();$('bar').style.width='22%';const terrain=loadTerrain();const res=await fetch('data/okpo-index.json');if(!res.ok)throw new Error('지도 파일을 열 수 없습니다 ('+res.status+').');const index=await res.json(),data={roads:[],buildings:[],coast:[],parks:[]};const parts=await Promise.all(index.parts.map(async p=>{const r=await fetch('data/'+p);if(!r.ok)throw new Error('지도 파일 일부를 열 수 없습니다.');return r.json()}));for(const part of parts)for(const k of Object.keys(data))if(part[k])data[k].push(...part[k]);if(!data.roads?.length||!data.buildings?.length)throw new Error('지도 데이터가 비어 있습니다.');$('loadingText').textContent='옥포의 도로 '+data.roads.length+'개와 건물 '+data.buildings.length+'개를 불러왔어요.';$('bar').style.width='49%';const terrainOK=await terrain;$('loadingText').textContent='3D 지형과 건물을 생성하는 중...';$('bar').style.width='78%';await new Promise(r=>setTimeout(r,30));makeWorld(data);makeActor();makeCar();loaded=true;$('bar').style.width='100%';$('loadingText').textContent='옥포 지도를 준비했어요.';$('loadDetail').textContent=data.roads.length+'개 도로 선분 묶음 · '+data.buildings.length+'개 건물 윤곽 · '+(terrainOK?'실제 표고 데이터':'표고 서버 연결 불가: 평탄 지형');$('start').disabled=false;$('start').textContent='옥포 탐험하기';terrainStatus=terrainOK?'':'표고 로딩 실패 · 평탄 지형';$('status').textContent=terrainStatus;requestAnimationFrame(frame)
 }catch(e){console.error(e);$('loadingText').textContent='시작하지 못했습니다: '+e.message;$('loadDetail').textContent='웹 서버에서 게임을 열고 다시 시도하세요.';$('retry').hidden=false;$('bar').style.width='0%'}}
boot();
