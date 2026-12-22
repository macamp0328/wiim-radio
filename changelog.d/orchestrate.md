# One conversation to run the issue list

- New: `/orchestrate` works through the GitHub issues with cheaper worker sessions. You give go or no-go on each issue and answer every question in one conversation, as multiple choice, with design options drawn.
- Changed: in such a run, a pull request is merged for you once its checks pass and its review is clean. Changes to playback or presets still wait for your yes.
- Changed: agents may test on the real streamers without asking, muted, and put things back afterwards. Say when you are using the system and they hold off. Lasting preset changes still ask first.
