"""Run: python3 -m unittest discover -s audio"""
import unittest

from sampler import pedal_up_after, release_tau

PEDAL = [{"time": 1.0, "down": True}, {"time": 3.0, "down": False}, {"time": 5.0, "down": True}]


class PedalTest(unittest.TestCase):
    def test_key_released_without_pedal_stops_at_release(self):
        self.assertEqual(pedal_up_after(PEDAL, 0.5), 0.5)
        self.assertEqual(pedal_up_after(PEDAL, 4.0), 4.0)

    def test_key_released_under_pedal_rings_until_pedal_lifts(self):
        self.assertEqual(pedal_up_after(PEDAL, 2.0), 3.0)

    def test_pedal_never_lifted_rings_to_end(self):
        self.assertIsNone(pedal_up_after(PEDAL, 6.0))

    def test_no_pedal_events(self):
        self.assertEqual(pedal_up_after([], 2.0), 2.0)

    def test_high_notes_ring_longer_than_mid_notes(self):
        self.assertGreater(release_tau(96), release_tau(60))
        self.assertGreater(release_tau(40), release_tau(80))


if __name__ == "__main__":
    unittest.main()
