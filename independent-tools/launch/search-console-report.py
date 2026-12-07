"""Offline analysis of English Search Console Pages CSV exports; no data transmission."""
import argparse,csv,json,math
from pathlib import Path
from urllib.parse import urlsplit
def number(s):
 n=float(s.replace(",","").strip())
 if not math.isfinite(n) or n<0: raise ValueError("Invalid metric")
 return n
def analyze(source):
 result=[];seen=set()
 with open(source,encoding="utf-8-sig",newline="") as f:
  reader=csv.DictReader(f);fields=set(reader.fieldnames or [])
  page_field=next((x for x in ("Top pages","Page","Pages") if x in fields),None)
  if not page_field or not {"Clicks","Impressions","Position"}<=fields: raise ValueError("Use Search Console Performance > Pages export in English")
  for row in reader:
   u=urlsplit(row[page_field].strip())
   if u.scheme!="https" or u.netloc not in {"yorphives.com","www.yorphives.com"} or not u.path.startswith("/tools/"):continue
   key=u.geturl()
   if key in seen:raise ValueError("Duplicate page; use unsegmented Pages export")
   seen.add(key);clicks,impressions,position=(number(row[k]) for k in ("Clicks","Impressions","Position"))
   if not clicks.is_integer() or not impressions.is_integer() or clicks>impressions:raise ValueError("Invalid counts")
   ctr=clicks/impressions if impressions else None
   result.append({"url":key,"clicks":int(clicks),"impressions":int(impressions),"ctr":ctr,"average_position":position,"ctr_review_candidate":impressions>=100 and 3<=position<=20 and ctr is not None and ctr<.03})
 result.sort(key=lambda x:(not x["ctr_review_candidate"],-x["impressions"],x["url"]))
 return {"source":"user-supplied Search Console Pages export","coverage":"exported rows only; record date range separately","unique_visitors":None,"pages":result,"total_exported_tool_clicks":sum(x["clicks"] for x in result),"total_exported_tool_impressions":sum(x["impressions"] for x in result)}
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("input");p.add_argument("output");a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.input),indent=2))
