# Claude reviews every push to a pull request

- Changed: Claude now reviews every push to a pull request. Before, it skipped pushes that only changed docs or only merged `main` in, and pushes whose checks failed.
- Changed: the review starts at the same time as the checks, so it arrives sooner.
- Fixed: code could go in without a review when its checks failed, or another push followed quickly, and that next push only merged `main` in.
