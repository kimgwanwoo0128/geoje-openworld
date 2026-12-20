"""Extract a small prototype-area snapshot from Overture's public building PMTiles.
Building outlines are ODbL; map-source attribution in README and game.
This is a local data extract: the game does not use Overture's inspection tile service at runtime.
"""
import math,urllib.request,struct,gzip,json,pathlib,bisect,functools
ROOT=pathlib.Path(__file__).resolve().parent
BBOX=[34.8805,128.6735,34.9095,128.7105]
RELEASE='2026-12-16.0'
URL=f'https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/{RELEASE}/buildings.pmtiles'
def get(offset,length):
 req=urllib.request.Request(URL,headers={'Range':f'bytes={offset}-{offset+length-1}','User-Agent':'GeojeOpenWorldPrototype/0.4 educational data extract'})
 with urllib.request.urlopen(req,timeout=30) as r:
  if r.status!=206:raise RuntimeError(f'expected range response, got {r.status}')
  b=r.read()
 if len(b)!=length:raise RuntimeError('incomplete range')
 return b
h=get(0,127);assert h[:8]==b'PMTiles\x03'
ro,rl,mo,ml,lo,ll,to,tl,*_=struct.unpack('<11Q',h[8:96]);assert h[97]==2 and h[98]==2 and h[99]==1
Z=h[101];print('max zoom',Z,flush=True)
def vi(b,i):
 n=0;s=0
 while i<len(b):
  c=b[i];i+=1;n|=(c&127)<<s
  if c<128:return n,i
  s+=7
 raise ValueError('invalid varint')
def varints(b):
 i=0
 while i<len(b):
  n,i=vi(b,i);yield n
def directory(data):
 it=iter(varints(gzip.decompress(data)));n=next(it);ids=[];v=0
 for _ in range(n):v+=next(it);ids.append(v)
 runs=[next(it) for _ in range(n)];lengths=[next(it) for _ in range(n)];offsets=[]
 for j in range(n):
  v=next(it);offsets.append(offsets[-1]+lengths[j-1] if v==0 and j else v-1)
 return ids,list(zip(runs,lengths,offsets))
root=directory(get(ro,rl))
@functools.lru_cache(maxsize=64)
def leaf(offset,length):return directory(get(lo+offset,length))
def tile_id(z,x,y):
 n=1<<z;d=(n*n-1)//3;s=n//2
 while s:
  rx=int(bool(x&s));ry=int(bool(y&s));d+=s*s*((3*rx)^ry)
  if ry==0:
   if rx==1:x=s-1-x;y=s-1-y
   x,y=y,x
  s//=2
 return d
def tile(z,x,y):
 tid=tile_id(z,x,y);ids,entries=root
 for _ in range(5):
  i=bisect.bisect_right(ids,tid)-1
  if i<0:return None
  run,length,off=entries[i]
  if run==0:ids,entries=leaf(off,length)
  elif tid<ids[i]+run:return gzip.decompress(get(to+off,length))
  else:return None
 return None
def fields(b):
 i=0
 while i<len(b):
  key,i=vi(b,i);field=key>>3;wire=key&7
  if wire==0:v,i=vi(b,i)
  elif wire==2:
   n,i=vi(b,i);v=b[i:i+n];i+=n
  elif wire==1:v=struct.unpack('<d',b[i:i+8])[0];i+=8
  elif wire==5:v=struct.unpack('<f',b[i:i+4])[0];i+=4
  else:raise ValueError('wire '+str(wire))
  yield field,v
def mv(v):
 f,a=next(fields(v));return a.decode('utf8','replace') if f==1 else a
def zig(i):return (i>>1)^(-(i&1))
def rings(data):
 x=y=0;i=0;out=[];p=[];nums=list(varints(data))
 while i<len(nums):
  c=nums[i];i+=1;cmd=c&7;n=c>>3
  if cmd in (1,2):
   for _ in range(n):
    x+=zig(nums[i]);y+=zig(nums[i+1]);i+=2
    if cmd==1 and p:out.append(p);p=[]
    p.append([x,y])
  elif cmd==7:
   if p and p[0]!=p[-1]:p.append(p[0])
   if p:out.append(p);p=[]
  else:break
 if p:out.append(p)
 return out
def signed(p):return sum(a[0]*b[1]-a[1]*b[0] for a,b in zip(p,p[1:]))/2
def to_ll(z,x,y,px,py,extent):
 n=1<<z;lon=(x+px/extent)/n*360-180;lat=math.degrees(math.atan(math.sinh(math.pi*(1-2*(y+py/extent)/n))))
 return [round(lon,7),round(lat,7)]
