"""Local-only dashboard. Invoke with --columns for normalized, aggregate CSV schemas."""
import argparse
import csv
import datetime as dt
import json
import math
from pathlib import Path
import re
from growth_report import ratio

COMMON = 'date timezone site scope source dimension segment'.split()
FIELDS = {
    'ga4': 'visitors returning sessions pageviews requests successes handoffs frames visible',
    'adsterra': 'earnings impressions',
    'digitalocean': 'starts completed errors outbound_gib',
    'billing': 'fixed_usd variable_usd overage_usd',
    'media': 'transfer_bytes transfers bandwidth_usd other_variable_usd',
    'gsc': 'clicks impressions',
}
DIMS = {'total', 'country', 'device', 'landing', 'provider'}
MILESTONES = [100, 500, 1000, 5000, 10000, 25000, 42000]
MISSING = 'unavailable'


def number(v, field):
    if not v:
        return None
    n = float(v)
    if not math.isfinite(n) or n < 0 or (field not in ('earnings', 'outbound_gib', 'position')
                                         and not field.endswith('_usd') and not n.is_integer()):
        raise ValueError('Invalid metric: ' + field)
    return n


def read_daily(paths):
    groups = {}
    for path in paths:
        with Path(path).open(encoding='utf-8-sig', newline='') as stream:
            rows = csv.DictReader(stream)
            for r in rows:
                day = dt.date.fromisoformat(r['date'])
                dim, seg, src = r['dimension'], r['segment'], r['source']
                if (r['timezone'] != 'UTC' or not r['scope'].strip() or src not in FIELDS
                        or r['site'] not in ('www.lamptik.online', 'lamptik.online')
                        or dim not in DIMS or (dim == 'total') != (seg == 'all')
                        or not re.fullmatch(r'[\w /()-]{1,90}', seg)
                        or not re.fullmatch(r'[\w -]{1,48}', r['scope'])):
                    raise ValueError('Require UTC, LampTik and a safe aggregate segment')
                fields = FIELDS[src].split()
                if len(rows.fieldnames) != len(set(rows.fieldnames)) or set(r) != set(COMMON + fields):
                    raise ValueError('Invalid headers for ' + src)
                key = (day.isoformat(), r['site'], r['scope'], dim, seg)
                bucket = groups.setdefault(key, {})
                if src in bucket:
                    raise ValueError('Duplicate source within day and segment')
                values = {k: number(r[k], k) for k in fields}
                for a, b in [('returning', 'visitors'), ('successes', 'requests'),
                             ('handoffs', 'successes'), ('completed', 'starts'), ('clicks', 'impressions')]:
                    if values.get(a) is not None and values.get(b) is not None and values[a] > values[b]:
                        raise ValueError('Inconsistent cohort: ' + a)
                bucket[src] = values
    return groups


def display(values):
    return {k: MISSING if v is None else round(v, 6) if isinstance(v, float) else v
            for k, v in values.items()}


def dashboard(groups):
    output, months = [], {}
    for key, group in sorted(groups.items()):
        date, site, scope, dim, seg = key
        ga = group.get('ga4', {}).get
        pub = group.get('adsterra', {}).get
        bill = group.get('billing', {}).get
        ops = group.get('digitalocean', {}).get
        gsc = group.get('gsc', {}).get
        revenue = pub('earnings')
        charges = [bill(k) for k in FIELDS['billing'].split()]
        cost = sum(charges) if None not in charges else None
        data = dict(date=date, site=site, scope=scope, dimension=dim, segment=seg,
                    **{k: ga(k) for k in FIELDS['ga4'].split()},
                    **{k: ops(k) for k in FIELDS['digitalocean'].split()},
                    returning_pct=ratio(ga('returning'), ga('visitors'), 100),
                    resolve_pct=ratio(ga('successes'), ga('requests'), 100),
                    handoff_pct=ratio(ga('handoffs'), ga('successes'), 100),
                    publisher_impressions=pub('impressions'), revenue_usd=revenue,
                    visitor_usd=ratio(revenue, ga('visitors')),
                    page_rpm=ratio(revenue, ga('pageviews'), 1000),
                    ad_ecpm=ratio(revenue, pub('impressions'), 1000),
                    search_clicks=gsc('clicks'), search_impressions=gsc('impressions'),
                    cost_usd=cost, gross_after_costs=None if cost is None or revenue is None else revenue-cost,
                    contribution_usd=None if None in [revenue, *charges[1:]] else revenue-sum(charges[1:]),
                    confirmed_local_save=None)
        output.append(display(data))
        if dim == 'total' and revenue is not None:
            months.setdefault((date[:7], site, scope), {})[int(date[-2:])] = revenue
    progress = []
    for (month, site, scope), days in months.items():
        total = sum(days.values()) if len(days) == max(days) else None
        progress.append(display(dict(month=month, site=site, scope=scope, through_day=max(days),
                                     revenue_usd=total, pct_2000=ratio(total, 2000, 100),
                                     pct_2500=ratio(total, 2500, 100))))
    return {'daily': output or MISSING, 'month_to_date': progress or MISSING,
            'hypothetical_30_days_at_2_rpm': {n: round(n*30*2/1000, 2) for n in MILESTONES}}


