"""Fetch an OSM bounding box and export only geometry / relevant tags.
Original contributor/license information remains in the data header."""
import urllib.request, urllib.parse, json, pathlib, xml.etree.ElementTree as ET
ROOT=pathlib.Path(__file__).resolve().parent
BBOX=[34.8805,128.6735,34.9095,128.7105]
def fetch(bbox):
 south,west,north,east=bbox
 url='https://api.openstreetmap.org/api/0.6/map?bbox='+','.join(map(str,[west,south,east,north]))
 req=urllib.request.Request(url,headers={'User-Agent':'GeojeOpenWorldPrototype/0.1 educational project','Accept':'application/xml'})
 with urllib.request.urlopen(req,timeout=100) as r:
  return ET.fromstring(r.read())
try: roots=[fetch(BBOX)]
except Exception as e:
 print('Full-area fetch failed:',e,flush=True)
 s,w,n,e=BBOX; midlat=(s+n)/2; midlon=(w+e)/2
 roots=[fetch(x) for x in [[s,w,midlat,midlon],[s,midlon,midlat,e],[midlat,w,n,midlon],[midlat,midlon,n,e]]]
nodes={}; ways={}
for root in roots:
 for n in root.findall('node'):
  nodes[n.attrib['id']]=[round(float(n.attrib['lon']),6),round(float(n.attrib['lat']),6)]
 for w in root.findall('way'): ways[w.attrib['id']]=w
out={'attribution':'© OpenStreetMap contributors, ODbL 1.0','bbox':BBOX,'roads':[],'buildings':[],'coast':[],'parks':[]}
for w in ways.values():
 t={el.attrib['k']:el.attrib['v'] for el in w.findall('tag')}
 refs=[el.attrib['ref'] for el in w.findall('nd')]
 if any(ref not in nodes for ref in refs): continue
 p=[nodes[ref] for ref in refs]
 if len(p)<2:continue
 if 'highway' in t and t.get('area')!='yes':
  if t['highway'] in ('proposed','construction','raceway','platform','bus_stop','elevator'): continue
  out['roads'].append([p,t['highway'],t.get('name:ko',t.get('name','')),t.get('width',''),t.get('lanes','')])
 elif 'building' in t and len(p)>3 and refs[0]==refs[-1]:
  out['buildings'].append([p,t.get('building','yes'),t.get('height',''),t.get('building:levels',''),t.get('name:ko',t.get('name',''))])
 elif t.get('natural')=='coastline':out['coast'].append(p)
 elif len(p)>3 and refs[0]==refs[-1] and (t.get('landuse') in ('forest','grass','meadow','recreation_ground') or t.get('leisure') in ('park','pitch')):out['parks'].append(p)
data_dir=ROOT/'data'; data_dir.mkdir(exist_ok=True)
parts=[]
for k in ['roads','buildings','coast','parks']:
 chunk=[];n=0
 for row in out[k]:
  chunk.append(row);n+=len(json.dumps(row,ensure_ascii=False,separators=(',',':')).encode())
  if n>=48000: parts.append({k:chunk});chunk=[];n=0
 if chunk:parts.append({k:chunk})
for old in data_dir.glob('okpo-*.json'): old.unlink()
for i,part in enumerate(parts):
 (data_dir/f'okpo-{i:02}.json').write_text(json.dumps(part,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
manifest={'attribution':out['attribution'],'bbox':out['bbox'],'parts':[f'okpo-{i:02}.json' for i in range(len(parts))]}
(data_dir/'okpo-index.json').write_text(json.dumps(manifest,ensure_ascii=False,separators=(',',':')),encoding='utf-8')
print('OSM:',len(nodes),'nodes,',len(ways),'ways;', {k:len(v) for k,v in out.items() if isinstance(v,list)},'parts',len(parts),flush=True)
