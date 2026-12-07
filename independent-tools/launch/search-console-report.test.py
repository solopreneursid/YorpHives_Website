import importlib.util,tempfile,unittest
from pathlib import Path
s=importlib.util.spec_from_file_location("report",Path(__file__).with_name("search-console-report.py"));m=importlib.util.module_from_spec(s);s.loader.exec_module(m)
class Test(unittest.TestCase):
 def test_pages(self):
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/"Pages.csv";f.write_text("Top pages,Clicks,Impressions,CTR,Position\nhttps://yorphives.com/tools/pdf-merge/,2,200,1%,7\nhttps://yorphives.com/,20,300,6%,2\nhttps://elsewhere.com/tools/x/,5,300,1%,2\n")
   r=m.analyze(f);self.assertEqual(r["total_exported_tool_clicks"],2);self.assertTrue(r["pages"][0]["ctr_review_candidate"]);self.assertIsNone(r["unique_visitors"])
 def test_duplicate(self):
  with tempfile.TemporaryDirectory() as d:
   f=Path(d)/"Pages.csv";row="https://yorphives.com/tools/pdf-merge/,2,200,7\n";f.write_text("Top pages,Clicks,Impressions,Position\n"+row+row)
   with self.assertRaises(ValueError):m.analyze(f)
if __name__=="__main__":unittest.main()
