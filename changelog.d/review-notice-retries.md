# Claude review check no longer goes red on a GitHub hiccup

- Fixed: when GitHub failed to list a pull request's comments, the Claude review check could fail after Claude had already posted its review (#170). It now tries three times, and if GitHub still will not say, it logs that and passes without posting a notice.
