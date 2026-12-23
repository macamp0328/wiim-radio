"""The cover art matcher scored against real plays: 95 songs the stations without art of their own
had played on 22 Dec 2026, with what MusicBrainz answered for each (tests/art_plays.json, trimmed
to what the matcher reads; no images). `sleeve` is the release group that should be shown, "" for
none. A change to the matching that moves any of them has to be looked at, sleeve by sleeve.
`remixes` are plays of 23 Dec 2026 whose feed named a remix, kept apart from that score."""
import json
import unittest
from pathlib import Path
from unittest import mock

from onair import art

DATA = json.loads(Path(__file__).with_name("art_plays.json").read_text(encoding="utf-8"))


def credits(names: list) -> list:
    return [{"name": name} for name in names]


def recordings(trimmed: list) -> dict:
    return {"recordings": [
        {"title": title, "artist-credit": credits(credit), "disambiguation": disambiguation,
         "releases": [{"title": release, "status": status, "date": date, "artist-credit": credits(by) or None,
                       "release-group": {"id": group, "primary-type": kind, "secondary-types": secondary}}
                      for group, release, kind, secondary, status, by, date in releases]}
        for title, credit, disambiguation, releases in trimmed]}


class RealPlays(unittest.TestCase):
    def found(self, play: dict) -> str:
        song = art.Song(play["artist"], play["title"], play["album"])
        answers = [recordings(search) for search in play["searches"]]
        with mock.patch.object(art, "search", side_effect=answers), \
             mock.patch.object(art, "has_sleeve", lambda url: url.split("/")[-2] not in DATA["no_sleeve"]):
            url = "" if play.get("composer") else art.find(song)
            return url.split("/")[-2] if url else ""

    def test_every_play_gets_the_sleeve_it_should_or_none(self):
        for play in DATA["songs"]:
            with self.subTest(f"{play['artist']}: {play['title']}"):
                self.assertEqual(self.found(play), play["sleeve"])

    def test_a_remix_gets_its_own_sleeve_or_none(self):
        for play in DATA["remixes"]:
            with self.subTest(f"{play['artist']}: {play['title']}"):
                self.assertEqual(self.found(play), play["sleeve"])

    def test_the_score_the_readme_gives(self):
        self.assertEqual((len(DATA["songs"]), sum(bool(p["sleeve"]) for p in DATA["songs"]),
                          sum(bool(p.get("composer")) for p in DATA["songs"])), (95, 64, 8))


if __name__ == "__main__":
    unittest.main()
