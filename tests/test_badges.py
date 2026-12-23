"""The Christmas tree badge (issue #34), on made-up song logs."""
import csv
import os
import sys
import unittest
from collections import Counter
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from onair import badges, christmas_songs            # noqa: E402

NOW = datetime(2026, 12, 22, 12, 0).timestamp()      # local time, as the season is read
CAROL = "Silent Night"
PLAIN = "Blue Monk"


def log(titles, at=NOW, gap=240):
    """A made-up song log, newest first, one song every `gap` seconds."""
    return [{"seen": round(at - i * gap), "station": "Test FM", "title": t, "artist": "Somebody"}
            for i, t in enumerate(titles)]


def mix(merry, plain):
    return log([CAROL] * merry + [PLAIN] * plain)


class WordTests(unittest.TestCase):
    def merry(self, **entry):
        return badges.is_christmas(entry)

    def test_titles_and_albums_that_say_it(self):
        for title in ("All I Want for Christmas Is You", "Feliz Navidad", "Jingle Bell Rock",
                      "Santa Claus Is Comin' to Town", "The First Noël", "Last Christmas (Remastered)",
                      "Sleigh Ride", "Rudolph the Red-Nosed Reindeer", "Santa\u2019s Coming for Us"):
            self.assertTrue(self.merry(title=title), title)
        self.assertTrue(self.merry(title="Skating", album="A Charlie Brown Christmas"))

    def test_near_words_that_are_not(self):
        for title in ("Holiday", "Santa Monica", "Santa Fe", "Silent Lucidity", "Noelle's Song",
                      "Jingle Jangle", "Winter", "Snow (Hey Oh)", "Roman Holiday"):
            self.assertFalse(self.merry(title=title), title)
        self.assertFalse(self.merry(title=PLAIN, artist="Christmas and the Carols"))

    def test_apples_genre(self):
        for genre in ("Holiday", "Christmas", "Christmas: Pop"):
            self.assertTrue(self.merry(title=PLAIN, genre=genre), genre)
        for genre in ("Jazz", "Holiday: Hanukkah", ""):
            self.assertFalse(self.merry(title=PLAIN, genre=genre), genre)


    def test_listed_carols_and_songs_in_any_spelling(self):
        for title in ("O Come All Ye Faithful", "Oh, Come All Ye Faithful!", "What Child Is This?",
                      "We Three Kings (Remastered)", "Carol of the Bells - 2004 Remaster",
                      "O Tannenbaum", "It\u2019s the Most Wonderful Time of the Year",
                      "Little Saint Nick", "Run Rudolph Run", "Mele Kalikimaka (feat. Somebody)",
                      "Jingle-Bells", "Noel Nouvelet", "No\u00ebl Blanc", "Santa\x92s on His Way", "Santa Clause Goes Straight to the Ghetto"):
            self.assertTrue(self.merry(title=title), title)

    def test_an_ordinary_title_needs_the_artist_or_album_to_agree(self):
        for title, artist in (("Joy to the World", "Nat King Cole"), ("River", "Joni Mitchell"),
                              ("2000 Miles", "The Pretenders"), ("December", "Earth Wind & Fire"),
                              ("Purple Snowflakes", "Gaye, Marvin")):
            self.assertTrue(self.merry(title=title, artist=artist), title)
        for title, artist in (("Joy To The World", "Three Dog Night"), ("River", "Leon Bridges"),
                              ("December", "Collective Soul"), ("Skating", "The Spinners")):
            self.assertFalse(self.merry(title=title, artist=artist), title)

    def test_an_album_named_for_a_carol(self):
        self.assertTrue(self.merry(title="Shine a Light", album="O Come All Ye Faithful"))
        for album in ("River", "How to Make Gravy", "Holiday"):
            self.assertFalse(self.merry(title="Blue", album=album), album)
        self.assertFalse(self.merry(title="Solitude", album="The Billie Holiday Album"))

    def test_a_name_noel_and_a_sleigh_that_is_not_a_ride(self):
        for entry in ({"album": "Noel Gallagher\u2019s High Flying Birds"}, {"title": "Noel's Lament"},
                      {"title": "Dog Sleigh"}):
            self.assertFalse(self.merry(**{"title": PLAIN, **entry}), entry)
        for title in ("The First Noel", "Noel, Noel", "Noel Noel", "Cabaret Noel: A Broadway Cares",
                      "Sleigh Ride", "The First Noel - Remastered", "The First Noel - Live",
                      "The First Noel feat. Somebody", "The First Noel Medley", "The First Nowell",
                      "Noel - 2004 Remaster"):
            self.assertTrue(self.merry(title=title), title)


