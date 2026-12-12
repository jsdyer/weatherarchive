"""Read Weather DataHub without forwarding API credentials across redirects."""
import json
import os
import sys
from urllib.request import build_opener, HTTPRedirectHandler, Request
from urllib.error import HTTPError

ROOT = 'https://data.hub.api.metoffice.gov.uk/'
FEEDS = {'LAND_OBS': 'observation-land/1/', 'MAP_IMAGES': 'map-images/1.0.0/',
         'MODELS': 'atmospheric-models/1.0.0/'}


class Direct(HTTPRedirectHandler):
    def redirect_request(self, *a, **kw):
        return None


def fetch(name, path):
    key = os.environ['METOFFICE_'+name+'_API_KEY'].strip()
    if not key:
        raise ValueError('Missing credential')
    req = Request(ROOT+FEEDS[name]+path, headers={'apikey': key, 'Accept': 'application/json'})
    with build_opener(Direct).open(req, timeout=25) as resp:
        return json.load(resp)


def check():
    errors = 0
    for name in FEEDS:
        for path in (['nearest?lat=51.51&lon=-0.13&max=5'] if name=='LAND_OBS' else ['runs','orders']):
            try:
                reply = fetch(name,path)
                count = len(reply if name == 'LAND_OBS' else reply[path])
                print(name, path.split('?')[0], 'OK', count)
            except Exception as err:
                print(name, path.split('?')[0], 'Failed', type(err).__name__, getattr(err,'code',''))
                errors += 1
    return int(errors > 0)


if __name__=='__main__' and '--test' in sys.argv:
    sys.exit(check())
