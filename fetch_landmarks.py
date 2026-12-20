"""Extract named public POIs from OpenStreetMap; do not preserve contributor metadata."""
import urllib.request, xml.etree.ElementTree as ET, json, pathlib, re, math
ROOT=pathlib.Path(__file__).resolve().parent
bbox=(128.6735,34.8805,128.7105,34.9095)
url='https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(map(str,bbox))
req=urllib.request.Request(url,headers={'User-Agent':'GeojeOpenWorldPrototype/0.3 educational project','Accept':'application/xml'})
with urllib.request.urlopen(req,timeout=70) as r: root=ET.fromstring(r.read())
nodes={n.attrib['id']:(float(n.attrib['lon']),float(n.attrib['lat'])) for n in root.findall('node')}
def tag(e): return {t.attrib['k']:t.attrib['v'] for t in e.findall('tag')}
def category(t):
 a=t.get('amenity');l=t.get('leisure');s=t.get('shop');tu=t.get('tourism');n=t.get('natural')
 if a in ('school','college','university'): return '학교'
 if a in ('hospital','clinic'):return '병원'
 if a in ('marketplace',):return '시장'
 if a in ('community_centre','townhall','library','post_office'):return '공공시설'
 if a in ('place_of_worship',):return '종교시설'
 if l in ('park','garden','recreation_ground'):return '공원'
 if l in ('sports_centre','stadium'):return '체육시설'
 if s in ('mall','department_store','supermarket'):return '상업시설'
 if tu in ('museum','attraction','viewpoint','hotel'):return '명소'
 if n in ('peak','beach'):return '지형'
 if t.get('building') in ('retail','commercial','school','hospital','hotel'):return '건물'
 return None
def coords(e):
 if e.tag=='node':return nodes.get(e.attrib['id'])
 if e.tag=='way':
  p=[nodes[x.attrib['ref']] for x in e.findall('nd') if x.attrib['ref'] in nodes]
  if len(p)>1 and p[0]==p[-1]:p.pop()
  if p:return (sum(x[0] for x in p)/len(p),sum(x[1] for x in p)/len(p))
 return None
data=[]
for e in root:
 t=tag(e);name=t.get('name:ko') or t.get('name');cat=category(t)
 if not name or not cat or e.tag not in ('node','way'):continue
 pt=coords(e)
 if not pt or not(bbox[0]<=pt[0]<=bbox[2] and bbox[1]<=pt[1]<=bbox[3]):continue
 if any(x['name']==name and math.hypot(x['lon']-pt[0],x['lat']-pt[1])<.002 for x in data):continue
 data.append({'name':name,'lon':round(pt[0],6),'lat':round(pt[1],6),'category':cat})
# Select named public places (excluding generic accommodations and retail if numerous).
data.sort(key=lambda x:({'시장':0,'공원':1,'학교':2,'공공시설':3,'지형':4,'체육시설':5,'병원':6,'명소':7,'상업시설':8,'건물':9,'종교시설':10}.get(x['category'],11),x['name']))
p=ROOT/'data'/'landmarks.json';p.write_text(json.dumps({'attribution':'© OpenStreetMap contributors, ODbL 1.0','places':data},ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('POIs',len(data))
for x in data:print(x['category'],x['name'],x['lat'],x['lon'])