class MissesSeenOnAirTests(unittest.TestCase):
    """Issue #243: songs on the stations' playlists of 22 Dec 2026 that had no tree."""

    def merry(self, title, artist="Somebody", album=""):
        return badges.is_christmas({"title": title, "artist": artist, "album": album})

    def test_each_one_now_counts(self):
        for title, artist, album in (
                ("Do You Hear What I Hear?", "Bing Crosby", ""),
                ("A Holly & Ivy Calypso", "West Edge String Quartet", ""),
                ("Brazilian Sleigh Bells", "Ferrante & Teicher", ""),
                ("Parade Of The Wooden Soldiers", "Esquivel", ""),
                ("Light Of The Stable", "Emmylou Harris", ""),
                ("Careless Santa", "They Might Be Giants", "Holidayland"),
                ("Santa Lost A Ho", "The Christmas Jug Band", ""),
                ("Santafly", "Martin Mull", ""), ("Santa is A Spy (feat. Nur-D)", "Chaz Kangas", ""),
                ("Soul Santa", "Brook Benton", "Jolly Old Soul"), ("Dear Santa", "Rotten Frank", ""),
                ("I Like Santa", "Odd Shaped Head", ""), ("Wife Swappin Santa", "The Von Zippers", ""),
                ("At War With Santa", "Angry Raindeer", ""), ("Merry Twist-mas", "The Marcels", ""),
                ("Baby in the Hay", "Fruit Bats", ""), ("Old Fashioned Holiday", "Andrean van Kampen", ""),
                ("Put A Bow On It (Holidays Are Hard)", "Brittany Ann Tranbaugh", ""),
                ("Joy To The World", "Aretha Franklin", "89.3 Holiday Disc"),
                ("My Favorite Things feat. Aby Wolf", "The New Standards", ""),
                ("25th December", "Everything But The Girl", ""),
                ("Bring The Torch", "Eric Tingstad & Nancy Rumbel", ""),
                ("Everyday Will Be Like a Holiday", "William Bell", ""),
                ("Good Morning Blues", "Ella Fitzgerald", ""),
                ("Shortest Day of the Year", "Superchunk", ""), ("Socks", "JD McPherson", ""),
                ("Carol: Lullay, lullay: Als I lay on Yoolis Night", "Anonymous 4", "")):
            self.assertTrue(self.merry(title, artist, album), title)

    def test_the_same_titles_by_others_and_near_words_do_not(self):
        for title, artist in (("25th December", "Somebody"), ("Good Morning Blues", "Count Basie"),
                              ("Socks", "Somebody"), ("Holiday Road", "Matt Pond PA"),
                              ("Song For A Winter's Night", "The Pines"), ("Santa Monica", "Everclear"),
                              ("Jingle Jangle", "The Penguins"), ("Ring My Bell", "Anita Ward")):
            self.assertFalse(self.merry(title, artist), title)


class ListTests(unittest.TestCase):
    """christmas_songs.py as a list."""

    def test_no_title_is_listed_twice(self):
        # the second line would silently take the first one's place
        for listed in (christmas_songs.SONGS, christmas_songs.NOT_SONGS):
            keys = [badges.song_key(line.split("|")[0]) for line in listed.splitlines()
                    if line.strip() and not line.startswith("#")]
            self.assertEqual([k for k, n in Counter(keys).items() if n > 1], [])

    def test_songs_the_words_would_count_that_are_not_christmas(self):
        for entry in ({"title": "All My Christmases Came at Once", "artist": "Bee Gees"},
                      {"title": "Monster Mash", "artist": "Bobby Pickett", "album": "Christmas Party"},
                      {"title": "Up On The Roof", "artist": "Laura Nyro",
                       "album": "Christmas And The Beads Of Sweat"}):
            self.assertFalse(badges.is_christmas(entry), entry["title"])
        for album in ("Christmas & The Beads Of Sweat", "Christmas and the Beads of Sweat (Remastered)",
                      "Christmas And The Beads Of Sweat - 2008 Remaster"):
            self.assertFalse(badges.is_christmas({"title": "Up On The Roof", "album": album}), album)


