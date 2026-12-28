"""Offline tests for tools/try_station.py. The streams are made up and the streamers are fakes: nothing
here opens a connection or touches a real speaker."""
import email.message
import io
import math
import os
import signal
import ssl
import sys
import unittest
import urllib.error
from contextlib import redirect_stdout
from unittest import mock

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fake_streamers import Streamer              # noqa: E402
from hosted import check_site                  # noqa: E402
from house import wiim                         # noqa: E402
from tools import muted, try_station as ts     # noqa: E402

URL = "https://example.org/live"


def mp3(frames: int, fill: int = 0) -> bytes:
    """128 kbps, 44.1 kHz stereo MPEG-1 layer III: 417 bytes a frame."""
    return (b"\xff\xfb\x90\x00" + bytes([fill]) * 413) * frames


def adts(frames: int, rate_index: int = 4, length: int = 372, channels: int = 2) -> bytes:
    head = bytes([0xFF, 0xF1, 0x40 | rate_index << 2 | channels >> 2, (channels & 3) << 6 | length >> 11,
                  length >> 3 & 0xFF, (length & 7) << 5 | 0x1F, 0xFC])
    return (head + bytes(length - 7)) * frames


def streaminfo(rate: int = 44100, channels: int = 2, bits: int = 16) -> bytes:
    packed = rate << 44 | (channels - 1) << 41 | (bits - 1) << 36
    return bytes(10) + packed.to_bytes(8, "big") + bytes(16)


def flac(frames: int, size: int = 1000) -> bytes:
    out = b"fLaC" + b"\x80\x00\x00\x22" + streaminfo()
    for number in range(frames):
        head = bytes([0xFF, 0xF8, 0xC9, 0x18, number])        # 4096 samples, 44.1 kHz, frame `number`
        out += head + bytes([ts._crc8(head)]) + bytes(size - 6)
    return out


