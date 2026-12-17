import unittest
import csv
import tempfile
from pathlib import Path
from daily_report import COMMON,FIELDS,SEARCH,read_daily,dashboard,search


class Daily(unittest.TestCase):
    def setUp(self):
        folder=tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root=Path(folder.name)

    def file(self,source,values,day='2026-01-01',zone='UTC',scope='eligible'):
        p=self.root/(source+'.csv')
        with p.open('w',newline='') as f:
            w=csv.writer(f)
            w.writerow(COMMON+FIELDS[source].split())
            w.writerow([day,zone,'lamptik.online',scope,source,'total','all']+values)
        return p

    def test_values(self):
        inputs=[self.file('ga4',[100,20,150,200,50,40,30,40,35]),
                self.file('adsterra',[2,400]),self.file('digitalocean',[29,20,1,1.3]),
                self.file('billing',[.3,.1,.2])]
        report=dashboard(read_daily(inputs))
        row=report['daily'][0]
        self.assertEqual([row[k] for k in ['page_rpm','ad_ecpm','returning_pct','resolve_pct','handoff_pct','completed','contribution_usd','gross_after_costs']],[10,5,20,80,75,20,1.7,1.4])
        self.assertEqual(report['month_to_date'][0]['pct_2000'],.1)
        self.assertEqual(report['hypothetical_30_days_at_2_rpm'][42000],2520)

    def test_unavailable(self):
        ga=self.file('ga4',[10,0,11,15,0,0,0,0,0])
        ad=self.file('adsterra',[2,44],day='2026-01-02')
        result=dashboard(read_daily([ga,ad]))
        self.assertTrue(all(row['page_rpm']=='unavailable' for row in result['daily']))
        self.assertEqual(result['month_to_date'][0]['revenue_usd'],'unavailable')
        self.assertEqual(dashboard({})['daily'],'unavailable')

    def test_invalid(self):
        for args in [(['nan',1],'UTC'),([1,-1],'UTC'),([1,1],'PST')]:
            with self.assertRaises(ValueError):
                read_daily([self.file('adsterra',args[0],zone=args[1])])
        p=self.file('adsterra',[1,1])
        with self.assertRaises(ValueError):read_daily([p,p])
        with self.assertRaises(ValueError):read_daily([self.file('digitalocean',[2,3,0,1])])

    def test_opportunities(self):
        p=self.root/'queries.csv'
        with p.open('w',newline='') as f:
            w=csv.writer(f)
            w.writerow(SEARCH)
            for path in ['/','/tools']:
                w.writerow(['2026-01-01','2026-01-07','America/Los_Angeles','video',path,'US','mobile',0,110,8,150,'indexed','/'])
        self.assertEqual(set(search(p)[1]['flags']),{'position_4_20','review_ctr','indexed_zero_clicks_in_segment','canonical_difference','losing','review_overlap'})


if __name__=='__main__':
    unittest.main()
