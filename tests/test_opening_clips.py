import random
import tempfile
import unittest
from pathlib import Path

from tools import opening_clips

RATE = 16000                                   # bytes a second at 128 kbps
FRAME = b"\xff\xfb\x90\x64"                    # an MPEG-1 layer III header: 128 kbps, 44.1 kHz


def sound(seconds, seed):
    """MP3 frames of made-up audio, different for every seed."""
    rnd = random.Random(seed)
    return b"".join(FRAME + bytes(rnd.randrange(255) for _ in range(413)) for _ in range(int(seconds * RATE / 417)))


def cut(live, start, end):
    """Whole frames of the broadcast between two times."""
    return live[int(start * RATE / 417) * 417:int(end * RATE / 417) * 417]


class Comparing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.live = sound(40, 1)
        cls.clip = sound(6, 2)

    def said(self, one, two, one_elapsed=15.0, two_elapsed=15.0):
        return opening_clips.said(opening_clips.pair(one, two, one_elapsed, two_elapsed))

    def test_a_burst_of_live_sound_is_no_clip(self):
        # both are sent 5 s of the past; the second connects 10 s after the first
        self.assertTrue(self.said(cut(self.live, 0, 20), cut(self.live, 10, 30)).startswith("clear"))

    def test_the_same_clip_on_both(self):
        said = self.said(self.clip + cut(self.live, 0, 20), self.clip + cut(self.live, 10, 30), 21, 21)
        self.assertIn("same opening, 6 s", said)

    def test_a_clip_on_the_second_alone(self):
        said = self.said(cut(self.live, 0, 20), self.clip + cut(self.live, 10, 30), 15, 15)
        self.assertIn("own opening on the second, 6 s", said)
        self.assertIn("extra ahead on the second", said)

    def test_a_clip_sent_at_once_to_the_first_alone(self):
        said = self.said(self.clip + cut(self.live, 0, 20), cut(self.live, 10, 30))
        self.assertIn("extra ahead on the first, 6 s", said)

    def test_no_shared_sound_cannot_be_told(self):
        self.assertIn("cannot be told apart", self.said(sound(20, 3), sound(20, 4)))

    def test_a_file_put_in_is_found_across_rounds(self):
        found = opening_clips.repeated(sound(5, 5) + self.clip, self.clip + sound(5, 6), 2 * RATE)
        self.assertGreaterEqual(found, len(self.clip))
        self.assertEqual(opening_clips.repeated(sound(10, 7), sound(10, 8), 2 * RATE), 0)

    def test_silence_is_not_a_file_put_in(self):
        silence = (FRAME + bytes(413)) * 200
        self.assertEqual(opening_clips.repeated(silence, silence, 2 * RATE), 0)


class Plan(unittest.TestCase):
    def test_two_addresses_stay_within_twelve_connections(self):
        found = opening_clips.streams("KALX 90.7", 5)
        self.assertEqual(len(found), 2)
        self.assertEqual(2 * sum(len(rounds) for _, _, rounds in found), 12)

    def test_recordings_stay_out_of_the_repository(self):
        with self.assertRaises(SystemExit):
            opening_clips.record(Path(opening_clips.ROOT, "clips"), ["KALX 90.7"])

    def test_a_folder_with_recordings_is_not_written_over(self):
        for name in ("old--1--first.audio", "old--1--first.json"):
            with tempfile.TemporaryDirectory() as folder:
                Path(folder, name).write_bytes(b"")
                with self.assertRaisesRegex(SystemExit, "use an empty folder"):
                    opening_clips.record(Path(folder), ["KALX 90.7"])


if __name__ == "__main__":
    unittest.main()
