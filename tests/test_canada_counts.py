from datetime import date, timedelta
import sys
from pathlib import Path
import unittest
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import canada_counts as c

class TestCanada(unittest.TestCase):
    def test_periods(self):
        periods=sorted(c.PERIODS)
        self.assertEqual(sum(map(c.size,periods)),20788)
        for a,b in zip(periods,periods[1:]):
            self.assertEqual(c.limits(a)[1]+timedelta(days=1),c.limits(b)[0])
        self.assertLess(sum(map(c.size,periods))*len(c.PILOT),400000)

    def test_all_months(self):
        for period in c.PERIODS:
            a,b=c.limits(period)
            days=[dict(datetime=(a+timedelta(days=d)).isoformat(),tempmin=-1,tempmax=1)
                  for d in range(c.size(period))]
            data=dict(latitude=53,longitude=-111,days=days)
            place=['ABCDE','Here','AB',53,-111]
            values=c.summarize(data,place,period)
            c.check_block(values,period)
            self.assertEqual(sum(values),c.size(period))
            days[0]['tempmax']=0
            days.pop()
            changed=c.summarize(data,place,period)
            self.assertEqual(changed[0],30)
            self.assertIsNone(changed[-1])
            with self.assertRaises(ValueError):
                c.check_block([False]*len(values),period)

    def test_cutoff(self):
        with patch.object(c,'STOP',date.min),patch.object(c,'build_opener') as api:
            with self.assertRaisesRegex(c.Stop,'period has ended'):
                c.query([],c.PERIODS[0],{})
            api.assert_not_called()

    @patch.object(c,'STOP',date.max)
    def test_quota(self):
        with patch.dict(c.os.environ,{'VISUAL_CROSSING_API_KEY':'stub'}),patch.object(c,'build_opener') as api:
            with self.assertRaises(c.Stop):
                c.query(['ABCDE','Here','AB',53,-111],c.PERIODS[0],dict(used=99,limit=100,until=1e20))
            api.assert_not_called()
