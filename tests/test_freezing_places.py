"""Offline integrity checks for the fixed national directory."""
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'scripts'))
import freezing_places as f


class CommunityTests(unittest.TestCase):
    def test_directory(self):
        rows = json.loads(f.OUT.read_text(encoding='utf-8'))
        self.assertGreater(len(rows),14000)
        self.assertEqual([r[0] for r in rows[:len(f.ANCHORS)]], f.ANCHORS)
        self.assertEqual(len(rows),len({r[0] for r in rows}))
        self.assertEqual(len(rows),len({(r[3],r[4]) for r in rows}))
        for abbr in f.REGIONS.values():
            self.assertGreaterEqual(sum(r[2]==abbr for r in rows[:450]),10)
        seen = {}
        for ident,name,province,lat,lon in rows:
            self.assertRegex(ident,'^[A-Z]{5}$')
            self.assertTrue(name.strip() and province in f.REGIONS.values())
            self.assertTrue(41 < lat < 84 and -142 < lon < -52)
            group = seen.setdefault((province,f.key(name)),[])
            for y,x in group:
                self.assertGreaterEqual(f.distance(lat,lon,y,x),12)
            group.append((lat,lon))

    def test_current_settlement_scope(self):
        self.assertFalse(f.TERMS.intersection({'Former First Nation Village','Neighbourhood',
            'Abandoned Locality','Post Office','Vacated or Seasonal Settlement','Railway Point'}))
        self.assertIn('Hamlet',f.TERMS)
        self.assertIn('Northern Village',f.TERMS)
        self.assertEqual(f.key('Québec'),f.key('QUEBEC'))


if __name__ == '__main__':
    unittest.main()