def xy(z,lon,lat):
 n=1<<z;return int((lon+180)/360*n),int((1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n)
s,w,n,e=BBOX
x0,y0=xy(Z,w,n);x1,y1=xy(Z,e,s)
features=[];layers=set();tag_names=set()
for x in range(x0,x1+1):
 for y in range(y0,y1+1):
  b=tile(Z,x,y)
  if not b:continue
  count=0
  for field,data in fields(b):
   if field!=3:continue
   layer=list(fields(data));name=next(v.decode() for f,v in layer if f==1);layers.add(name)
   if name not in ('building','buildings'):continue
   extent=next((v for f,v in layer if f==5),4096)
   keys=[v.decode() for f,v in layer if f==3];values=[mv(v) for f,v in layer if f==4];tag_names.update(keys)
   for f,v in layer:
    if f!=2:continue
    feat=dict(fields(v));typ=feat.get(3,0)
    if typ!=3 or 4 not in feat:continue
    tags=list(varints(feat.get(2,b'')));attrs={keys[tags[i]]:values[tags[i+1]] for i in range(0,len(tags)-1,2) if tags[i]<len(keys) and tags[i+1]<len(values)}
    r=rings(feat[4]);outer=[p for p in r if len(p)>=4 and signed(p)>0]
    if not outer:continue
    for k,p in enumerate(outer):
     cx=sum(v[0] for v in p[:-1])/(len(p)-1);cy=sum(v[1] for v in p[:-1])/(len(p)-1)
     # Keep only features whose centre lies inside the unbuffered tile.
     if not(0<=cx<extent and 0<=cy<extent):continue
     lon,lat=to_ll(Z,x,y,cx,cy,extent)
     if not(w<=lon<=e and s<=lat<=n):continue
     pts=[to_ll(Z,x,y,*v,extent) for v in p]
     ident=str(attrs.get('id',attrs.get('gers_id',feat.get(1,''))))+':'+str(k)
     height=attrs.get('height','');levels=attrs.get('num_floors','');sub=attrs.get('subtype',attrs.get('class','yes')) or 'yes'
     if not isinstance(height,(int,float,str)):height=''
     if not isinstance(levels,(int,float,str)):levels=''
     features.append((ident,pts,str(sub),str(height),str(levels)));count+=1
  print('tile',x,y,'candidate polygons',count,flush=True)
print('layers',layers,'tags',tag_names,'all candidates',len(features),flush=True)
# Match against existing OSM using a 50-m spatial index plus bounding and point-in-polygon.
LAT=34.895;LON=128.692;M=111195;MX=M*math.cos(math.radians(LAT));CELL=35
def local(p):return [(v[0]-LON)*MX for v in p],[(LAT-v[1])*M for v in p]
def geom(p):
 xs,zs=local(p);return list(zip(xs,zs)),(min(xs),min(zs),max(xs),max(zs)),(sum(xs[:-1])/max(1,len(xs)-1),sum(zs[:-1])/max(1,len(zs)-1))
def inside(x,z,p):
 c=False
 for a,b in zip(p,p[1:]+p[:1]):
  if (a[1]>z)!=(b[1]>z) and x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]:c=not c
 return c
def cells(b):
 for x in range(math.floor(b[0]/CELL),math.floor(b[2]/CELL)+1):
  for z in range(math.floor(b[1]/CELL),math.floor(b[3]/CELL)+1):yield x,z
grid={}
def add(g):
 for c in cells(g[1]):grid.setdefault(c,[]).append(g)
for p in (ROOT/'data').glob('okpo-*.json'):
 for r in json.loads(p.read_text()).get('buildings',[]):add(geom(r[0]))
def overlaps(g,h):
 p,b,c=g;q,d,f=h
 ix=max(0,min(b[2],d[2])-max(b[0],d[0]));iz=max(0,min(b[3],d[3])-max(b[1],d[1]))
 if ix*iz<.2:return False
 a1=(b[2]-b[0])*(b[3]-b[1]);a2=(d[2]-d[0])*(d[3]-d[1]);ratio=ix*iz/max(1,min(a1,a2))
 return (ratio>.22 and (inside(*c,q) or inside(*f,p))) or ratio>.70
out=[];ids=set();duplicates=0
for ident,p,typ,h,l in sorted(features,key=lambda r:abs(signed(r[1])),reverse=True):
 g=geom(p);b=g[1]
 if (b[2]-b[0])*(b[3]-b[1])<3:continue
 if ident and ident!=':0' and ident in ids:continue
 if any(overlaps(g,o) for cell in cells(b) for o in grid.get(cell,[])):
  duplicates+=1;continue
 typ={'residential':'house','commercial':'retail','industrial':'industrial','education':'school'}.get(typ,typ)
 if typ in ('','None','unknown'):typ='yes'
 out.append([p,typ,h,l,'']);add(g);ids.add(ident)
dest=ROOT/'data'/'extra-buildings.json';dest.write_text(json.dumps({'source':f'Overture Maps Buildings {RELEASE}','license':'ODbL 1.0','building_count':len(out),'buildings':out},separators=(',',':')))
print('added',len(out),'duplicate-looking',duplicates,'bytes',dest.stat().st_size,flush=True)
