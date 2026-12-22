# The new page loads a little less

- Changed: the new page at `/next/` no longer carries the made-up sample data, so its first load is
  about 14 KB smaller when compressed (#137). Its test bench of pieces (`#/bench`) is no longer there;
  it stays in the development server.
- Fixed: on that bench, a station played on This phone no longer stays on "Tuning in" for good (#128).
