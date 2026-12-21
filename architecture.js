'use strict';
// Original architectural meshes: real depth and individually designed silhouettes.
// Photo reference informs proportions; no street-view image pixels are used.
const ARCH_SIGNS=[];
const SPECIAL=new Set([1794,1910,1173,1139,131,1081,300,299,84,309,77,1679,1678,1180,1219]);
const MAT={brick:7,tile:8,glass:9,asphalt:10,pavers:11,stone:12,metal:13,mark:14};
const C=detailColor;
const neutral=C('#dedcce'),aluminum=C('#a2b0b3'),black=C('#22282e'),glassBlue=C('#34829f'),glassGreen=C('#619a9c');
function archEdge(m,b,a,c,y,side,area){
 const dx=c[0]-a[0],dz=c[1]-a[1],L=Math.hypot(dx,dz);if(L<.3)return null;
 const sign=area>=0?1:-1,ux=dx/L,uz=dz/L,nx=uz*sign,nz=-ux*sign,mid=[(a[0]+c[0])/2,(a[1]+c[1])/2];
 const face=(color,f=1)=>color.map(v=>clamp(v*side*f,0,1));
 const P=(u,v,o=0)=>[a[0]+ux*u+nx*o,y+v,a[1]+uz*u+nz*o];
 const Q=(lo,hi,bottom,top,color,mat=0,o=.025)=>{if(hi-lo<.015||top-bottom<.015)return; m.quad(P(lo,bottom,o),P(hi,bottom,o),P(hi,top,o),P(lo,top,o),face(color),mat,[[lo,bottom],[hi,bottom],[hi,top],[lo,top]])};
 // Projected slab, pilaster, or sign box with side reveals and a sunlit top.
 const B=(lo,hi,bot,top,front,color,mat=0,back=.025)=>{
  if(hi-lo<.04||top-bot<.02)return;
  Q(lo,hi,bot,top,color,mat,front);
  m.quad(P(lo,bot,back),P(lo,bot,front),P(lo,top,front),P(lo,top,back),face(color,.73));
  m.quad(P(hi,bot,front),P(hi,bot,back),P(hi,top,back),P(hi,top,front),face(color,.81));
  m.quad(P(lo,top,back),P(lo,top,front),P(hi,top,front),P(hi,top,back),face(color,1.09));
  m.quad(P(lo,bot,front),P(lo,bot,back),P(hi,bot,back),P(hi,bot,front),face(color,.57))
 };
 const W=(lo,hi,bot,top,color=glassBlue,depth=.04,frame=aluminum)=>{
  Q(lo-.065,hi+.065,bot-.065,top+.065,black,0,depth);
  Q(lo,hi,bot,top,color,MAT.glass,depth+.015);
  const n=Math.max(1,Math.ceil((hi-lo)/1.45));
  for(let i=0;i<=n;i++){const u=mix(lo,hi,i/n);B(u-.026,u+.026,bot,top,depth+.085,frame,0,depth+.018)}
  B(lo,hi,bot-.045,bot+.02,depth+.11,frame,0,depth);
  B(lo,hi,top-.015,top+.045,depth+.10,frame,0,depth);
  if(top-bot>2.3)B(lo,hi,bot+(top-bot)*.32,bot+(top-bot)*.32+.035,depth+.07,frame,0,depth)
 };
 const A=(lo,hi,bot,top,color=glassGreen,depth=.055)=>{
  const center=(lo+hi)/2,rad=(hi-lo)/2,cy=top-Math.min(rad,1.45);
  Q(lo,hi,bot,cy,black,0,depth);
  Q(lo+.055,hi-.055,bot+.055,cy,color,MAT.glass,depth+.015);
  const steps=16;
  for(let k=0;k<steps;k++){
   const t=k*Math.PI/steps,t2=(k+1)*Math.PI/steps;
   const u1=center+Math.cos(t)*rad,v1=cy+Math.sin(t)*(top-cy),u2=center+Math.cos(t2)*rad,v2=cy+Math.sin(t2)*(top-cy);
   m.tri(P(center,cy,depth+.015),P(u1,v1,depth+.015),P(u2,v2,depth+.015),face(color),MAT.glass,[[center,cy],[u1,v1],[u2,v2]]);
   const ra=rad+.075,ry=top-cy+.075;
   m.quad(P(u1,v1,depth+.06),P(u2,v2,depth+.06),P(center+Math.cos(t2)*ra,cy+Math.sin(t2)*ry,depth+.06),P(center+Math.cos(t)*ra,cy+Math.sin(t)*ry,depth+.06),face(black));
  }
  const n=Math.max(2,Math.ceil((hi-lo)/1.3));for(let j=0;j<=n;j++){const u=mix(lo,hi,j/n),v=cy+(top-cy)*Math.sqrt(Math.max(0,1-((u-center)/rad)**2));B(u-.028,u+.028,bot,v,depth+.085,black,0,depth)}
  for(let v=bot+1.65;v<cy;v+=1.65)B(lo,hi,v-.025,v+.025,depth+.08,black,0,depth)
  B(lo,hi,cy-.035,cy+.035,depth+.08,black,0,depth)
 };
 const curve=(lo,hi,bot,top,bulge,color,segments=10,frame=aluminum)=>{
  // A convex glazed bay with separate reflective panes, floor bands and a curved cap.
  const p=(t,v,pad=0)=>P(mix(lo,hi,t),v,.08+bulge*Math.sin(Math.PI*t)+pad);
  for(let i=0;i<segments;i++){
   let t=i/segments,T=(i+1)/segments,u=mix(lo,hi,t),Uu=mix(lo,hi,T),f=.87+.18*Math.cos((t-.25)*Math.PI);
   m.quad(p(t,bot),p(T,bot),p(T,top),p(t,top),face(color,f),MAT.glass,[[u,bot],[Uu,bot],[Uu,top],[u,top]]);
   const t2=Math.min(T,t+.016);
   m.quad(p(t,bot,.035),p(t2,bot,.035),p(t2,top,.035),p(t,top,.035),face(frame));
   for(let v=bot;v<=top+.01;v+=(top-bot)/3)m.quad(p(t,v-.045,.06),p(T,v-.045,.06),p(T,v+.045,.06),p(t,v+.045,.06),face(frame));
   m.quad(P(u,top,.01),P(Uu,top,.01),p(T,top),p(t,top),face(frame));
   m.quad(P(u,bot,.01),p(t,bot),p(T,bot),P(Uu,bot,.01),face(frame,.65))
  }
 };
 const signboard=(lo,hi,bot,top,title,bg,fg='#fff4e1',depth=.23,align='center')=>{
  if(hi-lo<1.0||top-bot<.35)return;
  B(lo,hi,bot,top,depth,C(bg),MAT.metal,.02);
  ARCH_SIGNS.push({name:title,bg,fg,align,custom:true,a:P(lo,bot,depth+.018),b:P(hi,bot,depth+.018),h:top-bot,flip:area>0})
 };
 const canopy=(lo,hi,bot,depth,color)=>{
  B(lo,hi,bot,bot+.18,depth,color,MAT.metal,.03);
  for(const u of [lo+.15,hi-.15])B(u-.04,u+.04,bot-.48,bot,.25,black,0,.04)
 };
 const plinth=(bot=.22)=>B(0,L,0,bot,.10,C('#999a8f'),MAT.stone);
 // Only the side facing a road gets a lit retail entrance and signs.
 const zone=surveyZoneAt(...mid,150);
 let toward=false,roadDist=99;
 if(zone){const vx=zone.p[0]-mid[0],vz=zone.p[1]-mid[1];toward=(vx*nx+vz*nz)>0}
 // Some side walls directly front a public street even if outside the intersection.
 for(const r of world.roads){if(!r.name||r.w<4)continue;for(let i=1;i<r.p.length;i++){
  const q=segClosest(mid[0],mid[1],r.p[i-1],r.p[i]);if((q[0]-mid[0])*nx+(q[1]-mid[1])*nz>0)roadDist=Math.min(roadDist,Math.sqrt(q[2])-r.w/2)
 }}
 const front=toward&&roadDist<18,street=roadDist<7;
 return {L,P,Q,B,W,A,curve,signboard,canopy,plinth,front,street,face,mid,roadDist,nx,nz};
}
function addSpecialFacade(m,b,a,c,y,side,area){
 if(b.detail.style==='bando'){bandoFacade(m,b,a,c,y,side,area);return}
 const e=archEdge(m,b,a,c,y,side,area);if(!e)return;
 const {L,P,Q,B,W,A,curve,signboard,canopy,plinth,front,street,roadDist}=e,H=b.h,id=b.sourceId,wall=b.detail.wall;
 const metal=C('#bbbdb7'),cream=C('#e3dcc6'),red=C('#c51e28'),darkred=C('#8b332b');
 const strip=(lo,hi,bot,top,color,depth=.13)=>B(lo,hi,bot,top,depth,color,MAT.tile);
 const top=(color=cream)=>B(0,L,H-.30,H+.12,.16,color,MAT.stone);
 const shop=(lo,hi,bot,top,color=glassBlue)=>{
  let n=Math.max(1,Math.ceil((hi-lo)/2.7));for(let j=0;j<n;j++){let a=mix(lo,hi,j/n)+.08,b=mix(lo,hi,(j+1)/n)-.08;if(b-a<.3)continue;W(a,b,bot,top,color,.06,C('#5b6666'));Q(a+.1,b-.1,bot+.08,bot+.38,C('#bfc6c1'),MAT.glass,.095)}
 };
 const genericUpper=(bot,H,cols=3.0,frame=neutral)=>{
  const n=Math.max(1,Math.round(L/cols)),floors=Math.max(1,Math.round((H-bot)/3.2)),fh=(H-bot)/floors;
  for(let i=0;i<floors;i++)for(let j=0;j<n;j++){let lo=(j+.15)*L/n,hi=(j+.85)*L/n;W(lo,hi,bot+i*fh+.52,bot+(i+1)*fh-.5,glassBlue,.03,frame);B(lo-.07,hi+.07,bot+i*fh+.43,bot+i*fh+.53,.18,frame,MAT.stone)}
 };
 plinth();
 if(id===1794){
  // Northwest corner: sweeping blue curtain-wall, concrete wing, red shop surround.
  const glassFace=front||street;
  if(glassFace){
   Q(.06,L-.06,3.9,H-.22,C('#287b9e'),MAT.glass,.035);
   if(L>2.2){
    const n=Math.max(2,Math.round(L/1.65));for(let j=0;j<=n;j++){let u=L*j/n;B(u-.035,u+.035,3.88,H-.04,.08,C('#a6b6bc'),0)}
    for(let f=1;f<=3;f++){const v=3.9+(H-3.9)*f/3;B(0,L,v-.055,v+.055,.14,metal,MAT.metal)}
    if(L>8&&L<12)curve(.12,L-.12,4.0,H-.23,.30,C('#227da3'),10,metal)
   }
   B(0,L,2.8,4.03,.40,red,MAT.metal);shop(.06,L-.06,.24,2.76,C('#305a68'));
   for(let u=.15;u<L;u+=4.1)B(u-.13,u+.13,.2,2.83,.31,red,MAT.metal);
   if(front&&L>5)signboard(.22,L-.22,2.94,3.84,'부촌','#c51e28','#fff5dc',.425);
   B(0,L,H-.17,H+.10,.08,C('#c5d5d5'),MAT.metal);
  }else{Q(0,L,0,H,C('#d5d5cd'),MAT.tile);genericUpper(3.1,H);B(0,L,2.9,3.5,.13,C('#8e928e'),MAT.stone);top()}
 }else if(id===1910){
  // Northeast corner: pale tiled mass, tall arched windows and convex silver-blue corner bays.
  Q(0,L,0,H,cream,MAT.tile);
  if(front&&L<9&&L>3){const n=L>6?3:2;for(let j=0;j<n;j++){const lo=j*L/n+.04,hi=(j+1)*L/n-.04;curve(lo,hi,3.55,H-.75,.62,C('#68b2ba'),7,C('#97afb5'))}
    B(0,L,3.35,3.58,.3,cream,MAT.stone);B(0,L,H-.8,H-.62,.36,cream,MAT.stone);
  }else if(L>4){
   const n=Math.max(1,Math.round(L/6.7));for(let j=0;j<n;j++){let lo=(j+.15)*L/n,hi=(j+.85)*L/n;A(lo,hi,3.45,H-2.0,C('#48939c'));B(lo-.09,hi+.09,3.29,3.44,.20,cream,MAT.stone);W(lo,hi,H-1.48,H-.78,C('#306d82'),.04,black)}
  }else W(.22,L-.22,5.3,7.25,C('#39727f'),.045,black);
  shop(.18,L-.18,.25,2.78,C('#396c70'));canopy(.06,L-.06,2.85,.72,C('#395b43'));
  if(front&&L>4)signboard(.12,L-.12,3.08,3.72,L<9?'문구점':'착한막창','#e2e2db','#292d2c',.22);
  top(cream)
 }else if(id===1173){
  // Cafe corner: brick pilasters, projecting curved central bay and alternating deep recess bands.
  Q(0,L,0,H,C('#a69c95'),MAT.brick);
  if(front&&L<8.2&&L>2.2){
   const lo=.15,hi=L-.15;
   B(lo,hi,3.45,H-.55,.22,C('#aaa097'),MAT.brick);
   curve(lo+.20,hi-.20,4.1,H-3.35,.57,C('#297d97'),9,black);
   curve(lo+.27,hi-.27,H-2.95,H-.75,.40,C('#2b718e'),7,black);
   B(lo,hi,H-3.35,H-2.95,.50,C('#88746b'),MAT.brick);B(lo,hi,H-.56,H-.18,.4,C('#d0c9be'),MAT.stone)
  }else{
   const n=Math.max(1,Math.round(L/4.4)),w=L/n;for(let j=0;j<n;j++){
    B(j*w+.05,j*w+.38,3.35,H+.13,.25,C('#b1a59a'),MAT.brick);
    for(let k=0;k<3;k++){let v=3.95+k*(H-3.95)/3;W(j*w+.55,(j+1)*w-.65,v,v+1.77,C('#387797'),.035,black);B(j*w+.43,(j+1)*w-.51,v-.12,v-.02,.24,C('#9e8c82'),MAT.stone)}
   }
  }
  shop(.18,L-.18,.25,2.8,C('#455957'));B(0,L,2.86,3.73,.27,C('#735344'),MAT.brick);
  if(front&&L>3)signboard(.14,L-.14,2.94,3.63,'DAY DAY COFFEE','#674b40','#fff6ea',.30);top(C('#aaa49d'))
 }else if(id===1139){
  Q(0,L,0,H,C('#754538'),MAT.brick);B(0,L,H-.76,H+.20,.18,C('#7f4935'),MAT.brick);
  if(front||street){
   shop(.23,L-.23,.32,2.15,C('#486e74'));B(0,L,2.17,2.67,.25,C('#1b4787'),MAT.metal);
   if(front&&L>3){signboard(.12,L-.12,2.68,H-.35,'논산','#6c4032','#fff9ee',.25);signboard(.15,L-.15,2.18,2.66,'철물  건재  전기','#1c4482','#f3d15c',.27)}
   const shelves=Math.min(4,Math.max(1,Math.floor(L/2.4)));for(let j=0;j<shelves;j++){
    const u=(j+.5)*L/shelves;if(!front)continue;
    const color=[C('#c5d5d7'),C('#7da4a4'),C('#b78e8b'),C('#474f50')][j%4];
    for(let f=0;f<4;f++)ringStock(m,P(u,.08+f*.19,.53),.47,.34,.16,color);
   }
  }
 }else if(id===131){
  // Large yellow commercial building: almost blank facade and inset billboard surround.
  Q(0,L,0,H,C('#f7d51f'),MAT.stone);
  if(front&&L>12){
   const lo=L*.12,hi=L*.76,bot=3.5,topY=H-2.4;
   B(lo,hi,bot,topY,.13,C('#e4c127'),MAT.stone);
   B(lo-.13,lo+.06,bot-.09,topY+.12,.23,C('#ddc992'),MAT.metal);B(hi-.06,hi+.13,bot-.09,topY+.12,.23,C('#ddc992'),MAT.metal);
   B(lo,hi,bot-.10,bot+.09,.22,C('#ded8b7'),MAT.stone);B(lo,hi,topY-.04,topY+.11,.22,C('#ded8b7'),MAT.metal);
   for(let k=0;k<3;k++)W(L*.83,L*.89,3.1+k*3,4.8+k*3,C('#285d71'),.032,C('#9f9669'));
   B(0,L,.05,1.1,.08,C('#d5b628'),MAT.stone)
  }else{
   for(let j=0;j<Math.max(1,Math.floor(L/7));j++){let u=(j+.5)*L/Math.max(1,Math.floor(L/7));W(u-.4,u+.4,4.2,5.8,C('#2c6279'),.02);W(u-.4,u+.4,8.1,9.7,C('#2c6279'),.02)}
   if(L>12){B(L*.30,L*.72,2.8,3.1,.18,C('#c3b56d'));shop(L*.36,L*.70,.25,2.75)}
  }
  if(front&&L>10)B(L*.91,L*.995,5.8,H-.2,.4,C('#b72c2e'),MAT.metal);
  top(C('#e6c221'))
 }else if(id===1081){
  Q(0,L,0,H,C('#d0bb9c'),MAT.tile);B(0,L,H-.48,H+.10,.12,cream,MAT.stone);
  if(front||street){W(.5,L-.5,4.3,H-1.2,C('#2a7ca4'),.055,C('#b0c9cb'));shop(.40,L-.40,.30,2.8,C('#3a809a'));canopy(.2,L-.2,3.0,.9,C('#2a83af'));
   if(L>4)signboard(.35,L-.35,H-1.28,H-.49,'Sh  수협','#d6c6aa','#107db4',.18)}
 }else if(id===300||id===309){
  Q(0,L,0,H,id===300?C('#dbe0df'):C('#d1cfc8'),MAT.stone);
  if(front||street){shop(.12,L-.12,.24,2.65,C('#4a5d65'));B(0,L,2.75,H-.18,.24,id===300?black:C('#514f43'),MAT.metal);
   if(L>3)signboard(.18,L-.18,2.9,H-.25,id===300?'PING':'통신 매장',id===300?'#23292e':'#514f43','#f6f3e6',.27)}
  top(C('#c8ccca'))
 }else if(id===299){
  Q(0,L,0,H,C('#e2dfd3'),MAT.tile);genericUpper(2.7,H,3.2,cream);
  for(let j=0;j<Math.round(L/5);j++)B((j+.95)*L/Math.round(L/5)-.22,(j+.95)*L/Math.round(L/5)+.18,3.1,H+.2,.24,C('#a9b4b5'),MAT.tile);
  shop(.2,L-.2,.3,2.65);top();
 }else if(id===84){
  Q(0,L,0,H,C('#bfc6c1'),MAT.metal);B(0,L,H-.35,H+.12,.19,red,MAT.metal);B(0,L,.02,.25,.14,C('#92988f'),MAT.stone);
  if(front||street){shop(.3,L-.3,.32,2.65,C('#4f6566'));if(L>6)signboard(L*.18,L*.82,3.1,4.4,'탑마트','#e6e8df','#be3532',.35);if(L>5){const n=Math.max(1,Math.floor(L/5));for(let j=0;j<n;j++)W((j+.25)*L/n,(j+.75)*L/n,4.6,H-.7,C('#8cabae'),.04,cream)}} 
 }else if(id===77){
  // School frontage: retained base, salmon-coloured structural piers, white projecting window surrounds.
  const base=4.2;
  Q(0,L,0,base,C('#d8d6ce'),MAT.stone);
  B(0,L,base-.1,base+.12,.28,C('#c8c8bb'),MAT.stone);
  if(L>6){
   const n=Math.max(1,Math.round(L/4)),w=L/n,levels=4,fh=(H-base)/levels;
   for(let j=0;j<n;j++){
    const lo=j*w+.11,hi=(j+1)*w-.11;
    B(lo,lo+.35,base+.03,H-.04,.21,C('#c88f78'),MAT.tile);
    for(let k=0;k<levels;k++){
     const bot=base+k*fh+.43,tp=base+(k+1)*fh-.40;
     B(lo+.45,hi,bot-.11,tp+.15,.16,C('#e9e4d5'),MAT.stone);
     W(lo+.57,hi-.13,bot,tp,C('#7b9ba5'),.19,C('#c9d3cf'));
     B(lo+.49,hi-.04,bot-.05,bot+.03,.31,cream,MAT.stone);
    }
    if(j%3===1)B(lo-.12,hi+.1,H-2.55,H+.35,.66,C('#e2d7bd'),MAT.stone);
    if(front){const hue=[C('#cc4d43'),C('#e3ae3e'),C('#3686a2'),C('#8eaa72')][j%4];Q(lo,hi,.28,.62,hue,MAT.tile,.07)}
   }
   if(front&&L>12){const n=Math.max(1,Math.floor(L/5));for(let j=0;j<n;j++)W((j+.22)*L/n,(j+.77)*L/n,.9,2.95,C('#41656f'),.07,C('#8ba5b0'))}
  }
  top(C('#e2d9c5'))
 }else if(id===1679||id===1678){
  Q(0,L,0,H,C('#ecece4'),MAT.stone);shop(.15,L-.15,.25,2.50,C('#729295'));B(0,L,2.53,3.12,.28,id===1679?C('#dd563b'):C('#4586ad'),MAT.metal);
  if(front&&L>3)signboard(.13,L-.13,2.59,3.09,id===1679?'라면클럽':'케이크',id===1679?'#dc5036':'#4385b1','#fff6e9',.31);
  if(id===1679&&L>2.5){const n=Math.max(1,Math.round(L/2.6));for(let j=0;j<n;j++)A((j+.12)*L/n,(j+.88)*L/n,3.44,H-.68,C('#379fbd'))}
  else canopy(.1,L-.1,2.5,.8,C('#4586ad'));top(C('#e4e7df'))
 }else if(id===1180){
  Q(0,L,0,H,C('#c6c2b8'),MAT.tile);genericUpper(3.1,H,3.4);
  shop(.12,L-.12,.25,2.72,C('#4d7781'));B(0,L,2.8,3.40,.22,black,MAT.metal);if(front&&L>3)signboard(.12,L-.12,2.87,3.36,'옥포떡집','#e7e3d7','#b94139',.27);top(C('#cac7b8'))
 }else{
  Q(0,L,0,H,C('#d9d9d4'),MAT.metal);shop(.12,L-.12,.26,2.53,C('#507b80'));if(front&&L>3)signboard(.17,L-.17,2.6,3.12,'생활 상점','#eee7d6','#66685d',.22);top(C('#d6d7d0'))
 }
}
function ringStock(m,p,outer,inner,h,col){
 const [x,y,z]=p;for(let j=0;j<12;j++){const a=j*Math.PI/6,b=(j+1)*Math.PI/6,pt=(r,t,H)=>[x+Math.cos(t)*r,y+H,z+Math.sin(t)*r];m.quad(pt(outer,a,0),pt(outer,b,0),pt(outer,b,h),pt(outer,a,h),col.map(v=>v*.88));m.quad(pt(outer,a,h),pt(outer,b,h),pt(inner,b,h),pt(inner,a,h),col);m.quad(pt(inner,a,0),pt(inner,b,0),pt(inner,b,h),pt(inner,a,h),col.map(v=>v*.64))}
}
function detailsRoof(m,b,y){
 if(!SPECIAL.has(b.sourceId))return;
 const p=b.p,center=p.reduce((s,v)=>[s[0]+v[0]/p.length,s[1]+v[1]/p.length],[0,0]),h=y+b.h;
 if(b.h>8&&inside(...center,p)){
  box(m,center[0],h,center[1],2.8,1.55,2.6,C('#b5b6af'));
  if(b.sourceId!==77)box(m,center[0]+.2,h+1.55,center[1],1.1,.18,1.8,C('#777e7d'));
 }
}
function realisticTree(m,x,z,t){
 const y=height(x,z),h=3.1+t*2.6,rad=1.15+t*.48;
 const bark=C('#756752'),green=C('#648337');
 box(m,x,y,z,.19,h*.60,.19,bark);
 const clusters=[[-.45,.27,.1,1.0],[.47,.30,.0,.9],[0,.56,0,1.05],[.03,.31,.53,.83],[-.08,.33,-.5,.9]];
 for(let k=0;k<clusters.length;k++){
  let [dx,dy,dz,f]=clusters[k],cx=x+dx*rad,cz=z+dz*rad,cy=y+h*(.45+dy*.72),RX=rad*f,RY=h*.24*f;
  const layers=[[-.78,.28],[-.40,.85],[.20,1],[.62,.65],[.92,.10]];
  const point=(i,j)=>{let a=j*Math.PI/4,[v,r]=layers[i],r2=r*(.9+.19*seed(k*7+i,j+k));return [cx+Math.cos(a)*RX*r2,cy+v*RY,cz+Math.sin(a)*RX*r2]};
  for(let i=0;i<layers.length-1;i++)for(let j=0;j<8;j++){let f=.80+.30*seed(k*4+i,j),color=green.map(v=>v*f);m.quad(point(i,j),point(i,j+1),point(i+1,j+1),point(i+1,j),color,0)}
 }
}
function addStreetDetails(m){
 // Simplified, non-operational visual street furniture, junction signs and overhead cables.
 for(const s of SURVEY_ZONES){
  if(![4,5,6].includes(SURVEY_ZONES.indexOf(s)))continue;
  const [x,z]=s.p,arms=[];
  for(const r of world.roads){if(!r.name||r.w<4)continue;for(let i=1;i<r.p.length;i++){const a=r.p[i-1],b=r.p[i],q=segClosest(x,z,a,b);if(q[2]>3.5**2)continue;for(const v of [a,b]){let dx=v[0]-q[0],dz=v[1]-q[1],l=Math.hypot(dx,dz);if(l<9)continue;let ux=dx/l,uz=dz/l;if(arms.some(t=>t.ux*ux+t.uz*uz>.90))continue;arms.push({ux,uz,w:r.w,q})}}}
  for(const a of arms){
   const {ux,uz,w,q}=a,nx=-uz,nz=ux,px=q[0]+ux*7+nx*(w/2+1.45),pz=q[1]+uz*7+nz*(w/2+1.45);if(blocked(px,pz))continue;
   const gy=height(px,pz),steel=C('#979b99');box(m,px,gy,pz,.16,5.45,.16,steel);
   const pt=(u,v,offset=0)=>[px-nx*u+ux*offset,gy+v,pz-nz*u+uz*offset];
   const beam=(u0,u1,bot,top,col)=>{m.quad(pt(u0,bot),pt(u1,bot),pt(u1,top),pt(u0,top),col);m.quad(pt(u0,bot,.13),pt(u1,bot,.13),pt(u1,top,.13),pt(u0,top,.13),col)};
   beam(0,w*.79,5.13,5.28,steel);
   const l=w*.46,r=l+1.58,b=4.76,T=5.20;beam(l,r,b,T,black);
   for(let j=0;j<3;j++){const center=l+.26+j*.50,clr=j===2?C('#36c38b'):C('#272c2e');for(let k=0;k<16;k++){let a=k*Math.PI/8,a2=(k+1)*Math.PI/8;m.tri(pt(center,(b+T)/2,.145),pt(center+.15*Math.cos(a),(b+T)/2+.15*Math.sin(a),.145),pt(center+.15*Math.cos(a2),(b+T)/2+.15*Math.sin(a2),.145),clr)}}
  }
 }
}
// The old map still describes this site as construction. Buildings are an
// approximate outdoor skyline reconstruction (four towers, up to 20 floors).
function addBandoComplex(){
 const center=toXZ([128.68899,34.88877]);
 uboraCenter=center;
 // Fictional driveway inside the existing parcel. Keep the mapped street intact.
 world.roads.push({type:'service',name:'',w:7,p:[-47,0,35].map(x=>[center[0]+x,center[1]])});
 world.roads.push({type:'service',name:'',w:8,p:[-63,-48,-30,-8,0].map(z=>[center[0],center[1]+z])});
 const towers=[[-61,-25,20,101],[-17,17,20,102],[29,-17,19,103],[59,19,19,104]];
 for(const [x,z,f,n] of towers){
  const cx=center[0]+x,cz=center[1]+z;
  const w=30,d=15,theta=-.32,cs=Math.cos(theta),sn=Math.sin(theta);
  const shape=[[-w/2,-d/2],[-4,-d/2],[-4,-d/2-2],[4,-d/2-2],[4,-d/2],[w/2,-d/2],[w/2,d/2],[5,d/2],[5,d/2+1.5],[-5,d/2+1.5],[-5,d/2],[-w/2,d/2]];
  const p=shape.map(([u,v])=>[cx+u*cs-v*sn,cz+u*sn+v*cs]);
  const b={p,h:f*3.05,type:'apartments',name:'거제반도유보라 아파트 '+n+'동',sourceId:3000+n,detail:{style:'bando',wall:C('#dedfd9'),accent:C('#4c5559'),ground:Math.max(...p.map(v=>height(...v))),sign:'거제반도유보라 '+n}};
  world.buildings.push(b);SPECIAL.add(b.sourceId);
 }
}
function bandoFacade(m,b,a,c,y,side,area){
 const edge=archEdge(m,b,a,c,y,side,area);if(!edge)return;
 const {L,Q,B,signboard}=edge,H=b.h,num=b.sourceId-3000;
 const ivory=C('#e9e4d7'),slate=C('#46555c'),sand=C('#bbb09a'),bronze=C('#a48056');
 const core=L>7&&L<10.5,end=L>14;
 Q(0,L,0,H,core?slate:ivory,0);
 B(0,L,-.15,3,.12,slate,MAT.stone);
 B(0,L,H-.34,H+.58,.26,slate,MAT.metal);
 if(L<3)return;
 if(end||core){
  const u=L/2;
  B(u-2.1,u+2.1,3,H,.17,core?C('#35464e'):sand,MAT.stone);
  for(const i of [-1,1])B(u+i*2.12-.06,u+i*2.12+.06,3,H,.23,bronze);
  for(let j=1;j<Math.round(H/3.05)-4;j++){
   const v=j*3.05;
   Q(u-1.53,u+1.53,v+.5,v+2.3,black,0,.19);
   for(const i of [-1,1])Q(u+i*.75-.68,u+i*.75+.68,v+.59,v+2.19,glassGreen,MAT.glass,.20);
  }
  signboard(u-2,u+2,H-6,H-3.5,String(num),'#33434a','#fff5dc',.26);
  signboard(u-2,u+2,H-3.4,H-2.2,'UBORA','#33434a','#ddbb8e',.26);
  if(core){
   Q(u-1.58,u+1.58,0,2.55,black,0,.16);
   for(const i of [-1,1])Q(u+i*.71-.68,u+i*.71+.68,.06,2.42,glassBlue,MAT.glass,.18);
   B(u-2,u+2,2.54,2.76,1.5,sand,MAT.metal);
   signboard(u-.97,u+.97,2.8,3.49,num+'동','#273941','#fff6e5',.22);
  }
  if(core)return;
 }
 const bays=end?[[.6,4.3],[L-4.3,L-.6]]:Array.from({length:3},(_,j)=>[j*L/3+.18,(j+1)*L/3-.18]);
 for(const [lo,hi] of bays){
  B(lo-.13,lo+.01,3,H,.29,sand,MAT.stone);
  for(let j=1;j<Math.round(H/3.05);j++){
   const v=j*3.05,w=hi-lo,t=(lo+hi)/2;
   Q(lo,hi,v+.36,v+2.81,black,0,.06);
   const tint=['#70909a','#55747d','#9aaead','#5f7884','#90a2a0'][(j*7+Math.round(lo*5)+num)%5];
   Q(lo+.08,hi-.08,v+.44,v+2.72,C(tint),MAT.glass,.08);
   for(const x of [t-w*.22,t+w*.22])Q(x-.035,x+.035,v+.42,v+2.75,ivory,0,.11);
   Q(lo,hi,v+1.04,v+1.10,ivory,0,.12);
   Q(lo,hi,v+.29,v+.45,slate,0,.135);
   if(j%3===0)B(lo,hi,v+.12,v+.30,.32,ivory,MAT.stone);
  }
 }
}
let uboraCenter;
const entranceSolids=[];
function uboraObstacle(x,z){
 if(!uboraCenter)return false;
 x-=uboraCenter[0];z-=uboraCenter[1];
 if(Math.abs(x)>48||Math.abs(z)>65)return false;
 return entranceSolids.some(([a,b,w,d])=>Math.abs(x-a)<w/2+.38&&Math.abs(z-b)<d/2+.38);
}
function addUboraEntrance(m){
 const [X,Z]=uboraCenter,gate=-44;
 entranceSolids.length=0;
 const ground=(x,z)=>height(X+x,Z+z),laneEnd=-4;
 function block(x,y,z,w,h,d,color,solid=false){
  box(m,X+x,y,Z+z,w,h,d,C(color));
  if(solid)entranceSolids.push([x,z,w,d]);
 }
 const stone='#b8ae98',metal='#35434a',brass='#c89c60';
 const label=(name,x,z,y,w,h,bg,fg)=>ARCH_SIGNS.unshift({name,custom:true,flip:true,bg,fg,
  a:[X+x-w/2,y,Z+z],b:[X+x+w/2,y,Z+z],h});
 const lintel=Math.max(...[-6,0,6].map(x=>ground(x,gate)))+5.3;
 block(0,lintel,gate,16,1.38,2.65,metal);
 block(0,lintel+1.38,gate,16.4,.18,2.9,stone);
 block(0,lintel+.08,gate,16.1,.065,2.75,brass);
 label('거제 반도유보라',0,gate-1.36,lintel+.26,6.7,.94,'#303d43','#fff1cf');
 for(const s of [-1,1]){
  const x=s*6.1,y=ground(x,gate)-.6;
  block(x,y,gate,1.34,lintel-y,2.1,stone,true);
  block(x,y,gate-1.08,.67,lintel-y,.12,metal);
  for(const k of [-1,1])block(x+k*.38,y,gate-1.1,.07,lintel-y,.12,brass);
  for(let i=0;i<10;i++){
   const u=s*(8.3+i*3),v=ground(u,gate);
   block(u,v-.52,gate,3.02,1.5,.58,stone,true);
   block(u,v+.98,gate,3.04,.13,.73,metal);
   if(i%2===0)realisticTree(m,X+u,Z+gate+2.5,(i+1)/11);
   for(let j=0;j<6;j++)block(u-1.25+j*.5,v+1.1,gate,.06,.72,.06,metal);
   block(u,v+1.82,gate,3,.055,.08,metal);
  }
  for(const z of [-55,-49,-38,-30,-22,-14]){
   const u=5.25*s,v=ground(u,z);
   block(u,v-.18,z,.18,1.21,.18,metal,true);
   block(u,v+.8,z,.2,.13,.2,'#ffe2a3');
   if(z>-44)realisticTree(m,X+7.6*s,Z+z,.56);
  }
 }
 // Low stepped hedges and warm street lighting at the driveway.
 for(const side of [-1,1]){
  for(let j=0;j<28;j++){
   const x=side*(8+j*1.03),z=-45.18;
   block(x,ground(x,z)-.13,z,1.09,.78+.10*Math.cos(j*7),1.02,j%3?'#567046':'#667c48');
  }
  for(let j=0;j<3;j++){
   const x=side*(j===0?18:9),z=-54+j*21,y=ground(x,z);
   block(x,y,z,.16,5.15,.16,metal,true);
   block(x-.65*side,y+5.06,z,1.42,.12,.16,metal);
   block(x-1.38*side,y+4.96,z,.85,.18,.44,metal);
   block(x-1.38*side,y+4.91,z,.75,.06,.38,'#fff3ca');
  }
 }
 // Guard booth and a separate illuminated name wall beside the lane.
 const by=ground(-7.4,-37);
 block(-7.4,by-.55,-37,4,3.48,4.8,stone,true);
 block(-7.4,by+1,-37,4.06,1.54,4.87,'#426474');
 for(const z of [-39.37,-38,-36,-34.63])block(-7.4,by+.97,z,4.14,1.62,.1,metal);
 block(-7.4,by+2.86,-37,4.7,.32,5.5,metal);
 const h=ground(12,-49);
 block(12,h-.6,-49,10,2.65,1,metal,true);
 block(12,h+2.05,-49,10.3,.15,1.2,stone);
 label('U B O R A',12,-49.52,h+.67,6.6,1.06,'#303d43','#efd9b6');
 function paint(l,r,a,b,color){
  const pt=(x,z)=>[X+x,ground(x,z)+.31,Z+z];
  m.quad(pt(l,a),pt(r,a),pt(r,b),pt(l,b),C(color),MAT.mark);
 }
 for(let j=0;j<10;j++)paint(j*.81-3.95,j*.81-3.49,-58,-55.4,'#ede9dd');
 for(let z=-53;z<laneEnd;z+=2)paint(-.055,.055,z,z+1.97,'#e4b656');
 for(const s of [-1,1])for(let z=-54;z<laneEnd;z+=2)paint(s*3.72-.06,s*3.72+.06,z,z+1.98,'#ebe6d5');
}

// Grade the coarse terrain samples under the fictional podium. Editing samples
// keeps ground triangles and the road/physics height interpolation identical.
function gradeUboraParcel(){
 const [X,Z]=toXZ([128.68899,34.88877]),{width:w,height:h,values:v}=dem;
 const datum=height(X,Z-63);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const x=mix(bounds.x0,bounds.x1,i/(w-1))-X,z=mix(bounds.z0,bounds.z1,j/(h-1))-Z;
  const weight=clamp(1-Math.max(0,Math.abs(x)-93,-z-65,z-47)/68,0,1);
  if(weight>0)v[j*w+i]=mix(v[j*w+i],datum+clamp(z+63,0,90)*.053,weight);
 }
}
