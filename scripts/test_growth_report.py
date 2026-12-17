import unittest,tempfile
from pathlib import Path
from growth_report import read,report,transfers
class Report(unittest.TestCase):
 def test_missing(self): self.assertTrue(all(v is None for v in report({}).values()))
 def test_values(self):
  v=report(dict(ga4=dict(pageviews=1000,sessions=500,requests=100,successes=80,handoffs=40),adsterra=dict(earnings=20,impressions=2000),operations=dict(starts=50,fixed_usd=6,other_usd=2,outbound_gib=300,included_gib=200,overage_per_gib=.02)))
  self.assertEqual([v[k] for k in ['page_rpm','ad_ecpm','resolve_pct','handoff_pct','gross_margin_pct','gross_profit_usd','cost_per_1000_starts']],[20,10,80,50,50,10,200])
 def test_csv(self):
  with tempfile.TemporaryDirectory() as t:
   f=Path(t)/'fixture.csv'
   s='source,start,end,timezone,site,scope,impressions,clicks\ngsc,2026-01-01,2026-01-02,UTC,example,all,100,5\n'
   f.write_text(s)
   self.assertEqual(report(read([f]))['search_ctr_pct'],5)
   f.write_text(s+'ga4,2026-01-01,2026-01-03,UTC,example,all,,\n')
   with self.assertRaises(ValueError):read([f])
 def test_counter(self):
  self.assertEqual(transfers(['[download] transfer {"bytes":150,"status":206,"elapsed_ms":5,"outcome":"cancel"}'])['cancel_pct'],100)
if __name__=='__main__':unittest.main()
