# One code reviewer: Claude Sonnet 5.6, on the membership

- Changed: `Claude PR Review` now names its model, Claude Sonnet 5.6. It named none before, so it used the review action's own default, Sonnet 5.5.
- New: when Claude cannot review a pull request (the membership's limit is used up, say), a comment there says so and how to ask again, and the check still passes, so nobody waits for a review that is not coming.
- Removed: the Gemini reviewer, whose free quota was too small to be useful, and its pay-per-use Claude fallback. Reviews never cost anything beyond the membership.
