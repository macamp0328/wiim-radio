# The release job keeps its push key away from the new page's build

- Changed: the release job builds the new page with packages from npm, which is other people's code. That build now runs walled off from the rest of the job, as a throwaway user that cannot read the key that can push to `main`, see the checkout, or leave anything behind for a later step to run. The key is also no longer saved on the job's disk. (#107)
- Changed: if that walled-off space cannot be set up, the page is not built at all: the release still goes out, the old build stays, and the job ends red, as with any failed build.
