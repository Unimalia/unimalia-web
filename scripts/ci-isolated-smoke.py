"""Verify a credential-free, loopback-only production build. Not a DB/E2E test."""
import http.client
import json
import re
import sys
import time

HOST = '127.0.0.1'
PORT = 3199


def call(path, method='GET'):
    conn = http.client.HTTPConnection(HOST, PORT, timeout=12)
    try:
        conn.request(method, path, body=b'{}' if method == 'POST' else None,
                     headers={'Content-Type': 'application/json'} if method == 'POST' else {})
        response = conn.getresponse()
        return response.status, {k.lower(): v for k, v in response.getheaders()}, response.read(2_000_000)
    finally:
        conn.close()


def index_denied(headers):
    value = headers.get('x-robots-tag', '').lower()
    return 'noindex' in value and 'nofollow' in value


def main():
    for _ in range(60):
        try:
            if call('/robots.txt')[0] == 200:
                break
        except OSError:
            pass
        time.sleep(1)
    else:
        print('BLOCKED: loopback build did not start')
        return 1
    cases = [
        ('robots', '/robots.txt', 'GET', lambda s,h,b: s == 200 and index_denied(h) and re.search(rb'^Disallow:\s*/\s*$', b, re.M) and not re.search(rb'^Sitemap:', b, re.M|re.I)),
        ('sitemap', '/sitemap.xml', 'GET', lambda s,h,b: s == 200 and index_denied(h) and 'no-store' in h.get('cache-control','') and b'<loc' not in b.lower()),
        ('home', '/', 'GET', lambda s,h,b: s == 200 and index_denied(h)),
        ('about', '/chi-siamo', 'GET', lambda s,h,b: s == 200 and index_denied(h)),
        ('vet-network', '/rete/veterinari', 'GET', lambda s,h,b: s == 200 and index_denied(h)),
        ('icon', '/favicon-96x96.png', 'GET', lambda s,h,b: s == 200 and index_denied(h)),
    ]
    for name,path in [('me','/api/me'),('consult','/api/consult-requests'),('dicom','/api/clinic/imaging/multipart/list-drafts')]:
        cases.append(('anonymous-'+name,path,'GET',lambda s,h,b: s in (401,403) and 'application/json' in h.get('content-type','') and index_denied(h)))
    cases.extend([
        ('anonymous-grant-check','/api/professionisti/grants/check?animal_id=11111111-1111-4111-8111-111111111111','GET',lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('anonymous-notifications','/api/owner/notifications','GET',lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('anonymous-scanner','/api/professionisti/animals/find?q=11111111-1111-4111-8111-111111111111','GET',lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('anonymous-history','/api/professionisti/animal-history?animalId=11111111-1111-4111-8111-111111111111','GET',lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('anonymous-access-requests','/api/owner/access-requests?animalId=11111111-1111-4111-8111-111111111111','GET',lambda s,h,b: s == 404 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('anonymous-dicom-status','/api/clinic/imaging/multipart/status?uploadId=synthetic-unassigned','GET',lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)),
        ('disabled-adoption','/api/adoption/applications?role=applicant','GET',lambda s,h,b: s == 200 and 'application/json' in h.get('content-type','') and index_denied(h) and json.loads(b) == {'enabled':False}),
        ('anonymous-owner-access','/api/owner/animals/11111111-1111-4111-8111-111111111111/access','GET',lambda s,h,b: s == 404 and 'application/json' in h.get('content-type','') and index_denied(h)),
    ])
    for action in ('create', 'list', 'cancel'):
        cases.append(('anonymous-reminder-'+action, '/api/reminders/'+action, 'POST', lambda s,h,b: s == 401 and 'application/json' in h.get('content-type','') and index_denied(h)))
    cases.append(('anonymous-grant-revoke','/api/owner/grants/11111111-1111-4111-8111-111111111111/revoke','POST',lambda s,h,b: s == 401 and index_denied(h)))
    cases.append(('anonymous-reminder-cron','/api/cron/daily','POST',lambda s,h,b: s == 401 and index_denied(h)))
    for name,path in [('checkout','/api/billing/checkout'),('webhook','/api/stripe/webhook')]:
        cases.append(('blocked-'+name,path,'POST',lambda s,h,b: s == 403 and 'text/plain' in h.get('content-type','') and b == b'Not available' and index_denied(h)))
    failed = 0
    for name,path,method,check in cases:
        try:
            s,h,b=call(path,method)
            ok=bool(check(s,h,b))
            print(f'{"PASS" if ok else "FAIL"}: {name} HTTP {s}', flush=True)
        except (OSError, http.client.HTTPException, ValueError):
            ok=False
            print(f'FAIL: {name} transport', flush=True)
        failed += not ok
    print(f'{len(cases)-failed}/{len(cases)} isolated build smoke checks passed', flush=True)
    return int(bool(failed))


if __name__ == '__main__':
    sys.exit(main())

