# Two fetches may meet

- Fixed: waiting for a deploy no longer fails, and the dashboard no longer reports a problem, because two sessions asked GitHub for the newest version at the same moment. The one that lost tries again a second later, up to twice (#324).
