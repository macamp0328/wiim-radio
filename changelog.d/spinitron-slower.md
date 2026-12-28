# Spinitron is asked less often once it has refused us

- Changed: after Spinitron says "too many requests", KXLU, WMSE and KALX are each asked about every 3 minutes
  instead of every minute, until 6 hours pass with no refusal. A song on those three may show up to 3 minutes
  late in that time, and a short one may be missed. WMSE's stream is still read every minute (#489).
- Fixed: a second refusal in that time now waits twice as long, and not the same 10 minutes again (#489).
