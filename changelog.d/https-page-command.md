# The HTTPS setup page names a command that works

- Fixed: the HTTPS setup page (`/https`) told you to check the certificate fingerprint with a command that stopped existing when the code moved into packages in v26. It now shows `python3 -m house.tls status`, in both places.
- Fixed: the YouTube setup instructions printed in the terminal pointed at a missing script too. They now say `python3 -m onair.youtube setup --port 8377`.
- New: a test reads every `python3 ...` command mentioned in the pages, the tools' own messages, the README, the agent guides and the GitHub workflows, and fails if one names a script or module that is not there.
