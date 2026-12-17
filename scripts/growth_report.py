"""Private report. One aggregate row per source for a single matching date range."""
import argparse, csv, datetime, json, math
from pathlib import Path

FIELDS = {
    'ga4': 'pageviews sessions requests successes handoffs',
    'gsc': 'clicks impressions',
    'adsterra': 'earnings impressions',
    'operations': 'starts fixed_usd other_usd outbound_gib included_gib overage_per_gib',
}

def ratio(a,b,factor=1):
    return a*factor/b if a is not None and b else None

def read(paths):
    period=None
    values={}
    for path in paths:
        with Path(path).open(encoding='utf-8-sig',newline='') as f:
            for row in csv.DictReader(f):
                key=row['source'].lower().strip()
                if key not in FIELDS or key in values: raise ValueError('Unknown or repeated source')
                dates=tuple(datetime.date.fromisoformat(row[k]) for k in ('start','end'))
                current=(*dates,row['timezone'],row['site'],row['scope'])
                if not all(current) or dates[0]>dates[1] or (period and current!=period):
                    raise ValueError('Mismatched date, timezone, site or traffic scope')
                period=current
                values[key]={}
                for field in FIELDS[key].split():
                    v=float(row[field]) if row.get(field) else None
                    if v is not None and (not math.isfinite(v) or v<0): raise ValueError('Invalid metric')
                    values[key][field]=v
    return values

def report(d):
    ga=d.get('ga4',{}).get
    pub=d.get('adsterra',{}).get
    ops=d.get('operations',{}).get
    sc=d.get('gsc',{}).get
    rev=pub('earnings')
    cost=overage=profit=None
    if all(ops(k)!=None for k in FIELDS['operations'].split()[1:]):
        overage=max(0,ops('outbound_gib')-ops('included_gib'))*ops('overage_per_gib')
        cost=ops('fixed_usd')+ops('other_usd')+overage
        if rev is not None: profit=rev-cost
    return dict(page_rpm=ratio(rev,ga('pageviews'),1000),ad_ecpm=ratio(rev,pub('impressions'),1000),
        revenue_per_session=ratio(rev,ga('sessions')),resolve_pct=ratio(ga('successes'),ga('requests'),100),
        handoff_pct=ratio(ga('handoffs'),ga('successes'),100),search_ctr_pct=ratio(sc('clicks'),sc('impressions'),100),
        usd_per_1000_resolves=ratio(rev,ga('successes'),1000),overage_usd=overage,direct_cost_usd=cost,
        gross_profit_usd=profit,gross_margin_pct=ratio(profit,rev,100),cost_per_1000_views=ratio(cost,ga('pageviews'),1000),
        break_even_page_rpm=ratio(cost,ga('pageviews'),1000),cost_per_1000_starts=ratio(cost,ops('starts'),1000),
        cost_per_resolve=ratio(cost,ga('successes')),contribution_usd=None if rev is None or overage is None else rev-overage-ops('other_usd'))

def transfers(lines):
    count=total=errors=cancels=partial=elapsed=0
    for line in lines:
        if '[download] transfer ' not in line:continue
        e=json.loads(line.split('[download] transfer ',1)[1])
        count+=1
        total+=e['bytes']
        elapsed+=e['elapsed_ms']
        if e['status']==206:partial+=e['bytes']
        errors+=e['outcome']=='error'
        cancels+=e['outcome']=='cancel'
    return dict(transfers=count,bytes=total,range_bytes=partial,average_bytes=ratio(total,count),
                mean_duration_ms=ratio(elapsed,count),errors=errors,cancel_pct=ratio(cancels,count,100))

if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('csv',nargs='*')
    p.add_argument('--log')
    p.add_argument('--scenarios',action='store_true')
    a=p.parse_args()
    if a.scenarios:
        print('views,0.25,0.50,1,2,3,5,8')
        for n in [10000,50000,100000,250000,500000,1000000,2000000]:
            print(n,*[n*r/1000 for r in [.25,.5,1,2,3,5,8]],sep=',')
    else:
        out=report(read(a.csv))
        if a.log:
            with open(a.log,encoding='utf8') as f:out.update(transfers(f))
        print(json.dumps({k:'unavailable' if v is None else round(v,6) for k,v in out.items()},indent=2))
