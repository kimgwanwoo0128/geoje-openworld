'use strict';
// Local 32-byte .splat records. Positions, standard deviations, RGBA, packed WXYZ.
window.okpoScan=(()=>{
 const panel=document.querySelector('.settings');
 panel.style.cssText='max-height:84dvh;overflow:auto;touch-action:pan-y';
 const ui=document.createElement('details');
 ui.style.cssText='padding:14px;background:#0c2228;border-radius:14px;margin:12px 0';
 ui.innerHTML=`<summary style="cursor:pointer;color:#7ce7cb">3D 스캔 배치 · 실험실</summary>
 <p>현재 바라보는 방향에 배치합니다. 충돌은 기존 지도 기준입니다. 새로고침하면 사라집니다.</p>
 <button id="example">버스 정류장 예시 보기</button>
 <label>내 스캔 열기<input type="file" id="scanFile"></label>
 <p id="scanInfo" role="status">.splat 전용 · 최대 64 MiB · 기기 내 처리</p>
 <div id="adjust" hidden></div>`;
 panel.querySelector('h2').after(ui);
 const controls=[['distance','앞뒤 거리 (m)',-50,80,.25,7],['side','좌우 이동 (m)',-50,50,.25,0],['lift','높이 (m)',-20,20,.1,0],['angle','회전 (°)',-180,180,1,0],['size','배율',.05,5,.05,1]];
 $('adjust').innerHTML=controls.map(([id,label,min,max,step,v])=>`<label>${label}<input id="sc-${id}" type="range" min="${min}" max="${max}" step="${step}" value="${v}"><output>${v}</output></label>`).join('')+
 '<label>상하 반전<input type="checkbox" id="invert"></label><button id="anchor">현재 시점 기준으로 다시 배치</button><button id="removeScan">스캔 제거</button>';
 let p,buffer,src,sorted,order,depth,origin,model,previous,token=0;
 const info=$('scanInfo');
 function setup(){
  const program=gl.createProgram();
  gl.attachShader(program,shader(gl.VERTEX_SHADER,`
   attribute vec3 pos,sd;
   attribute vec4 rgba,q;
   uniform mat4 m;
   uniform vec2 screen;
   uniform float limit;
   varying vec4 col;
   varying vec3 inv;
   vec3 rot(vec3 v){return v+2.*cross(q.yzw,cross(q.yzw,v)+q.x*v);}
   vec2 projectAxis(vec3 axis,vec4 c){
    vec4 d=m*vec4(rot(axis),0.);
    return (d.xy-c.xy*d.w/c.w)*screen*.5/c.w;
   }
   void main(){
    vec4 c=m*vec4(pos,1.);
    gl_Position=c; col=rgba;
    if(c.w<.15){gl_PointSize=1.;inv=vec3(1.);col.a=0.;return;}
    vec2 a=projectAxis(vec3(sd.x,0.,0.),c);
    vec2 b=projectAxis(vec3(0.,sd.y,0.),c);
    vec2 d=projectAxis(vec3(0.,0.,sd.z),c);
    vec3 x=vec3(a.x,b.x,d.x),y=vec3(a.y,b.y,d.y);
    float A=dot(x,x)+.3,B=dot(x,y),C=dot(y,y)+.3;
    float s=min(limit,ceil(6.*sqrt(max(A,C))));
    gl_PointSize=s;
    inv=vec3(C,-2.*B,A)*s*s/max(A*C-B*B,.001);
   }`));
  gl.attachShader(program,shader(gl.FRAGMENT_SHADER,`
   precision highp float;
   varying vec4 col;
   varying vec3 inv;
   void main(){
    vec2 t=(gl_PointCoord-.5)*vec2(1.,-1.);
    float r=dot(inv,vec3(t.x*t.x,t.x*t.y,t.y*t.y));
    if(r>9.)discard;
    gl_FragColor=vec4(col.rgb,col.a*exp(-.5*r));
   }`));
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  buffer=gl.createBuffer();
  p={program,attrs:['pos','sd','rgba','q'].map(k=>gl.getAttribLocation(program,k)),
    max:gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1]};
  for(const k of ['m','screen','limit'])p[k]=gl.getUniformLocation(program,k);
 }
 function place(){
  if(!src)return;
  const [dist,side,lift,angle,size]=controls.map(([id])=>{
   const el=$('sc-'+id);el.nextElementSibling.value=el.value;return +el.value;
  });
  const [x,y,z,a]=origin,s=Math.sin(a),c=Math.cos(a),r=angle*Math.PI/180-a;
  const u=size*Math.cos(r),v=size*Math.sin(r);
  model=new Float32Array([u,0,-v,0,0,$('invert').checked?-size:size,0,0,v,0,u,0,x+dist*s+side*c,y+lift,z-dist*c+side*s,1]);
  previous=null;
 }
 function anchor(){origin=[player.x,player.y,player.z,yaw];place()}
 function install(data,name){
  if(!p)setup();
  const n=data.length/14;
  src=data;sorted=new Float32Array(data.length);depth=new Float32Array(n);
  order=Uint32Array.from({length:n},(_,i)=>i);
  for(const [id,,,,v] of controls)$('sc-'+id).value=v;
  $('invert').checked=false;anchor();$('adjust').hidden=false;
  info.textContent=name+' · '+n.toLocaleString()+'개 표시 · 계속 탐험을 누르세요';
 }
 function draw(vp){
  if(!src)return;
  const m=mul(vp,model);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
  // Clip W is camera depth. Translation adds the same offset to every point.
  if(!previous||[3,7,11].some(i=>Math.abs(previous[i]-m[i])>.033*+$('sc-size').value)){
   for(let i=0,j=0;i<depth.length;i++,j+=14)depth[i]=m[3]*src[j]+m[7]*src[j+1]+m[11]*src[j+2];
   order.sort((a,b)=>depth[b]-depth[a]);
   let j=0;
   for(const i of order)for(let k=0;k<14;k++)sorted[j++]=src[i*14+k];
   gl.bufferData(gl.ARRAY_BUFFER,sorted,gl.DYNAMIC_DRAW);previous=m;
  }
  gl.useProgram(p.program);
  gl.uniformMatrix4fv(p.m,false,m);gl.uniform2f(p.screen,canvas.width,canvas.height);gl.uniform1f(p.limit,p.max);
  p.attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i<2?3:4,gl.FLOAT,false,56,[0,12,24,40][i])});
  gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.depthMask(false);gl.drawArrays(gl.POINTS,0,order.length);gl.depthMask(true);gl.disable(gl.BLEND);
  for(const a of p.attrs)gl.disableVertexAttribArray(a);
  gl.useProgram(prog);
 }
 $('adjust').oninput=place;$('anchor').onclick=anchor;
 $('removeScan').onclick=()=>{
  token++;src=sorted=order=depth=null;
  gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,0,gl.DYNAMIC_DRAW);
  $('adjust').hidden=true;info.textContent='제거 완료';
 };
 $('scanFile').onchange=async e=>{
  const f=e.target.files[0];if(!f)return;
  e.target.value='';const id=++token;
  try{
   if(!/\.splat$/i.test(f.name)||!f.size||f.size%32||f.size>67108864)throw Error('32바이트 레코드 .splat 파일만 지원합니다 (최대 64 MiB).');
   const buf=await f.arrayBuffer();if(id!==token)return;
   const bytes=new Uint8Array(buf),view=new DataView(buf),n=f.size/32,count=Math.min(n,60000);
   const data=new Float32Array(count*14);
   for(let i=0;i<count;i++){
    const j=Math.floor(i*n/count)*32,k=i*14;
    for(let a=0;a<6;a++){
     const val=view.getFloat32(j+a*4,true);
     if(!Number.isFinite(val)||Math.abs(val)>1e5||(a>=3&&val<=0))throw Error('위치 또는 크기 데이터 오류');
     data[k+a]=val;
    }
    let norm=0;
    for(let a=0;a<4;a++){
     data[k+6+a]=bytes[j+24+a]/255;
     const val=bytes[j+28+a]-128;data[k+10+a]=val;norm+=val*val;
    }
    if(!norm)throw Error('회전 데이터 오류');
    for(let a=0;a<4;a++)data[k+10+a]/=Math.sqrt(norm);
   }
   install(data,f.name+' (전체 '+n.toLocaleString()+'개)');
  }catch(err){info.textContent=err.message}
 };
 $('example').onclick=()=>{
  token++;
  try{
   const arr=[];
   function bar(x,y,z,w,h,d,r,g,b,opacity=1){
    const nx=Math.ceil(w/.06),ny=Math.ceil(h/.06),nz=Math.ceil(d/.06);
    for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)for(let k=0;k<nz;k++){
     arr.push(x+w*((i+.5)/nx-.5),y+h*((j+.5)/ny-.5),z+d*((k+.5)/nz-.5),
      .039,.039,.039,r,g,b,opacity,1,0,0,0);
    }
   }
   for(const x of [-1.8,0,1.8])bar(x,1.25,-.55,.09,2.5,.09,.12,.22,.28);
   bar(0,1.3,-.56,3.6,2.2,.04,.22,.66,.76,.12);
   bar(0,2.5,0,4,.1,1.55,.06,.29,.36);
   bar(0,2.43,.76,4,.17,.06,.04,.72,.65);
   for(const x of [-1.3,.4])bar(x,.21,0,.09,.42,.38,.16,.23,.26);
   for(const z of [-.16,0,.16])bar(-.45,.46,z,2.35,.07,.11,.88,.48,.2);
   bar(1,1.48,-.46,.93,1.12,.04,.94,.95,.88);
   for(let i=0;i<6;i++)bar(1,1.85-i*.14,-.4,.68,.04,.035,.05,.32,.38);
   install(new Float32Array(arr),'합성 정류장 · 실제 스캔 아님');
  }catch(err){info.textContent=err.message}
 };
 return {draw};
})();
