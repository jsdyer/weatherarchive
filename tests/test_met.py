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
            run='2026-02-02T12:00:00Z'
            files=[]
            details={}
            for label in ['temperature','pressure','cloud_amount_total','precipitation','land_cover']:
                for i in range(0,25,3):
                    key=label+'foo/+%02d'%i
                    row=dict(runDateTime=run,fileId=key)
                    files.append(row)
                    details[key]=dict(**row,timesteps=[str(i)],parameters=[label],region={'name':'Europe'})
            def fetch(feed,path):
                if path.endswith('/latest'):return {'orderDetails':{'files':files}}
                from urllib.parse import unquote
                return {'fileDetails':{'file':details[unquote(path.rsplit('/',1)[1])]}}
            with patch.object(met,'BASE',Path(root)),patch.object(met,'fetch',side_effect=fetch),patch.object(met,'frame_data',return_value=b'demo') as download:
                orders=[dict(modelId='mo-uk-mimg',orderId='private')]
                frames=met.maps(orders)
                self.assertEqual(len(frames),37)
                self.assertNotIn('private',json.dumps(frames))
                self.assertTrue(any('foo%2F%2B00' in c.args[0] for c in download.call_args_list))
                self.assertEqual(download.call_count,37)
                met.save('models',{'MAP_IMAGES':{'frames':frames}})
                self.assertEqual(frames,met.maps(orders))
                self.assertEqual(download.call_count,37)
                self.assertFalse(met.european({'region':{'name':'UK'}}))

    def test_saved_and_sanitized(self):
        with tempfile.TemporaryDirectory() as root:
            source=Path(root)/'input'
            destination=Path(root)/'dest'
            for folder in [source,destination]:
                shutil.copytree(Path('uk/data'),folder)
            save_met.save(source,destination)
            (source/'index.html').write_text('bad')
            with self.assertRaises(ValueError): save_met.save(source,destination)