class MessiahTests(unittest.TestCase):
    """Handel's Messiah: the Christmas part and the Hallelujah chorus, not the Passion or Easter."""

    HANDEL = "George Frideric Handel"

    def merry(self, title, artist=HANDEL, album="Academy of Ancient Music"):
        return badges.is_christmas({"title": title, "artist": artist, "album": album})

    def test_the_christmas_part(self):
        for title in ("Messiah: For Unto Us a Child is Born", "Messiah: Glory to God", "Messiah: Hallelujah",
                      "Hallelujah Chorus", "Messiah: Comfort Ye... Every Valley", "Messiah: Rejoice Greatly",
                      "Messiah: And the Glory of the Lord", "Messiah: Pastoral Symphony",
                      "Messiah, HWV 56: Part I. There were shepherds abiding in the field",
                      "Messiah: Thus Saith the Lord", "Messiah: But Who May Abide",
                      "Messiah: And He Shall Purify", "Messiah: For Behold, Darkness Shall Cover the Earth",
                      "Messiah: Then Shall the Eyes of the Blind", "Messiah: Come Unto Him",
                      "Messiah: Sinfony", "Messiah: Overture",
                      "Messiah: And Lo, the Angel of the Lord Came Upon Them",
                      "Messiah: And Suddenly There Was With the Angel", "Messiah, Pt. 1", "Messiah: Pt 1",
                      "Messiah: Part 1", "Messiah", "The Messiah", "Messiah, HWV 56 (highlights)",
                      "Handel's Messiah"):
            self.assertTrue(self.merry(title), title)
        self.assertTrue(self.merry("Glory to God", "London Symphony Chorus", "Handel: Messiah"))
        self.assertTrue(self.merry("For Unto Us a Child Is Born", "Somebody", ""))

    def test_the_passion_and_easter_parts_do_not(self):
        for title in ("Messiah: I Know That My Redeemer Liveth", "Messiah: The Trumpet Shall Sound",
                      "Messiah: Worthy Is the Lamb; Amen", "Messiah: Behold the Lamb of God",
                      "Messiah: He Was Despised", "Messiah: All We Like Sheep", "Messiah: Part II",
                      "Messiah: Part III", "Messiah: Pt. 2",
                      "Messiah: Come unto Me"):
            self.assertFalse(self.merry(title), title)

    def test_near_misses_that_are_not_handels_messiah(self):
        for title, artist, album in (
                ("Hallelujah", "Jeff Buckley", "Grace"), ("Hallelujah", "Leonard Cohen", ""),
                ("Glory to God", self.HANDEL, "Joshua"), ("Water Music: Suite No. 1", self.HANDEL, ""),
                ("Sugah Daddy", "D'Angelo and The Vanguard", "Black Messiah"),
                ("Messiah", "Phoenix", ""), ("Glory to God", "Somebody", "Messiah")):
            self.assertFalse(self.merry(title, artist, album), title)


class SongOnNowTests(unittest.TestCase):
    """Issue #243: the tree for the song on the card, however few songs the station has played."""

    def worn(self, info, stale=False, at=NOW, had=()):
        return badges.with_song_on(had, info, stale, at)

    def test_one_christmas_song_is_enough(self):
        self.assertEqual(self.worn({"title": CAROL}),
                         [{"id": "christmas", "name": "Christmas music",
                           "reason": "The song on now is Christmas music"}])

    def test_other_cards_earn_none(self):
        self.assertEqual(self.worn({"title": PLAIN}), [])
        self.assertEqual(self.worn({"title": "The Christmas Show", "kind": "programme"}), [])
        self.assertEqual(self.worn({"note": "Feed unavailable"}), [])
        self.assertEqual(self.worn({"title": CAROL}, stale=True), [])
        self.assertEqual(self.worn({}), [])

    def test_only_in_season(self):
        self.assertEqual(self.worn({"title": CAROL}, at=datetime(2027, 1, 7, 12).timestamp()), [])

    def test_a_station_that_has_the_tree_keeps_the_one_it_had(self):
        had = badges.station_badges(mix(6, 4), NOW)
        for info in ({"title": CAROL}, {"title": PLAIN}):
            self.assertEqual(self.worn(info, had=had), had)


