import unittest, json, tempfile, shutil
from pathlib import Path
from unittest.mock import patch
from scripts import met,save_met

class MetTests(unittest.TestCase):
    def test_decode(self):
        latitude,longitude=met.decode('gcpvj0')
        self.assertAlmostEqual(latitude,51.507,places=2)
        self.assertAlmostEqual(longitude,-.126,places=2)
        with self.assertRaises(ValueError): met.decode(' ../yy')

    def test_observations(self):
        t=met.NOW.replace(minute=0, second=0).isoformat()
        out=met.normalize([dict(datetime=t,temperature=0,humidity=None,mslp=float('nan'),wind_direction='NNE')])
        self.assertEqual(next(iter(out.values())),[0,None,None,None,None,None,'NNE',None,None])
        self.assertFalse(met.normalize([dict(datetime=t,temperature='trace')]))

    def test_only_weather_fields(self):
        doc=met.frame_info(dict(runDateTime='2026-02-02T12:00:00Z',timesteps=['18'],parameters=['temperature'],fileId='hidden'))
        self.assertEqual(doc['valid'],'2026-02-03 06:00')
        self.assertNotIn('hidden',json.dumps(doc))

    def test_map_selection(self):
        with tempfile.TemporaryDirectory() as root:
            run=dict(runDateTime='2026-02-02T12:00:00Z',timesteps=['18'],parameters=['temperature'],fileId='foo/+01')
            with patch.object(met,'BASE',Path(root)),patch.object(met,'fetch',return_value={'orderDetails':{'files':[run]}}),patch.object(met,'frame_data',return_value=b'demo') as download:
                frames=met.maps([dict(modelId='mo-uk-mimg',orderId='private')])
                self.assertEqual(frames[0]['file'],'map-001.png')
                self.assertNotIn('private',json.dumps(frames))
                self.assertIn('foo%2F%2B01',download.call_args[0][0])

    def test_saved_and_sanitized(self):
        with tempfile.TemporaryDirectory() as root:
            source=Path(root)/'input'
            destination=Path(root)/'dest'
            for folder in [source,destination]:
                shutil.copytree(Path('uk/data'),folder)
            save_met.save(source,destination)
            (source/'index.html').write_text('bad')
            with self.assertRaises(ValueError): save_met.save(source,destination)
