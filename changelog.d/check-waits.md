# A check or a trial waits as the dashboard does

- Fixed: while the Mac's dashboard was waiting after Spinitron's "too many requests", `dashboard.py --check`
  and a trial dashboard asked its pages anyway. Both now read the dashboard's list, without changing it, and
  wait too. The check marks what it did not ask `--` with how long is left, and does not count it as a
  failure (#525).
