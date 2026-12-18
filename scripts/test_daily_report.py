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

    def test_matched_windows(self):
        import datetime as dt
        from daily_report import country_windows
        end = dt.date(2025, 12, 31)
        groups = {}
        for index in range(56):
            day = (end-dt.timedelta(days=index)).isoformat()
            for country, views in [('US', 120), ('CA', 1), ('DE', 1)]:
                groups[day, 'lamptik.online', 'all', 'country', country] = {
                    'ga4': dict(pageviews=views, sessions=views, successes=1, handoffs=1),
                    'adsterra': dict(earnings=0.24, impressions=views),
                    'media': dict(transfer_bytes=900, transfers=3, bandwidth_usd=.02, other_variable_usd=.01)}
        rows = country_windows(groups, end)
        self.assertEqual(len(rows), 6)
        self.assertEqual(rows[0]['pageviews'], 14)
        self.assertEqual(rows[1]['page_rpm'], 2)
        self.assertEqual(rows[1]['average_bytes'], 300)
        self.assertEqual(rows[1]['transferred'], 6300)
        self.assertEqual(rows[1]['revenue_per_session'], .002)
        self.assertEqual(rows[1]['contribution_margin_pct'], 87.5)
        self.assertEqual(rows[1]['contribution_usd'], 1.47)
        del groups[end.isoformat(), 'lamptik.online', 'all', 'country', 'US']['media']
        self.assertEqual(country_windows(groups, end)[1]['contribution_usd'], 'unavailable')
        self.assertEqual(country_windows({}, end), 'unavailable')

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
