import unittest
from retire import BASE, paths, retire_network


class Retirement(unittest.TestCase):
    def setUp(self):
        sid = 'aabbcc112233'
        self.order = paths(sid)
        self.live = dict(zip(self.order, '12345'))
        self.r = dict(session=sid, cleanupApproved=True, createdIds=self.live.copy())
        self.deleted = []

    def request(self, method, url):
        self.assertTrue(url.startswith(BASE))
        p = url[len(BASE):]
        if method == 'GET':
            if p not in self.live:
                return 404, {}
            return 200, dict(name=p.split('/')[-1], id=self.live[p])
        self.assertEqual(method, 'DELETE')
        self.deleted.append(p)
        return 200, dict(status='DONE', name='op', targetId=self.live.pop(p))

    def test_order_and_absence(self):
        retire_network(self.r, self.request, lambda rest: tuple(self.live) == rest)
        self.assertEqual(self.deleted, self.order)
        self.assertFalse(self.live)

    def test_freeze_or_collision(self):
        with self.assertRaises(ValueError):
            retire_network(self.r, self.request, lambda rest: False)
        self.live[self.order[-1]] = '999'
        with self.assertRaises(ValueError):
            retire_network(self.r, self.request, lambda rest: True)
        self.assertFalse(self.deleted)

    def test_partial_cleanup_stops(self):
        with self.assertRaises(ValueError):
            retire_network(self.r, self.request, lambda rest: len(rest) == 5)
        self.assertEqual(self.deleted, self.order[:1])

    def test_no_shared_target(self):
        self.r['createdIds']['global/networks/default'] = '7'
        with self.assertRaises(ValueError):
            retire_network(self.r, self.request, lambda rest: True)
        self.assertFalse(self.deleted)
