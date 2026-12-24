import sys, unittest
from datetime import datetime,timezone
from pathlib import Path
import json,tempfile
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import canada_archive as a

class ArchiveTest(unittest.TestCase):
    def test_shared_station_allowance(self):
        config=a.load(a.LEDGER.with_name('freezing-locations.json'))
        now=int(datetime(2026,12,23,tzinfo=timezone.utc).timestamp())
        s={'charges':[]}
        a.station_reservation(s,now,'1-1',config)
        self.assertEqual(s['charges'][0]['days'],3*43836)
        a.reserve(s,now,'2-1')
        a.reserve(s,now,'3-1')
        with self.assertRaises(SystemExit):
            a.station_reservation(s,now,'4-1',config)
        self.assertEqual(sum(c['days'] for c in s['charges']),a.WINDOW)

    def test_window(self):
        now=int(datetime(2026,12,23,tzinfo=timezone.utc).timestamp())
        s={'charges':[]}
        self.assertEqual(a.reserve(s,now,'1-1'),a.BATCH)
        self.assertFalse(a.reserve(s,now,'1-1'))
        self.assertEqual(a.reserve(s,now+43000,'2-1'),a.BATCH)
        self.assertEqual(a.reserve(s,now+86000,'3-1'),a.WINDOW-2*a.BATCH)
        self.assertFalse(a.reserve(s,now+88000,'4-1'))
        self.assertEqual(a.reserve(s,now+108001,'5-1'),a.BATCH)
        self.assertFalse(a.reserve(s,int(datetime(2027,3,20,tzinfo=timezone.utc).timestamp()),'6-1'))

    def test_pauses(self):
        for entry in ({'blocked':True},{'resume':9999999999}):
            self.assertFalse(a.reserve(dict(charges=[],**entry),123,'1-1'))

    def test_archive(self):
        with tempfile.TemporaryDirectory() as folder:
            p=Path(folder)
            (p/'locations.json').write_bytes((a.vc.DATA/'locations.json').read_bytes())
            arch=a.Archive(p)
            self.assertEqual(next(arch.todo({}))[0][0],'CAPHL')
            arch.add('CAPHL','1970',[None,0]+[3]*70,'2026-12-23')
            arch.add('CAPHL','2016',[0]*131,'2026-12-23')
            with self.assertRaises(ValueError):
                arch.add('CAPHL','2016',[0]*131,'2026-12-24')
            arch.save()
            restored=a.Archive(p)
            self.assertEqual(restored.index()['locations'][0][-2:],[202,203])
            self.assertEqual(next(restored.todo({}))[0][0],'JBRIK')
            self.assertEqual(restored.rows['CAPHL'][0:2],[None,0])
            self.assertEqual(len(restored.rows['CAPHL']),683)
            self.assertEqual(restored.index()['ready'],1)
            self.assertEqual(restored.index()['complete'],0)
            path=p/'data/HL.json'
            data=a.load(path)
            data['rows']['CAPHL'][100]=4
            a.write(path,data)
            with self.assertRaises(ValueError):
                a.Archive(p)

    def test_stop_on_rejection(self):
        state={'charges':[{'days':100000,'until':2200000000,'run':'1-1'}],'failed':{}}
        arch=unittest.mock.Mock()
        arch.todo.return_value=[(['JBRIK'],'2016'),(['CAPHL'],'2016')]
        with patch.object(a.vc,'query',side_effect=a.vc.Stop('Provider HTTP 403')) as api:
            self.assertEqual(a.collect(arch,state,'1-1'),0)
            self.assertTrue(state['blocked'])
            api.assert_called_once()
            with self.assertRaises(ValueError):
                a.collect(arch,state,'1-1')
