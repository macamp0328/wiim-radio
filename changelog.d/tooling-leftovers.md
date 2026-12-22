# Small tooling fixes from the redesign reviews

- Fixed: `dev.py check` now reinstalls the new page's packages when they no longer match its lockfile, not only when they are missing (part of #108).
- Fixed: in a copy with no `.git` folder, the file scan no longer walks through installed packages (part of #108).
- Changed: the docs and help now say `dev.py check` is offline once `web/` is installed.
