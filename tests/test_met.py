import unittest, json, tempfile, shutil
from pathlib import Path
from unittest.mock import patch
from scripts import met,save_met

class MetTests(unittest.TestCase):
    def test_isolated_atmospheric_diagnostic(self):
        import io
        from contextlib import redirect_stdout
        output=io.StringIO()
        def fake(feed,path):
            self.assertEqual(feed,'MODELS')
            if path.startswith('orders'):
                raise met.HTTPError('','403','',{},io.BytesIO(b'Forbidden SECRET'))
            return {'runs':[{'modelId':'SECRET'}]}
        with patch.dict(met.os.environ,{'METOFFICE_MODELS_API_KEY':'SECRET'}), \
                patch.object(met,'fetch',side_effect=fake) as req, redirect_stdout(output):
            met.atmospheric_access()
        self.assertEqual(req.call_count,4)
        self.assertNotIn('SECRET',output.getvalue())
        self.assertEqual(output.getvalue().count('HTTP 403 forbidden'),2)
        self.assertEqual(output.getvalue().count('OK 1 runs'),2)

    def test_no_metered_diagnostic_or_identifiers(self):
        import io
        from contextlib import redirect_stdout
        output=io.StringIO()
        order=dict(modelId='mo-uk',format='GRIB2',requiredLatestRuns=['00'],orderId='PRIVATE')
        row=dict(fileId='PRIVATE',runDateTime='2026-12-12T00:00:00Z',timesteps=['3','6'],
                 parameters=['total-precipitation-rate','PRIVATE'])
        responses=[{'orderDetails':{'files':[row]}},{'fileDetails':{'file':row}}]
        with patch.object(met,'fetch',side_effect=responses) as req, redirect_stdout(output):
            met.atmospheric_inventory([order])
        self.assertNotIn('PRIVATE',output.getvalue())
        self.assertIn('total-precipitation-rate',output.getvalue())
        self.assertTrue(all('/data' not in args.args[1] for args in req.call_args_list))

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

    def test_lead_is_separate_from_issue_hour(self):
        row=dict(fileId='cloud_amount_total_T3_+12',runDateTime='2026-12-11T12:00:00Z')
        details=dict(**row,parameters=['cloud_amount_total'],region={'name':'Europe'},timesteps=['0','3','6'])
        with patch.object(met,'fetch',return_value={'fileDetails':{'file':details}}):
            frame,valid,target=met.describe(row,'base')
            self.assertTrue(valid)
            self.assertEqual(frame['hours'],3)
            self.assertEqual(frame['valid'],'2026-12-11 15:00')
            self.assertIn('%2B12',target)
            with self.assertRaises(ValueError):
                met.describe(dict(row,fileId='cloud_amount_total_T9_+12'),'base')

    def test_map_selection(self):
        with tempfile.TemporaryDirectory() as root:
            run='2026-02-02T12:00:00Z'
            files=[]
            details={}
            for label in ['temperature','pressure','cloud_amount_total','precipitation','land_cover']:
                for i in range(0,25,3):
                    key=label+'foo/_T%d_+12'%i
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
                self.assertTrue(any('foo%2F_T0_%2B12' in c.args[0] for c in download.call_args_list))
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

    def test_missing_maps_do_not_advance_check(self):
        old={'MAP_IMAGES':{'checked':'previous'}}
        def fetch(feed,path):
            if path.startswith('runs'):
                return {'runs':[{'modelId':'model1','completeRuns':[{'runDateTime':'2026-12-12T00:00:00Z'}]}]}
            return {'orders':[{}]}
        with patch.object(met,'read',return_value=old),patch.object(met,'save') as save,patch.object(met,'fetch',side_effect=fetch),patch.object(met,'maps',return_value=[]):
            met.model_info()
            self.assertEqual(save.call_args.args[1]['MAP_IMAGES']['checked'],'previous')

    def test_rolling_maps_restored_with_only_verified_files(self):
        from scripts import restore_met
        with tempfile.TemporaryDirectory() as root:
            source=Path(root)/'input'
            destination=Path(root)/'site'
            for folder in (source,destination):
                folder.mkdir()
                (folder/'status.json').write_text('{"dates":[],"checked":"today"}')
            frames=[]
            for layer in ('cloud','temperature','rain','pressure'):
                for hours in range(0,25,3):
                    name=f'map-2026010212-{layer}-{hours:02d}.png'
                    frames.append(dict(file=name,region='Europe',product=layer,hours=hours))
                    (source/name).write_bytes(b'\x89PNG\r\n\x1a\n'+name.encode())
            (source/'models.json').write_text(json.dumps({'MAP_IMAGES':{'frames':frames}}))
            save_met.save(source,destination,'456')
            self.assertFalse(list(destination.glob('*.png')))
            def download(cmd,**opts):
                shutil.copytree(source,cmd[-1],dirs_exist_ok=True)
            with patch.object(restore_met.subprocess,'run',side_effect=download):
                restore_met.restore(destination)
                self.assertEqual(len(list(destination.glob('*.png'))),36)
                (source/frames[0]['file']).write_bytes(b'\x89PNG\r\n\x1a\ncorrupted')
                with self.assertRaises(ValueError):
                    restore_met.restore(destination)
            (source/frames[0]['file']).unlink()
            with self.assertRaises(ValueError):save_met.save(source,destination,'457')
