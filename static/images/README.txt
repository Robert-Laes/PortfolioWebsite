Drop your pictures in this folder and refresh the site. No code changes needed.

Name each file after the slot it fills, then add .jpg, .jpeg, .png or .webp:

  portrait.jpg                   portrait in the About section

  <project-slug>-1.jpg           first picture, also used behind the project's tab
  <project-slug>-2.jpg           second picture in the project's slider
  <project-slug>-3.jpg           and so on, one per caption in content.py

A project's slug is its short file name. It comes from the "slug" in
content.py, or from the title if there isn't one ("Heat pipe test rig"
becomes heat-pipe-test-rig). To see every project's slug, and how many of
its pictures were found, run:

  python PortfolioWebsite.py --check

Example: static/images/ariel-test-jig-1.jpg

While the site runs locally, a project with no pictures also shows the
file names it's waiting for. Landscape images around 1600 x 1000 px work
best. Keep each file under 500 KB if you can, so the page stays fast.

Optional: put a PDF at static/resume.pdf and a "Download resume" button appears.
