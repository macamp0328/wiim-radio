# The public site's build is tried before a merge

- Changed: the checks now build the public site's page too, into a throwaway folder, so a change that would only have failed while the site was being put up fails on the pull request instead (#500).
