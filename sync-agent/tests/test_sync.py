"""Uji ketahanan sync tanpa MT5 dan tanpa jaringan. Jalankan: python -m unittest discover -s sync-agent/tests"""
import os
import sys
import tempfile
import types
import unittest
from pathlib import Path

os.environ["JURNAL_DATA_DIR"] = tempfile.mkdtemp()
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sync_agent as s  # noqa: E402


class MT5Palsu:
    def __init__(self, gagal):
        self.gagal, self.n = gagal, 0

    def initialize(self, **_):
        self.n += 1
        return self.n > self.gagal

    def last_error(self):
        return (-10005, "IPC timeout")

    def shutdown(self):
        pass


class Ketahanan(unittest.TestCase):
    def setUp(self):
        self._tidur, self._req, self._run = s.time.sleep, s.requests.request, s.subprocess.run
        s.time.sleep = lambda _: None
        s.subprocess.run = lambda *a, **k: None

    def tearDown(self):
        s.time.sleep, s.requests.request, s.subprocess.run = self._tidur, self._req, self._run

    def test_mt5_pulih_setelah_gagal_sesaat(self):
        m = MT5Palsu(2)
        s.hubungkan_mt5(m, {})
        self.assertEqual(m.n, 3)

    def test_mt5_gagal_terus_tetap_dilaporkan(self):
        with self.assertRaises(RuntimeError):
            s.hubungkan_mt5(MT5Palsu(9), {})

    def test_supabase_diulang(self):
        urut = [s.requests.Timeout(), types.SimpleNamespace(status_code=503), types.SimpleNamespace(status_code=200)]

        def palsu(*_, **__):
            x = urut.pop(0)
            if isinstance(x, Exception):
                raise x
            return x
        s.requests.request = palsu
        self.assertEqual(s.http("GET", "x").status_code, 200)

    def test_galat_4xx_tidak_diulang(self):
        n = []
        s.requests.request = lambda *_, **__: n.append(1) or types.SimpleNamespace(status_code=401)
        s.http("GET", "x")
        self.assertEqual(len(n), 1)

    def test_sl_tidak_hilang_di_sync_berikutnya(self):
        class SB:
            def select(self, _):
                return [{"position_id": 78, "sl": None, "tp": None}, {"position_id": 78, "sl": 3721, "tp": 3470}, {"position_id": 78, "sl": 3700, "tp": 3470}]

        mt5 = types.SimpleNamespace(history_orders_get=lambda **_: [types.SimpleNamespace(time_setup=1, position_id=78, ticket=78, sl=0.0, tp=0.0)])
        log = s.sltp_from_log(SB(), "akun", [78])
        h = s.position_hints(mt5, 78, {}, log)          # catatan sementara sudah kosong
        self.assertEqual((h.sl, h.tp), (3721.0, 3470.0))


if __name__ == "__main__":
    unittest.main()