def country_windows(groups, through):
    """Only measured media attribution. Never apportion host totals or pool consent scopes."""
    if through >= dt.datetime.now(dt.timezone.utc).date():
        raise ValueError('Use a completed UTC day')
    windows = []
    for count, offset in [(7, 0), (28, 0), (28, 28)]:
        end = through - dt.timedelta(days=offset)
        days = [(end-dt.timedelta(days=i)).isoformat() for i in range(count)]
        markets = {}
        for (date, site, scope, dim, country), data in groups.items():
            if dim == 'country' and date in days and set(data) & {'ga4', 'media', 'adsterra'}:
                markets.setdefault((site, scope, country), {})[date] = data
        buckets = {}
        for (site, scope, country), rows in markets.items():
            def total(source, key):
                values = [rows.get(day, {}).get(source, {}).get(key) for day in days]
                return None if None in values else sum(values)
            views = total('ga4', 'pageviews')
            impressions = total('adsterra', 'impressions')
            sparse = max(views or 0, impressions or 0) < 100
            key = (site, scope, 'Pooled sparse markets' if sparse else country)
            values = dict(pageviews=views, sessions=total('ga4', 'sessions'),
                          successful_resolves=total('ga4', 'successes'), handoffs=total('ga4', 'handoffs'),
                          publisher_impressions=impressions, earnings=total('adsterra', 'earnings'),
                          transferred=total('media', 'transfer_bytes'), transfers=total('media', 'transfers'),
                          bandwidth_usd=total('media', 'bandwidth_usd'), other=total('media', 'other_variable_usd'))
            bucket = buckets.setdefault(key, dict.fromkeys(values, 0))
            for field, value in values.items():
                bucket[field] = None if None in (bucket[field], value) else bucket[field]+value
        for (site, scope, country), row in sorted(buckets.items()):
            average = ratio(row['transferred'], row.pop('transfers'))
            earned, cost, other = row['earnings'], row['bandwidth_usd'], row.pop('other')
            margin = None if None in (earned, cost, other) else earned-cost-other
            confidence = 'incomplete' if None in (*row.values(), margin, average) else 'descriptive only'
            if country == 'Pooled sparse markets':
                confidence = 'sparse'
            windows.append(display(dict(start=days[-1], end=days[0], site=site, scope=scope,
                                        country=country, **row, average_bytes=average,
                                        revenue_per_session=ratio(earned, row['sessions']),
                                        contribution_margin_pct=ratio(margin, earned, 100),
                                        page_rpm=ratio(earned, row['pageviews'], 1000),
                                        contribution_usd=margin, confidence=confidence)))
    return windows or MISSING


SEARCH = 'start end timezone query page country device clicks impressions position previous_impressions coverage google_canonical'.split()


def search(path):
    result, pages, period, seen = [], {}, None, set()
    with Path(path).open(encoding='utf-8-sig', newline='') as stream:
        rows = csv.DictReader(stream)
        if rows.fieldnames != SEARCH:
            raise ValueError('Invalid search columns')
        for row in rows:
            start, end = [dt.date.fromisoformat(row[k]) for k in ('start', 'end')]
            current = (start, end, row['timezone'])
            if start > end or current[-1] not in ('UTC', 'America/Los_Angeles') or period and current != period:
                raise ValueError('Mismatched search window')
            period = current
            q, page = row['query'], row['page']
            key = (q, page, row['country'], row['device'])
            if key in seen or not re.fullmatch(r'/[a-zA-Z0-9/-]*', page) or re.search(r'@|://|[?&=]', q):
                raise ValueError('Require unique redacted queries and paths')
            seen.add(key)
            c, n, pos, prev = [number(row[k], k) for k in ('clicks', 'impressions', 'position', 'previous_impressions')]
            flags = []
            if pos is not None and 4 <= pos <= 20:
                flags.append('position_4_20')
            if n and c is not None and n >= 100 and c/n < .02:
                flags.append('review_ctr')
            if row['coverage'] == 'indexed' and c == 0:
                flags.append('indexed_zero_clicks_in_segment')
            if row['coverage'] == 'crawled_unindexed':
                flags.append('crawled_unindexed')
            if row['google_canonical'] and row['google_canonical'] != page:
                flags.append('canonical_difference')
            if n is not None and prev is not None and n != prev:
                flags.append('gaining' if n > prev else 'losing')
            segment = (q.casefold().strip(), row['country'], row['device'])
            if q and n:
                pages.setdefault(segment, set()).add(page)
            result.append(dict(query=q, page=page, country=segment[1], device=segment[2],
                               ctr_pct=ratio(c, n, 100), impressions=n, flags=flags))
    for item in result:
        if len(pages.get((item['query'].casefold().strip(), item['country'], item['device']), ())) > 1:
            item['flags'].append('review_overlap')
    return [display(r) for r in result] or MISSING


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('files', nargs='*')
    p.add_argument('--columns', action='store_true')
    p.add_argument('--search')
    p.add_argument('--through', type=dt.date.fromisoformat, help='Last complete UTC date for country windows')
    args = p.parse_args()
    if args.columns:
        for src, fields in FIELDS.items():
            print(src, ','.join(COMMON+fields.split()))
        print('search', ','.join(SEARCH))
    else:
        groups = read_daily(args.files)
        report = dashboard(groups)
        if args.through:
            report['country_windows'] = country_windows(groups, args.through)
        report['search_review'] = search(args.search) if args.search else MISSING
        print(json.dumps(report, indent=2))
