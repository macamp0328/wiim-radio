# Code reviews run on Claude Sonnet 5.6

- Changed: `Claude PR Review` now names its model, Claude Sonnet 5.6. It named none before, so it used the review action's own default, Sonnet 5.5.
- Changed: the Gemini reviewer's Claude fallback (off unless an `ANTHROPIC_API_KEY` is set) moves from Sonnet 4.6 to Sonnet 5.6, with room for the new model to think, and it no longer posts a review that was cut short.
