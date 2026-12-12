from datetime import datetime, timezone
import json
import tempfile
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from scripts import rain, met

try:
    import eccodes as ec
    import numpy as np
except ImportError:
    ec = None


class RainTests(unittest.TestCase):
    start = datetime(2026,12,12,tzinfo=timezone.utc)
    stamp = '2026-12-12T00:00:00Z'

    def test_midnight_only_dated_alias_and_actual_file_steps(self):
        order = dict(modelId='mo-uk', format='GRIB2', orderId='private/key',
                     requiredLatestRuns=['00'], timesteps=list(range(0,121,3)))
        file = dict(runDateTime=self.stamp,parameters=['total-precipitation-rate'],timesteps=list(rain.LEADS))
        files = [dict(**file,fileId='test_'+key) for key in ('+00','2026121200')]
        responses = [{'orders':[order]}, {'orderDetails':{'files':files}}, {'fileDetails':{'file':file}}]
        with patch.object(met, 'fetch', side_effect=responses) as fetch:
            self.assertTrue(rain.delivery(self.start,None).endswith('/test_2026121200/data'))
            self.assertEqual(fetch.call_count,3)
            self.assertFalse(rain.delivery(self.start,{'run':self.stamp}))
            self.assertEqual(fetch.call_count,3)
        for bad in (dict(parameters=['rainfall-accumulation-3h']),dict(timesteps=[3,6,9])):
            with patch.object(met,'fetch',side_effect=responses[:2]+[{'fileDetails':{'file':dict(file,**bad)}}]*2), patch('builtins.print'):
                self.assertFalse(rain.delivery(self.start,None))

    def test_no_key_forwarded(self):
        with patch.dict(met.os.environ,{'METOFFICE_MODELS_API_KEY':'SECRET'}),patch.object(met,'build_opener') as opener:
            err = HTTPError('',302,'',{'Location':'https://a.amazonaws.com/signed'},None)
            req = opener.return_value.open
            req.side_effect = [err,object()]
            met.product_data('MODELS','some/data','application/x-grib')
            err.close()
            self.assertIn('SECRET',req.call_args_list[0].args[0].headers.values())
            self.assertFalse(req.call_args_list[1].args[0].headers)

    def test_no_extra_fields_or_missing_leads(self):
        places = rain.city_list()
        self.assertTrue({'Glasgow','Edinburgh','Dublin'} <= {r[1] for r in places})
        doc = dict(run=self.stamp,checked=self.stamp,hours=list(rain.LEADS),
                   places=[r+[[0]*len(rain.LEADS)] for r in places])
        rain.validate(doc)
        for bad in ({'orderId':'private'},{'hours':[3,9]},{'checked':'test'}):
            with self.assertRaises(ValueError):rain.validate(dict(doc,**bad))

    @unittest.skipUnless(ec, 'Install scripts/requirements-rain.txt for the GRIB2 round trip')
    def test_real_laea_grib2_reading(self):
        # Deliberately omit lead zero. Save only the messages actually present.
        cities = [[0,'Test',54,-2,'GB','England']]
        with tempfile.TemporaryFile() as f:
            for hour in rain.LEADS[1:]:
                gid = ec.codes_grib_new_from_samples('GRIB2')
                try:
                    for k,v in dict(gridType='lambert_azimuthal_equal_area',shapeOfTheEarth=6,
                            numberOfPointsAlongXAxis=10,numberOfPointsAlongYAxis=10,
                            latitudeOfFirstGridPointInDegrees=54.08,longitudeOfFirstGridPointInDegrees=357.85,
                            standardParallelInDegrees=54,centralLongitudeInDegrees=358,
                            xDirectionGridLengthInMetres=2000,yDirectionGridLengthInMetres=2000,
                            discipline=0,parameterCategory=1,parameterNumber=52,
                            dataDate=20261212,dataTime=0,forecastTime=hour).items():
                        ec.codes_set(gid,k,v)
                    ec.codes_set_values(gid,np.full(100, hour/3600))
                    ec.codes_write(gid,f)
                finally:
                    ec.codes_release(gid)
            f.seek(0)
            doc = rain.decode(f,self.start,cities+[[0,"Beyond edge",60,1,"GB","Scotland"]])
            self.assertEqual(len(doc["places"]),1)
            self.assertEqual(doc['hours'],list(rain.LEADS[1:]))
            self.assertEqual(doc['places'][0][-1],list(rain.LEADS[1:]))
            self.assertEqual(rain.rates(np.array([[0]*9,[9999]*9,[.001]*9]),9999),[0,None,3.6])
            self.assertNotIn('GRIB',json.dumps(doc))
