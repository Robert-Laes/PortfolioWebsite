The solid-colour .jpg files in this folder are PLACEHOLDERS, not real photos.

They exist so you can see how the photo features look and behave:
  - the  <  >  arrows and the "1 / 3" counter
  - hovering a photo to enlarge the band
  - clicking a photo to open it full screen
  - the photo showing faintly behind the project's tab in the strip

Slot 1 is steel blue, slot 2 is kapton brown, slot 3 is teal, so it is obvious
which photo you are looking at while you cycle through them.

BEFORE YOU PUSH TO GITHUB, delete every placeholder you have not replaced:

  del static\images\*-1.jpg static\images\*-2.jpg static\images\*-3.jpg

Then add your real photos using the same names, for example
static/images/cubesat-thermal-model-1.jpg. Run

  python PortfolioWebsite.py --check

to list every project's slug and see how many of its photos were found.

The three Blue Sky Spectroscopy projects have no placeholders on purpose: they
are marked as under NDA in content.py, so they show no photo band at all.
