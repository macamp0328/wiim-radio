"""Shared by the tests of tools/try_station.py and tools/try_keys.py: a stand-in for a real speaker.

Not a test file itself (its name does not start with test_)."""


class Streamer:
    """A stand-in for one WiiM, keeping a list of what was done to it."""

    def __init__(self, name, ip, model, log, state="stop", volume=40, muted=False, master=None, followers=()):
        self.name, self.ip, self.model, self.log = name, ip, model, log
        self.state, self.volume, self.muted, self.master, self.followers = state, str(volume), muted, master, list(followers)
        self.position, self.uri, self.deaf, self.stuck = 0, "", False, False
        self.joining = None          # a streamer that joins this one once it plays, as auto-join does

    def status(self):
        return {"state": self.state, "volume": self.volume, "muted": self.muted}

    def leader_ip(self):
        return self.master

    def follower_ips(self):
        return self.followers

    def set_mute(self, muted):
        self.log.append(f"{self.name} mute {muted}")
        if not self.deaf:
            self.muted = muted

    def api(self, command):
        self.log.append(f"{self.name} {command}")
        self.volume = command.rsplit(":", 1)[1]

    def play_url(self, url, title=""):
        self.log.append(f"{self.name} play")
        self.state, self.uri = "play", url
        if self.joining:
            self.followers = self.followers + [self.joining]

    def release(self, ip):
        self.log.append(f"{self.name} release {ip}")
        self.followers = [f for f in self.followers if f != ip]

    def stop(self):
        self.log.append(f"{self.name} stop")
        if not self.stuck:
            self.state = "stop"

    def _api_json(self, command):
        self.position += 900
        return {"status": self.state, "curpos": str(self.position)}

    def current_uri(self):
        return self.uri
