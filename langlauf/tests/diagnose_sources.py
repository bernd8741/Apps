from pathlib import Path
import sys,re
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"scripts"))
from refresh_reports import request,allowed,text_of
sources={
"krumpen_article":"https://www.krumpenloipe.at/tagebuch/11-dezember-2026-07-30-uhr",
"hebalm_lifts":"https://www.kluglifte.at/",
"teichalm_trail":"https://www.teichalmlifte.at/langlauf-loipe",
}
for key,url in sources.items():
 try:
  if not allowed(url):print("BLOCK",key);continue
  h=request(url);t=text_of(h);print("SOURCE",key,len(h))
  if key=="krumpen_article":print("TEXT",key,repr(t[:6500]))
  else:
   for m in list(re.finditer(r"Loipe|Langlauf|Schneehöhe",t,re.I))[:12]:print("TEXT",key,repr(t[max(0,m.start()-100):m.end()+350]))
 except Exception as e:print("FAIL",key,type(e).__name__,str(e))
