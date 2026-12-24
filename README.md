# Robert Laes - Portfolio (UNDER DEVELOPMENT)

A one-page portfolio with a live orbit simulation behind it.

**Everything you would want to change is in `content.py`.** Edit a string, save,
refresh the browser. You should not need to touch the HTML, CSS or JavaScript.

---

## Running it on your own machine

First time only:

```bash
py -m venv .venv
.venv\Scripts\activate
pip install flask
```

Every time after that:

```bash
.venv\Scripts\activate
python PortfolioWebsite.py
```

Then open <http://127.0.0.1:5000>. Leave it running; after you edit
`content.py`, just refresh the page.

To stop it, press `Ctrl+C` in the terminal.

---

## Where things live

| File | What is in it |
|---|---|
| `content.py` | **All text, projects, skills, education, contact details.** This is the one you edit. |
| `static/images/` | Photos. |
| `static/Robert_Laes_Resume.pdf` | Your resume. |
| `PortfolioWebsite.py` | Wiring. Rarely needs changing. |
| `templates/` | Page structure. |
| `static/style.css` | Colours, spacing, fonts. |
| `static/sim.js` | The orbit simulation. |
| `static/app.js` | Menus, project strip, photo viewer. |

---

## Common edits

### Change any wording on the site

Open `content.py` and look in `TEXT`. It is grouped by where the words appear:
`hero`, `work`, `education`, `about`, `contact`, `readout`, `footer` and
`not_found`. For example, to change the Work heading:

```python
"work": {
    "heading": "Selected work",      # <- change this
```

### Add a project

Add a block to the `PROJECTS` list in `content.py`. Order in the list is the
order of the tabs, so put your strongest work first.

```python
{
    "title": "Full project title",
    "short": "Short title for the tab",
    "cat": "Spacecraft",             # the small label above the tab title
    "org": "AlbertaSat",             # optional
    "role": "Thermal Team Lead",     # optional
    "blurb": "One or two sentences on what it was.",
    "bullets": [
        "What you actually did.",
        "Another thing you did.",
    ],
    "skills": ["Heat transfer", "Python"],   # must match names in SKILLS
    "captions": ["First photo", "Second photo", "Third photo"],
},
```

Then run the checker below to confirm the skill names match.

### Add photos to a project

Each project has a `slug`, which is made from its title automatically. Run:

```bash
python PortfolioWebsite.py --check
```

It prints the exact filenames each project is looking for, like
`static/images/cubesat-thermal-model-1.jpg`. Save your photos under those names
in `static/images/`. One caption per photo, in the `captions` list.

If a project has no photos yet, the site shows a neat placeholder instead —
nothing breaks.

### Mark a project as confidential

Add `"nda": True`. A small lock appears on its tab, and where the photos would
be you get a lock and one line. The write-up still shows in full.

### Add or remove a skill

Edit `SKILLS` in `content.py`. Skills are grouped under headings; the groups are
what the **All skills** dropdown shows. A skill that no project uses is simply
not displayed, so you can leave spares in the list.

Project `skills` lists must use these exact names. Capitals and spaces do not
matter, spelling does. `--check` tells you if one does not match.

### Change education, awards, coursework

`EDUCATION` in `content.py`.

### Change your email addresses or links

`SITE` in `content.py`:

```python
"emails": [
    ("University", "laes@ualberta.ca"),   # the first one is the main contact
    ("Personal", "robert.laes7@gmail.com"),
],
"linkedin": "...",
"github": "...",
```

### Swap your resume

Replace `static/Robert_Laes_Resume.pdf` with your new one, keeping the same
filename. The Resume button in the top bar appears automatically when that file
exists and disappears when it does not.

### Add your portrait

Save a photo as `static/images/portrait.jpg`. The About section switches to a
two-column layout with the portrait on the left. Without it, the text and
languages sit side by side instead. Portrait orientation works best (4:5).

---

## Checking your work

```bash
python PortfolioWebsite.py --check
```

This prints every project, the photo filenames it expects and how many it found,
and every skill grouped by heading. At the end it says either
`All skill names match.` or lists the ones that do not. Run it after editing
`content.py`.

---

## Before publishing

- Delete the placeholder images if they are still there:

  ```bash
  del static\images\*-1.jpg, static\images\*-2.jpg, static\images\*-3.jpg
  ```

- Run `--check` and confirm no skill-name errors.
- Open the page and the menu on a phone-sized window.

---

## Notes

- The orbit simulation computes real positions from the date and time in the
  visitor's browser. Nothing is pre-recorded, and no data is sent anywhere.
- The site collects nothing: no forms, no accounts, no tracking, no cookies.