# Real plays of December 2026, labelled by hand (issue #219): titles, artists and albums from the
# stations' public playlists and, in the first file, the dashboard's /api/history.
# The first file is the one the rule was improved against; the second was set aside and only
# scored. The third is the season's plays up to 22 Dec 2026, every station's, read once by Claude
# sessions (issue #249), "unsure" where they could not tell; it scores as neither. These are the Christmas songs the rule is known to miss. A wrong tree is worse than a
# missing one, so no play labelled "no" may count.
KNOWN_MISSES = {
    # a title the station misspelt
    "christmas_plays_season.tsv": {"It`s The Most Wonderfule Time Of The Year"},
    "christmas_plays.tsv": {
        "baby jesus us nobody's baby now", "Better Than Snow",
        "Bunny & Skully", "Come Thou Fount of Every Blessing",
        "Holiday Blues", "Home Alone: Main Title (Somewhere In My Memory)",
        "Linus And Lucinda", "Linus and Lucy", "Manchester Orchestra", "March of the Wooden Soldiers",
        "Presents", 
        "That Holiday Feeling", "Theres No Place Like Home", "There\x92s No Place Like Home", "Under Any Limb"},
    "christmas_plays_held_back.tsv": {
        "Il Est Ne Le Divin Enfant", "Mr. Grinch", "Santa T te- -T te",
        "Sugar Rum Cherry (Dance Of The Sugar Plu", "Ugly Sweater Blues"},
}


class LabelledPlayTests(unittest.TestCase):
    def test_no_wrong_hits_and_no_new_misses(self):
        for name, known in KNOWN_MISSES.items():
            path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data", name)
            with open(path, encoding="utf-8", newline="") as f:
                rows = list(csv.DictReader(f, delimiter="\t", quoting=csv.QUOTE_NONE))
            self.assertGreater(len(rows), 500, name)
            wrong = [r["title"] for r in rows if r["christmas"] == "no" and badges.is_christmas(r)]
            self.assertEqual(wrong, [], name)
            missed = {r["title"] for r in rows if r["christmas"] == "yes" and not badges.is_christmas(r)}
            self.assertEqual(missed - known, set(), name)


class RuleTests(unittest.TestCase):
    def test_six_of_ten_puts_it_up_and_five_does_not(self):
        self.assertEqual(badges.station_badges(mix(6, 4), NOW),
                         [{"id": "christmas", "name": "Christmas music",
                           "reason": "6 of the last 10 songs were Christmas music"}])
        self.assertEqual(badges.station_badges(mix(5, 5), NOW), [])

    def test_it_stays_until_well_below(self):
        had = badges.station_badges(mix(6, 4), NOW)
        for merry in (5, 4):
            self.assertTrue(badges.station_badges(mix(merry, 10 - merry), NOW, had), merry)
        self.assertEqual(badges.station_badges(mix(3, 7), NOW, had), [])

    def test_too_few_songs_say_nothing(self):
        self.assertEqual(badges.station_badges(mix(4, 0), NOW), [])
        self.assertTrue(badges.station_badges(mix(5, 0), NOW))
        self.assertEqual(badges.station_badges([], NOW), [])

    def test_last_nights_songs_do_not_count(self):
        old = log([CAROL] * 10, at=NOW - badges.RECENT - 1)
        self.assertEqual(badges.station_badges(old, NOW, [{"id": "christmas"}]), [])
        self.assertEqual(badges.station_badges(log([PLAIN] * 2) + old, NOW), [])

    def test_the_stations_start_time_counts_before_when_it_was_seen(self):
        stuck = [dict(e, started=NOW - 8 * 3600) for e in mix(10, 0)]
        self.assertEqual(badges.station_badges(stuck, NOW), [])

    def test_programmes_are_not_songs(self):
        shows = [dict(e, kind="programme") for e in log(["The Christmas Show"] * 10)]
        self.assertEqual(badges.station_badges(shows, NOW), [])
        self.assertEqual(badges.station_badges(shows[:5] + mix(4, 0), NOW), [])

    def test_only_the_last_ten_count(self):
        self.assertEqual(badges.station_badges(log([PLAIN] * 10 + [CAROL] * 10, gap=60), NOW), [])

    def test_only_in_season(self):
        for day, up in ((datetime(2026, 11, 19, 12), False), (datetime(2026, 11, 20, 12), True),
                        (datetime(2027, 1, 6, 12), True), (datetime(2027, 1, 7, 12), False),
                        (datetime(2026, 7, 25, 12), False)):
            at = day.timestamp()
            self.assertEqual(bool(badges.station_badges(log([CAROL] * 8, at=at), at)), up, day)


if __name__ == "__main__":
    unittest.main()
