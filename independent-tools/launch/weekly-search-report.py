"""Compare the last two complete 7-date windows in a user-supplied Search Console ZIP.
No uploads, no storage beyond explicitly chosen output, no inference of visitors.
"""
import argparse,csv,datetime,io,json,zipfile
from pathlib import Path
def analyze(path):
 with zipfile.ZipFile(path) as z:
  info=z.getinfo("Chart.csv")
  if info.file_size>2_000_000:raise ValueError("Chart exceeds size limit")
  with z.open(info) as f: rows=list(csv.DictReader(io.TextIOWrapper(f,encoding="utf-8-sig")))
 data={}
 for r in rows:
  day=datetime.date.fromisoformat(r["Date"]);c=int(r["Clicks"]);i=int(r["Impressions"])
  if day in data or c<0 or i<c:raise ValueError("Invalid daily metrics")
  data[day]=(c,i)
 if len(data)<14:raise ValueError("Need 14 complete daily rows")
 last=max(data)
 def window(end):
  days=[end-datetime.timedelta(days=i) for i in range(6,-1,-1)]
  if not all(d in data for d in days):raise ValueError("Daily data has gaps")
  c=sum(data[d][0] for d in days);i=sum(data[d][1] for d in days)
  return {"start":str(days[0]),"end":str(end),"clicks":c,"impressions":i,"ctr":c/i if i else None}
 current=window(last);previous=window(last-datetime.timedelta(days=7));base=previous["impressions"]
 return {"source":"user-supplied Search Console Chart.csv","latest_export_date":str(last),"previous":previous,"current":current,"impressions_change_pct":100*(current["impressions"]-base)/base if base else None,"unique_visitors":None,"processing_success":None,"note":"Site-wide Search Console export; includes any subdomains in its scope. Local opt-in processing counts are separate; no central telemetry enabled."}
if __name__=="__main__":
 p=argparse.ArgumentParser();p.add_argument("zip");p.add_argument("output");a=p.parse_args();Path(a.output).write_text(json.dumps(analyze(a.zip),indent=2))
