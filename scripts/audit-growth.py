from pathlib import Path
import re,html,csv,collections,xml.etree.ElementTree as ET
from html.parser import HTMLParser
from urllib.parse import urlsplit
class Page(HTMLParser):
 def __init__(self):
  super().__init__();self.meta={};self.links=[];self.lang='';self.alt={};self.h=0;self.missing=0
 def handle_starttag(self,t,attrs):
  a=dict(attrs)
  if t=='html':self.lang=a.get('lang','')
  if t=='h1':self.h+=1
  if t=='img' and 'alt' not in a:self.missing+=1
  if t=='meta':self.meta[a.get('property',a.get('name'))]=a.get('content','')
  if t=='a' and a.get('href','').startswith('/') and not a['href'].startswith('//'):self.links.append(urlsplit(a['href']).path.rstrip('/') or '/')
  if t=='link' and a.get('rel')=='canonical':self.canon=a['href'].rstrip('/')
  if t=='link' and 'hreflang' in a:self.alt[a['hreflang']]=a.get('href','').rstrip('/')
root=Path('.next/server/app')
pages={};issues=collections.defaultdict(list)
for loc in ET.parse(root/'sitemap.xml.body').iterfind('.//{*}loc'):
 url=loc.text.rstrip('/');route=urlsplit(url).path or '/'
 f=root/((route.strip('/') or 'index')+'.html')
 if not f.exists(): issues['missing'].append(route);continue
 s=f.read_text(encoding='utf-8')
 x=Page();x.feed(s);pages[route]=x
 x.title=html.unescape(re.search('<title>(.*?)</title>',s)[1])
 for issue,bad in [('canonical',getattr(x,'canon','')!=url),('lang',not x.lang),('heading',x.h!=1),('noindex','noindex' in x.meta.get('robots','')),('alt',x.missing),('social',not x.meta.get('og:title') or not x.meta.get('twitter:card')),('description',not x.meta.get('description')),('xdefault',x.alt and 'x-default' not in x.alt)]:
  if bad:issues[issue].append(route)
for key in ['title','description']:
 c=collections.Counter(x.title if key=='title' else x.meta.get(key) for x in pages.values())
 for k,n in c.items():
  if n>1:issues['duplicate '+key].append(k)
for route,x in pages.items():
 for href in x.alt.values():
  t=pages.get(urlsplit(href).path or '/')
  if not t or getattr(x,'canon','') not in t.alt.values():issues['hreflang'].append(route);break
 if not any(route in other.links for k,other in pages.items() if k!=route):issues['orphan'].append(route)
print(len(pages),collections.Counter(x.lang for x in pages.values()))
for k,v in issues.items():print(k,len(v),ascii(v[:3]))
with open('docs/KEYWORD_URL_MAP.csv','w',encoding='utf-8-sig',newline='') as f:
 w=csv.writer(f);w.writerow(['Primary intent','Language','URL','Action','Priority','Revenue opportunity','Evidence','Status'])
 for route,x in pages.items():
  intent=x.title.split(' | ')[0];problem=[k for k,v in issues.items() if route in v]
  priority=route in ['/','/tools','/instagram-reels-downloader','/facebook-video-downloader','/youtube-downloader','/tiktok-safe-zone-checker','/tiktok-money-calculator']
  w.writerow([intent,x.lang,getattr(x,'canon',route),'Review '+','.join(problem) if problem else 'Measure search queries and CTR' if priority else 'Retain and monitor','P1' if priority or problem else 'P2','Qualified enquiries' if route=='/services' else 'No ad target' if route in ['/privacy','/terms','/contact','/about'] else 'Relevant tool visit','Built HTML title and sitemap, no volume estimate','Review' if problem else 'Existing'])
