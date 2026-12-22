# The budget alert counts only what On Air uses

- Fixed: in an AWS account with other things in it, the $1 alert went off for those and then said nothing about On Air. It
  now counts only the kinds of service On Air uses. Running `python3 -m hosted.deploy first` again changes the alert
  without asking for the email address (#94).
- New: the going-live list says how to sign in to AWS on a Mac that already has keys for another project.