def ogg_page(samples: int, body: bytes) -> bytes:
    lacing = [255] * (len(body) // 255) + [len(body) % 255]
    return b"OggS\x00\x00" + samples.to_bytes(8, "little", signed=True) + bytes(12) + bytes([len(lacing)]) + bytes(lacing) + body


def headers(**found) -> email.message.Message:
    out = email.message.Message()
    for name, value in found.items():
        out[name.replace("_", "-")] = value
    return out


def opened(data: bytes, status: int = 200, piece: int = 7000, **found) -> ts.Opened:
    stream = io.BytesIO(data)
    return ts.Opened(status, headers(**found), lambda most: stream.read(min(most, piece)), lambda: None)


def laced(audio: bytes, step: int, title: str) -> bytes:
    """Audio with the stream's own text laid into it every `step` bytes."""
    text = f"StreamTitle='{title}';".encode()
    text += bytes(-len(text) % 16)
    out = b""
    for at in range(0, len(audio), step):
        out += audio[at:at + step]
        if at + step <= len(audio):
            out += bytes([len(text) // 16]) + text
    return out


class FrameTests(unittest.TestCase):
    def test_mp3_is_counted_from_its_frames(self):
        found = ts.measure(b"junk\xff\xfb" + mp3(100))
        self.assertEqual((found.codec, found.rate, found.channels, found.start), ("MP3", 44100, 2, 6))
        self.assertAlmostEqual(found.kbps, 127.7, delta=0.5)
        self.assertEqual(ts.quality(found), "128k MP3")

    def test_aac_and_he_aac(self):
        found = ts.measure(adts(100))
        self.assertEqual((found.codec, found.rate, ts.quality(found)), ("AAC", 44100, "128k AAC"))
        found = ts.measure(adts(100, rate_index=7, length=186))          # a 22.05 kHz core
        self.assertEqual((found.codec, found.rate, ts.quality(found)), ("HE-AAC", 44100, "32k HE-AAC"))

    def test_a_capture_that_starts_and_ends_inside_a_frame(self):
        found = ts.measure(adts(50)[100:-100])
        self.assertEqual((found.codec, found.start), ("AAC", 272))

    def test_native_flac(self):
        found = ts.measure(flac(20))
        self.assertEqual((found.codec, found.rate, found.channels, found.bits), ("FLAC", 44100, 2, 16))
        self.assertAlmostEqual(found.kbps, 1000 * 8 / (4096 / 44100) / 1000, delta=0.1)
        self.assertEqual(ts.quality(found), "FLAC 16-bit")

    def test_flac_in_ogg(self):
        first = b"\x7fFLAC\x01\x00\x00\x01fLaC\x00\x00\x00\x22" + streaminfo(48000, 2, 24)
        data = ogg_page(0, first) + b"".join(ogg_page(4800 * n, bytes(2000)) for n in range(1, 6))
        found = ts.measure(data)
        self.assertEqual((found.codec, found.rate, found.bits), ("FLAC", 48000, 24))
        self.assertAlmostEqual(found.kbps, len(ogg_page(1, bytes(2000))) * 8 / 0.1 / 1000, delta=0.1)

    def test_what_is_not_sound(self):
        for data in (b"", b"<html>nothing here</html>" * 100, b"\xff" * 5000, b"fLaC", b"OggS" + bytes(40), flac(1)):
            self.assertIsNone(ts.measure(data), data[:20])


class ListenTests(unittest.TestCase):
    def listen(self, data, **found):
        web = ts.Web(python=lambda url, sent, seconds: opened(data, piece=999, **found))
        return ts.listen(web, URL, 5)

    def test_the_stream_is_asked_for_from_its_first_byte(self):
        sent = []
        ts.listen(ts.Web(python=lambda url, headers, seconds: sent.append(headers) or opened(mp3(10))), URL, 5)
        self.assertEqual(sent[0]["Range"], "bytes=0-")

    def test_the_text_is_taken_back_out_of_the_audio(self):
        audio = mp3(100)
        heard = self.listen(laced(audio, 8192, "Low - Sunflower"), icy_metaint="8192")
        self.assertEqual(heard.audio, audio)
        self.assertEqual((heard.titles, heard.carries_text), (["Low - Sunflower"], True))

    def test_an_advert_the_text_marks(self):
        # WNXP's preroll, 23 Dec 2026: no title, and a mark beside it.
        heard = self.listen(laced(mp3(100), 8192, "';adw_ad='true"), icy_metaint="8192")
        self.assertEqual((heard.titles, heard.advert), ([], True))
        self.assertFalse(self.listen(laced(mp3(100), 8192, "Low - Sunflower"), icy_metaint="8192").advert)

    def test_a_server_with_no_text(self):
        heard = self.listen(mp3(10))
        self.assertEqual((len(heard.audio), heard.titles, heard.carries_text), (4170, [], False))


class OpeningTests(unittest.TestCase):
    def heard(self, audio):
        return ts.Heard(audio, [], False)

    def test_two_openings_alike_are_a_clip(self):
        clip, live, later = mp3(400, 1), mp3(400, 2), mp3(400, 3)
        found = ts.measure(clip)
        seconds, to_the_end = ts.same_opening(self.heard(clip + live), self.heard(clip + later), found)
        self.assertAlmostEqual(seconds, len(clip) * 8 / (found.kbps * 1000), delta=0.1)
        self.assertFalse(to_the_end)
        self.assertEqual(ts.same_opening(self.heard(clip + live), self.heard(clip), found)[1], True)
        self.assertLess(ts.same_opening(self.heard(live), self.heard(later), found)[0], ts.SAME_CLIP_SECONDS)

    def test_a_header_every_connection_gets_is_not_a_clip(self):
        one, two = flac(20), flac(20, size=1100)
        self.assertLess(ts.same_opening(self.heard(one), self.heard(two), ts.measure(one))[0], 0.5)


class LoudnessTests(unittest.TestCase):
    def test_the_reference_tone(self):
        # BS.1770: a full-scale 997 Hz sine in one channel reads -3.01 LUFS.
        tone = [math.sin(2 * math.pi * 997 * n / 48000) for n in range(48000)]
        self.assertAlmostEqual(ts.lufs([tone], 48000), -3.01, delta=0.05)

    def test_silence_has_none_and_a_mac_without_afconvert_measures_nothing(self):
        self.assertIsNone(ts.lufs([[0.0] * 48000], 48000))
        with mock.patch.object(ts.shutil, "which", return_value=None):
            self.assertIsNone(ts.loudness(mp3(10), ts.measure(mp3(10))))


class HueTests(unittest.TestCase):
    def test_fifteen_degrees_from_every_station_and_round_the_top(self):
        self.assertEqual(ts.free_hues({1: 100}), [(115, 85)])
        self.assertEqual(ts.free_hues({1: 5, 2: 180}), [(20, 165), (195, 350)])

    def test_a_slot_gives_up_its_hue_and_minds_its_neighbours(self):
        self.assertEqual(ts.free_hues({1: 100, 2: 200}, slot=2), [(120, 80)])


class WebTests(unittest.TestCase):
    refusal = urllib.error.URLError(ssl.SSLError("handshake failure"))

    def test_curl_takes_over_where_python_cannot_shake_hands(self):
        python = mock.Mock(side_effect=self.refusal)
        web = ts.Web(python=python, curl=lambda *a: opened(mp3(10)))
        self.assertEqual(len(ts.listen(web, URL, 5).audio), 4170)
        self.assertIn("handshake failure", web.python_fails)
        ts.listen(web, URL, 5)
        self.assertEqual(python.call_count, 1)

    def test_a_server_that_is_simply_down_is_not_a_python_finding(self):
        web = ts.Web(python=mock.Mock(side_effect=urllib.error.URLError("refused")), curl=mock.Mock())
        with self.assertRaises(urllib.error.URLError):
            web.open(URL, {}, 5)
        self.assertEqual(web.python_fails, "")

    def test_a_certificate_that_stops_curl_too_is_not_called_python_s_alone(self):
        web = ts.Web(python=mock.Mock(side_effect=self.refusal), get=mock.Mock(side_effect=ssl.SSLError("expired")),
                     curl=mock.Mock(side_effect=OSError("curl could not connect either")))
        said = []
        ts.report(URL, web, say=said.append, sleep=lambda s: None)
        text = "\n".join(said)
        self.assertIn("curl could not either", text)
        self.assertNotIn("curl was used instead", text)

    def test_the_browser_check_is_check_site_s_and_works_through_curl(self):
        web = ts.Web(get=mock.Mock(side_effect=ssl.SSLError("handshake failure")),
                     curl=lambda *a: opened(mp3(10), Content_Type="audio/mpeg"))
        self.assertEqual(check_site.stream(URL, web.get), "")
        self.assertTrue(web.python_fails)

    def test_curl_s_answer_is_read_with_its_headers(self):
        answer = b"HTTP/1.1 302 Found\r\nLocation: /x\r\n\r\nICY 200 OK\r\ncontent-type: audio/mpeg\r\nicy-metaint: 16\r\n\r\nsound"
        process = mock.Mock(stdout=io.BytesIO(answer))
        with mock.patch.object(ts.subprocess, "Popen", return_value=process) as ran:
            got = ts.open_curl(URL, {"User-Agent": "x"}, 5)
        self.assertEqual((got.status, got.headers.get("Content-Type"), got.read(100)), (200, "audio/mpeg", b"sound"))
        self.assertEqual(ran.call_args[0][0][-2:], ["--url", URL])
        got.close()
        process.kill.assert_called_once()


class ReportTests(unittest.TestCase):
    def test_the_report(self):
        data = laced(mp3(600), 8192, "Low - Sunflower")

        def python(url, sent, seconds):
            return opened(data, icy_metaint="8192")

        web = ts.Web(python=python, get=lambda url, headers=None, most=0: check_site.Reply(
            200, {"Content-Type": "audio/mpeg"}, b"x", 0.0))
        said = []
        with mock.patch.object(ts, "loudness", return_value=-13.0):
            self.assertTrue(ts.report(URL, web, say=said.append, sleep=lambda s: None))
        text = "\n".join(said)
        for expected in ("Chrome on Android", "Safari on iPhone", "128k MP3", "-13.0 LUFS", "Low - Sunflower",
                         "Opening clip (#250): YES", "Free hues"):
            self.assertIn(expected, text)

    def test_a_stream_that_is_not_there(self):
        web = ts.Web(python=mock.Mock(side_effect=OSError("down")), get=mock.Mock(side_effect=OSError("down")))
        said = []
        self.assertFalse(ts.report(URL, web, say=said.append, sleep=lambda s: None))
        self.assertIn("Audio: not heard", "\n".join(said))


class WiimTests(unittest.TestCase):
    def setUp(self):
        self.log = []
        self.leader = Streamer("Leader", "10.0.0.1", "WiiM_Pro", self.log, volume=100)
        self.mini = Streamer("Mini", "10.0.0.2", "Muzo_Mini", self.log, volume=35)
        patcher = mock.patch.object(ts.time, "sleep")
        patcher.start()
        self.addCleanup(patcher.stop)

    def go(self):
        said = []
        result = ts.try_on_wiim(URL, self.leader, [self.leader, self.mini], say=said.append)
        return result, said

    def assert_as_before(self):
        self.assertEqual((self.leader.state, self.leader.muted, self.leader.volume, self.mini.muted, self.mini.volume),
                         ("stop", False, "100", False, "35"))

    def test_muted_first_played_and_put_back(self):
        result, _ = self.go()
        self.assertTrue(result.startswith("plays on Leader"), result)
        play = self.log.index("Leader play")
        for before in ("Leader mute True", "Mini mute True", "Mini setPlayerCmd:vol:0"):
            self.assertLess(self.log.index(before), play)
        self.assertEqual(self.log.count("Mini mute True"), 2)                   # checked again after play
        self.assertNotIn("Leader setPlayerCmd:vol:0", self.log)                 # a Pro's volume is left alone
        self.assertLess(self.log.index("Leader stop"), self.log.index("Leader mute False"))
        self.assert_as_before()

    def test_refused_while_in_use(self):
        for change in ({"state": "play"}, {"state": "pause"}, {"master": "10.0.0.9"}):
            self.setUp()
            vars(self.mini).update(change)
            with self.assertRaises(muted.Refused):
                self.go()
            self.assertEqual(self.log, [], change)
        self.setUp()
        self.leader.followers = ["10.0.0.3"]          # one that could not be muted
        with self.assertRaises(muted.Refused) as refused:
            self.go()
        self.assertNotIn("10.0.0", str(refused.exception))

    def test_nothing_is_played_where_the_mute_does_not_hold(self):
        self.mini.deaf = True
        with self.assertRaises(muted.Refused):
            self.go()
        self.assertNotIn("Leader play", self.log)
        self.assertEqual(self.mini.volume, "35")

    def test_put_back_after_an_error_or_ctrl_c(self):
        for error in (wiim.WiiMError("gone"), KeyboardInterrupt()):
            self.setUp()
            self.leader._api_json = mock.Mock(side_effect=error)
            before = signal.getsignal(signal.SIGINT)
            with self.assertRaises(type(error)):
                self.go()
            self.assert_as_before()
            self.assertEqual(signal.getsignal(signal.SIGINT), before)

    def test_put_back_when_the_terminal_closes_or_the_process_is_killed(self):
        for number in (signal.SIGHUP, signal.SIGTERM):
            self.setUp()
            before = signal.getsignal(number)
            self.leader._api_json = lambda command, sent=number: signal.raise_signal(sent)
            with self.assertRaises(KeyboardInterrupt):
                self.go()
            self.assert_as_before()
            self.assertEqual(signal.getsignal(number), before)

    def test_a_leader_that_will_not_stop_stays_muted(self):
        self.leader.stuck = True
        _, said = self.go()
        self.assertTrue(self.leader.muted and self.mini.muted)
        self.assertIn("left muted", "\n".join(said))

    def test_a_start_slower_than_the_whole_wait(self):
        times = iter((0, 10))
        said = ts.try_on_wiim(URL, self.leader, [self.leader, self.mini], say=lambda line: None, clock=lambda: next(times))
        self.assertTrue(said.startswith("NOT PLAYING"), said)
        self.assert_as_before()

    def test_played_but_not_all_put_back_is_no_success(self):
        def refuse(command):
            if command.endswith(":35"):
                raise wiim.WiiMError("busy")
            Streamer.api(self.mini, command)
        for how in ({"api": refuse}, {"api": lambda command: setattr(self.mini, "volume", "0")}):
            self.setUp()
            vars(self.mini).update(how)
            result, _ = self.go()
            self.assertTrue(result.startswith("NOT ALL PUT BACK"), result)
            self.assertIn("plays on Leader", result)
        self.setUp()
        late = Streamer("Late", "10.0.0.3", "Muzo_Mini", self.log, volume=55)
        self.leader.joining = late.ip
        self.leader.release = mock.Mock(side_effect=wiim.WiiMError("busy"))
        with mock.patch.object(ts, "report", return_value=True), redirect_stdout(io.StringIO()) as said, \
                mock.patch.object(muted, "find_streamers", return_value=(self.leader, [self.leader, self.mini, late])):
            self.assertEqual(ts.main([URL, "--wiim"]), 1)
        self.assertIn("NOT ALL PUT BACK", said.getvalue())

    def test_no_address_is_ever_said(self):
        self.leader.name = self.leader.ip
        result, _ = self.go()
        self.assertNotIn("10.0.0", result)

    def test_a_streamer_that_joins_meanwhile_is_muted_released_and_put_back(self):
        for waiting in (True, False):          # one that was on already, and one switched on during the test
            self.setUp()
            late = Streamer("Late", "10.0.0.3", "Muzo_Mini", self.log, volume=55)
            devices = [self.leader, self.mini] + ([late] if waiting else [])
            self.leader.joining = late.ip
            result = ts.try_on_wiim(URL, self.leader, devices, say=lambda line: None, find=lambda ip, found=late: found)
            self.assertTrue(result.startswith("plays"), result)
            self.assertIn("Late setPlayerCmd:vol:0", self.log)
            self.assertEqual(self.leader.followers, [])
            self.assertLess(self.log.index("Leader release 10.0.0.3"), self.log.index("Late mute False"))
            self.assertEqual((late.muted, late.volume), (False, "55"))
            self.assert_as_before()

    def test_a_joiner_that_will_not_mute_stops_the_test(self):
        late = Streamer("Late", "10.0.0.3", "Muzo_Mini", self.log, volume=55)
        late.deaf = True
        self.leader.joining = late.ip
        with self.assertRaises(muted.Refused):
            ts.try_on_wiim(URL, self.leader, [self.leader, self.mini], say=lambda line: None, find=lambda ip: late)
        self.assertLess(self.log.index("Leader stop"), self.log.index("Leader release 10.0.0.3"))

    def test_a_follower_from_before_is_not_released(self):
        self.leader.followers = [self.mini.ip]
        self.go()
        self.assertEqual(self.leader.followers, [self.mini.ip])

    def test_the_leader_may_be_named_by_its_address(self):
        with mock.patch.object(muted.wiim, "remembered", return_value=[]), \
                mock.patch.object(muted.wiim, "probe_known", return_value=[self.mini, self.leader]), \
                mock.patch.object(muted.config, "read_config", return_value={"leader": "10.0.0.1"}):
            self.assertIs(muted.find_streamers()[0], self.leader)

    def test_only_with_the_flag(self):
        with mock.patch.object(ts, "report", return_value=True), mock.patch.object(muted, "find_streamers") as found, \
                mock.patch("builtins.print"):
            self.assertEqual(ts.main([URL]), 0)
        found.assert_not_called()


if __name__ == "__main__":
    unittest.main()
