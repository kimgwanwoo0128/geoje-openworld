"""Build a compact terrain grid from Mapzen / AWS public Terrarium tiles."""
import math,urllib.request,pathlib,json,io
from PIL import Image
ROOT=pathlib.Path(__file__).resolve().parent
BBOX=[34.8805,128.6735,34.9095,128.7105]; Z=13; PIX=256
def tile(lon,lat):
 n=2**Z;r=math.radians(lat)
 return ((lon+180)/360*n,(1-math.log(math.tan(r)+1/math.cos(r))/math.pi)/2*n)
a=tile(BBOX[1],BBOX[2]);b=tile(BBOX[3],BBOX[0]);tiles={}
for x in range(math.floor(a[0]),math.floor(b[0])+1):
 for y in range(math.floor(a[1]),math.floor(b[1])+1):
  url=f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{x}/{y}.png'
  req=urllib.request.Request(url,headers={'User-Agent':'GeojeOpenWorldPrototype/0.1 educational terrain sample'})
  with urllib.request.urlopen(req,timeout=20) as r: img=Image.open(io.BytesIO(r.read())).convert('RGB')
  tiles[x,y]=img
  print('tile',x,y,flush=True)
def height(lon,lat):
 x,y=tile(lon,lat);tx,ty=math.floor(x),math.floor(y)
 r,g,b=tiles[tx,ty].getpixel((min(255,int((x-tx)*PIX)),min(255,int((y-ty)*PIX))))
 return round(max(0,r*256+g+b/256-32768),1)
w,h=128,128
values=[height(BBOX[1]+i/(w-1)*(BBOX[3]-BBOX[1]), BBOX[2]-j/(h-1)*(BBOX[2]-BBOX[0])) for j in range(h) for i in range(w)]
p=ROOT/'data'/'terrain.json';p.write_text(json.dumps({'source':'Mapzen / AWS Terrain Tiles','bbox':BBOX,'width':w,'height':h,'values':values},separators=(',',':')))
print('Terrain',min(values),max(values),'bytes',p.stat().st_size,flush=True)
