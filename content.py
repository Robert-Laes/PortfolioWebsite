"""All portfolio content lives in this file. Edit it and refresh the browser.

Writing rule for this file: short sentences, active voice, real examples.

HOW TO ADD A PROJECT
  1. Copy the template at the top of PROJECTS, paste it where you want the
     project to appear (the list order is the order of the project tabs),
     and remove the leading "# " from each line.
  2. Fill in the title, blurb and bullets.
  3. List its skills by name, exactly as they're written in SKILLS below
     (capitals and extra spaces don't matter). The skill map draws the
     links for you.
  4. Run  python PortfolioWebsite.py --check  to list every project with its
     skills and pictures, and catch any skill name that doesn't match.

HOW TO REMOVE A PROJECT
  Delete its { ... } block from PROJECTS. Skills that no other project uses
  drop off the site on their own, so you never have to clean up SKILLS.

HOW TO ADD A SKILL
  Add its name under a group in SKILLS (or start a new group), then list it
  in a project's "skills". If you type a skill in a project that isn't in
  SKILLS, the site still runs: it shows the skill under "Other" and prints a
  warning with the closest match, so you can fix a typo or add it properly.

PICTURES
  Images are never listed by filename. Each project gets a short name (its
  "slug"), made from the title unless you set one: "Ex-Alta 3 thermal model"
  becomes "ex-alta-3-thermal-model". Add static/images/<slug>-1.jpg, -2.jpg
  and so on (.jpeg, .png and .webp also work). --check prints each slug.
  Keep a project's slug the same if you rename it, so its pictures still match.
"""
from markupsafe import Markup


def _g(lo, hi):
    """Render 'G ≈ lo–hi W/K' as math notation (MathML)."""
    return Markup(
        "<math><mi>G</mi><mo>≈</mo><mn>{}</mn><mo>–</mo><mn>{}</mn>"
        "<mspace width=\"0.2em\"></mspace><mtext>W/K</mtext></math>"
    ).format(lo, hi)


# Outside websites the site links to. Change a link here and it changes everywhere.
LINKS = {
    "AlbertaSat": "https://albertasat.ca/",
    "Ex-Alta 3": "https://albertasat.ca/ex-alta-3/",
    "ARIEL": "https://www.esa.int/Science_Exploration/Space_Science/Ariel",
}


def _a(text, key):
    """A link to one of the LINKS above, opening in a new tab."""
    return Markup('<a href="{}" target="_blank" rel="noopener noreferrer">{}</a>').format(LINKS[key], text)


SITE = {
    "name": "Robert Laes",
    "headline": "I build thermal models and test hardware for spacecraft.",
    "intro": Markup(
        "Mechanical engineering student at the University of Alberta. I lead the thermal "
        "team on {}'s Ex-Alta 3 CubeSat and build cryogenic test hardware for {} "
        "at Blue Sky Spectroscopy."
    ).format(_a("AlbertaSat", "AlbertaSat"), _a("ESA's ARIEL mission", "ARIEL")),
    "open_to": "Available May 2027 for a 4 to 12 month aerospace internship or co-op.",
    "about": [
        "I like work I can hold. What I enjoy most is the full design cycle, from CAD "
        "and analysis through machining, assembly and test. Student teams gave me that "
        "early, first on STARR's rocket and now leading thermal on AlbertaSat's Ex-Alta 3.",
        "I want a career in Canadian aerospace. Outside work I hike, rock climb, "
        "ride and fix my own bike, play guitar and chess, and read aerospace "
        "history. I'm also learning French.",
    ],
    # Fill these in and the buttons appear in the Contact section.
    # (label, address) pairs; the first is the one used for "Get in touch".
    "emails": [
        ("University", "laes@ualberta.ca"),
        ("Personal", "robert.laes7@gmail.com"),
    ],
    "linkedin": "https://www.linkedin.com/in/robert-laes",
    "github": "https://github.com/Robert-Laes",
    "repo": "https://github.com/Robert-Laes/PortfolioWebsite",
}

# Skills, grouped under the headings shown in the "All skills" list.
# Projects refer to skills by these exact names (capitals and spaces don"t matter).
# A skill no project uses is simply not shown.
SKILLS = {
    "Thermal and space": [
        "Spacecraft thermal control",
        "Heat transfer",
        "Contact conductance",
        "Orbital mechanics",
    ],
    "Analysis": [
        "Ansys Thermal Desktop",
        "Modal FEA in Ansys Mechanical",
        "Hand calculations",
        "Literature review",
    ],
    "Design and fabrication": [
        "SolidWorks (CSWA)",
        "Autodesk Fusion",
        "AutoCAD",
        "GD&T to ASME Y14.5-2018",
        "CAM and CNC machining",
        "3D printing",
        "Design for manufacturing",
        "Carbon fibre fabrication",
    ],
    "Test and electrical": [
        "Thermal vacuum testing",
        "Cryogenic testing",
        "Vacuum and leak testing",
        "PLC programming",
        "Sensors and gauges",
        "Wiring and fault tracing",
        "KiCad schematics",
        "ASTM field testing",
    ],
    "Software": [
        "Python",
        "Flask",
        "JavaScript",
        "Excel",
    ],
}

PROJECTS = [
    # Order = order of the project tabs. Strongest aerospace work first, AlbertaSat
    # and Blue Sky alternating, tested hardware before analysis, non-aerospace last.
    # ---- Template: copy this block, paste it into the list, remove the "# ". ----
    # Only "title" is required. Everything else is optional.
    # {
    #     "title": "Project title",               # full title, shown on the panel
    #     "short": "Short name",                  # tab label (defaults to the title)
    #     "cat": "Design",                        # Spacecraft, Test, Design, Field or Software
    #     "org": "AlbertaSat",                    # dates come from EXPERIENCE when org matches
    #     "role": "Thermal Team Lead",
    #     "blurb": "One or two sentences on what it is and why it mattered.",
    #     "skills": ["Python", "Heat transfer"],  # names from SKILLS below
    #     "bullets": [
    #         "What I did, with a real number or result.",
    #     ],
    #     "captions": ["Photo 1 caption", "Photo 2 caption"],  # one per picture slot
    #     "links": [("Link text", "https://...")],  # optional buttons; use LINKS["ARIEL"] etc.
    #     "context": "A short note on the team or mission behind the project.",
    #     "nda": True,                           # hides the photo band and shows "Hardware photos withheld under NDA."
    #                                            # (or give your own wording: "nda": "Photos withheld at the client's request.")
    #     "context_title": "About the team",  # the toggle's label (defaults to "Background")
    #     "slug": "project-title",               # optional; set it to keep picture names fixed
    # },
    {
        "slug": "cubesat-thermal-model",
        "title": "Ex-Alta 3 thermal model",
        "short": "Ex-Alta 3 thermal model",
        "cat": "Spacecraft",
        "org": "AlbertaSat",
        "role": "Thermal Team Lead",
        "blurb": (
            "I model Ex-Alta 3, AlbertaSat's next CubeSat, to find its hottest and coldest "
            "orbits. I presented the results to the Canadian Space Agency at the Critical Design Review."
        ),
        "skills": ["Spacecraft thermal control", "Heat transfer", "Ansys Thermal Desktop", "AutoCAD", "Orbital mechanics"],
        "bullets": [
            "I build the satellite geometry in AutoCAD and run finite-difference thermal simulations in Ansys Thermal Desktop.",
            "I run orbital cases to find the worst hot and cold conditions, then check each component against its temperature limits.",
            "I work with subsystem leads to fit thermal control features into their designs.",
            "I presented the hot and cold cases at the satellite's CDR for the CSA. The satellite is now in assembly, integration and test, and is planned to launch in 2027 on a SpaceX Falcon 9 into a sun-synchronous orbit.",
            "When Thermal Desktop froze on a read-only file, I traced it to a crashed acad.exe process that still held the file lock.",
        ],
        "context_title": "About AlbertaSat and Ex-Alta 3",
        "context": Markup(
            "{} is the University of Alberta's student satellite team. Students design, build "
            "and test its satellites, and the team launched Alberta's first satellite, Ex-Alta 1, in 2017. "
            "Ex-Alta 3 is a 3U CubeSat, about 10 × 10 × 34 cm, designed and built by students under the "
            "Canadian Space Agency's CubeSats Initiative. It will carry a fluxgate magnetometer to measure "
            "magnetic fields in the ionosphere and the Iris multispectral imager to map snow and ice."
        ).format(_a("AlbertaSat", "AlbertaSat")),
        "captions": ["Thermal model overview", "Hot and cold case results", "CDR slide"],
        "model3d": True,
        "track": ("ex3", "Track Ex-Alta 3 in the orbit view"),
        "links": [("Ex-Alta 3 on AlbertaSat's site", LINKS["Ex-Alta 3"])],
    },
    {
        "slug": "ariel-test-jig",
        "title": "ARIEL test jigs and resonance check",
        "nda": True,
        "short": "ARIEL test jigs",
        "cat": "Design",
        "org": "Blue Sky Spectroscopy",
        "role": "Mechanical engineering co-op",
        "blurb": (
            "The cryostat's cryocooler and compressor vibrate at fixed frequencies. I designed "
            "and machined six jigs for ARIEL testing and used FEA to keep their natural modes "
            "away from those frequencies, so vibration doesn't show up as measurement noise."
        ),
        "skills": ["Modal FEA in Ansys Mechanical", "Python", "Autodesk Fusion", "CAM and CNC machining", "GD&T to ASME Y14.5-2018", "Cryogenic testing"],
        "bullets": [
            "I modelled the jigs in Autodesk Fusion, wrote the CAM toolpaths and made them on the CNC mill and lathe.",
            "I ran modal FEA in Ansys Mechanical, scripted in Python, and compared each jig's natural frequencies with the cryocooler and compressor driving frequencies.",
            "I drew the parts to ASME Y14.5-2018.",
            "The jigs hold ARIEL cryoharnesses and heatsinks during cryogenic tests.",
        ],
        "context_title": "About the ARIEL mission",
        "context": Markup(
            "{} (Atmospheric Remote-sensing Infrared Exoplanet Large-survey) is ESA's mission "
            "to study the atmospheres of about a thousand planets orbiting other stars: what "
            "they're made of, their clouds, and how their weather changes. It's planned to launch "
            "in 2031 on Ariane 6 from Europe's Spaceport in French Guiana, into a halo orbit around "
            "Sun–Earth L2."
        ).format(_a("ARIEL", "ARIEL")),
        "track": ("ariel", "Track ARIEL in the orbit view"),
        "captions": ["Jig CAD", "Mode shape", "Machined jig"],
        "model3d": True,
        "links": [("ARIEL at ESA", LINKS["ARIEL"])],
    },
    {
        "slug": "tvac-recommissioning",
        "title": "Thermal vacuum chamber, back in service",
        "short": "TVAC chamber",
        "cat": "Test",
        "org": "AlbertaSat",
        "role": "Thermal Team Lead",
        "blurb": (
            "I brought AlbertaSat's thermal vacuum chamber back online, automated its "
            "thermal cycles and cut about two hours of manual work from every test."
        ),
        "skills": ["Thermal vacuum testing", "PLC programming", "Sensors and gauges", "Vacuum and leak testing", "Wiring and fault tracing"],
        "bullets": [
            "I wrote the PLC code that runs the chamber's thermal cycles.",
            "The old setup logged thermocouples by screen-capturing the control software. I moved logging into the PLC's own memory, which saves about 2 hours per test and removes copying errors.",
            "I traced a dead Granville-Phillips 307 ion gauge to charred pins 13 and 14 and a failed grid circuit, after I tested the cable and found it sound.",
            "When a short tripped a fuse and cut power during testing, I followed the wiring back until I found it.",
        ],
        "captions": ["TVAC chamber", "PLC logging setup", "Thermocouple data"],
    },
    {
        "slug": "overpressure-valve",
        "title": "Vacuum-rated overpressure valve",
        "nda": True,
        "short": "Overpressure valve",
        "cat": "Design",
        "org": "Blue Sky Spectroscopy",
        "role": "Mechanical engineering co-op",
        "blurb": (
            "A cryostat needs a safe way to vent if pressure builds. I designed, "
            "prototyped and machined a relief valve that fits the cryostat's tight space."
        ),
        "skills": ["Autodesk Fusion", "Hand calculations", "3D printing", "CAM and CNC machining", "GD&T to ASME Y14.5-2018", "Vacuum and leak testing", "Cryogenic testing"],
        "bullets": [
            "I designed the valve in Autodesk Fusion around off-the-shelf parts.",
            "I sized the release spring by hand calculation.",
            "I 3D printed prototypes to check fit, then machined the final part and drew it to ASME Y14.5-2018.",
        ],
        "captions": ["Valve assembly", "Spring sizing", "3D-printed prototype"],
        "model3d": True,
    },
    {
        "slug": "cryostat-rewiring",
        "title": "Cryostat rewiring and leak testing",
        "nda": True,
        "short": "Cryostat rewiring",
        "cat": "Test",
        "org": "Blue Sky Spectroscopy",
        "role": "Mechanical engineering co-op",
        "blurb": (
            "I rewired a large-volume cryostat to get it ready for ARIEL hardware tests, "
            "and I mapped every instrumentation channel along the way."
        ),
        "skills": ["Wiring and fault tracing", "KiCad schematics", "Excel", "Sensors and gauges", "Vacuum and leak testing", "Cryogenic testing"],
        "bullets": [
            "I mapped the instrumentation pinouts and drew the wiring schematics in Excel and KiCad.",
            "I tested every signal channel for continuity before reassembly.",
            "I reassembled and modified the cryostat, then ran pump-down and helium leak tests.",
        ],
        "track": ("ariel", "Track ARIEL in the orbit view"),
        "captions": ["Wiring schematic", "Channel map", "Reassembled cryostat"],
        "links": [("ARIEL at ESA", LINKS["ARIEL"])],
    },
    {
        "slug": "contact-conductance",
        "title": "Bolted-joint conductance in a CubeSat stack",
        "short": "Joint conductance",
        "cat": "Spacecraft",
        "org": "AlbertaSat",
        "role": "Thermal Team Lead",
        "blurb": (
            "Heat in a CubeSat's PC/104 board stack has to cross bolted joints, and no "
            "datasheet gives you those numbers. I pulled them from the literature and "
            "bounded the uncertainty."
        ),
        "skills": ["Contact conductance", "Spacecraft thermal control", "Heat transfer", "Literature review", "Ansys Thermal Desktop"],
        "bullets": [
            Markup("I estimated the conductance of an M3 aluminium nut on a stainless rod at {}.").format(_g("0.005", "0.01")),
            Markup("I compared aluminium and stainless washers in vacuum. Aluminium washers gave {}.").format(_g("0.092", "0.149")),
            Markup("I bounded chip-to-board conductance at {}, depending on the package, and I'm applying it to the Xiphos Q7S processor board.").format(_g("0.05", "1.0")),
            "I compared thermal interface materials for vacuum tests near optics: silicone-free pads, graphite foil and indium foil.",
            "My sources include Gilmore's Spacecraft Thermal Control Handbook, Bi et al. (2020), an ALBA Synchrotron paper from IPAC'25 and NASA CR-75148.",
        ],
        "status": "These are literature estimates. I haven't compared them with chamber data yet.",
        "captions": ["PC/104 stack model", "Joint conductance comparison", "Q7S board"],
    },
    {
        "slug": "starr-rocketry",
        "title": "Rocket payload release and rail guides",
        "short": "STARR rocketry",
        "cat": "Design",
        "org": "STARR rocketry",
        "role": "Mechanical team member",
        "blurb": (
            "On the University of Alberta's rocketry team I built hardware that has to "
            "survive a launch and then let go of the payload at the right moment."
        ),
        "skills": ["SolidWorks (CSWA)", "Design for manufacturing", "Carbon fibre fabrication"],
        "bullets": [
            "I co-developed a payload release mechanism with the payload and mechanical teams. It lets the payload deploy on its own at peak altitude.",
            "I designed the stand-off rail guides in SolidWorks and drew the manufacturing package with DFM in mind.",
            "I built a carbon fibre test airframe for destructive testing.",
        ],
        "captions": ["Payload release mechanism", "Rail guide CAD", "Test airframe"],
        "model3d": True,
    },
    {
        "slug": "portfolio-site",
        "title": "This website",
        "short": "This website",
        "cat": "Software",
        "org": "Personal project",
        "role": "Designer and developer",
        "blurb": (
            "I built this site as a project in its own right. A real orbit simulation "
            "runs behind the page."
        ),
        "skills": ["Python", "Flask", "JavaScript", "Orbital mechanics"],
        "bullets": [
            "The background propagates orbits with Kepler's equation and J2 drift, lit by the real Sun and turning with the real Earth.",
            "It shows two spacecraft I've worked on: Ex-Alta 3 in its planned orbit, and ARIEL on a halo orbit around Sun–Earth L2 past the Moon.",
            "I colour the orbit by its thermal environment: rust in sunlight, blue in Earth's shadow.",
        ],
        "links": [("View the source on GitHub", SITE["repo"])],
        "captions": ["Site overview", "Orbit view", "Project panel"],
    },
    {
        "slug": "compaction-testing",
        "title": "Backfill compaction testing",
        "short": "Field testing",
        "cat": "Field",
        "org": "J.R. Paine & Associates",
        "role": "Quality control co-op",
        "blurb": (
            "I tested soil compaction on active construction sites and decided on the "
            "spot whether the backfill passed."
        ),
        "skills": ["ASTM field testing"],
        "bullets": [
            "I ran more than 20 compaction and moisture tests a day across five job sites with a balloon density volumeter, following ASTM procedures.",
            "I checked each result against City of Edmonton requirements and took failures straight to the site foreman or project manager to arrange rework and a retest.",
            "I drove the company vehicle between and around active sites.",
        ],
        "captions": ["Balloon density test", "Job site", "Results log"],
    },
]

EXPERIENCE = [
    {
        "role": "Mechanical Engineering Co-op, Cryogenic Test Hardware",
        "org": "Blue Sky Spectroscopy",
        "place": "Lethbridge, AB",
        "dates": "May to December 2026",
        "bullets": [
            "I design and machine cryogenic test jigs for ESA's ARIEL mission, and I run modal FEA in Ansys Mechanical to keep them clear of the cryocooler's and compressor's driving frequencies.",
            "I designed, prototyped and machined a vacuum-rated overpressure valve for the cryostat's safety system.",
            "I rewired a large-volume cryostat, drew its schematics in Excel and KiCad, and ran pump-down and helium leak tests.",
            "I build thermal models in LTspice.",
            "I was security assessed under Canada's Controlled Goods Program for this role.",
        ],
    },
    {
        "role": "Thermal Team Lead",
        "org": "AlbertaSat",
        "place": "University of Alberta",
        "dates": "January 2025 to now",
        "bullets": [
            "I lead and mentor an 8-person thermal team and run its planning, schedules and meeting records.",
            "I build finite-difference thermal models in Ansys Thermal Desktop, and I presented the satellite's hot and cold cases at its CDR for the CSA.",
            "I brought the TVAC chamber back into service, wrote its PLC thermal-cycle code and moved its data logging onto the PLC.",
            "I joined AlbertaSat on the mechanical team before I moved to thermal.",
        ],
    },
    {
        "role": "Quality Control Materials Technician (co-op)",
        "org": "J.R. Paine & Associates",
        "place": "Edmonton, AB",
        "dates": "May to December 2025",
        "bullets": [
            "I ran more than 20 soil compaction and moisture tests a day across five job sites, following ASTM procedures.",
            "I judged each result against City of Edmonton requirements and took failures to the site foreman or project manager for rework.",
        ],
    },
    {
        "role": "Mechanical Team Member",
        "org": "STARR rocketry",
        "place": "University of Alberta",
        "dates": "September 2024 to August 2025",
        "bullets": [
            "I co-developed a payload release mechanism that deploys the payload at peak altitude.",
            "I designed rail guides in SolidWorks, drew the manufacturing package and built a carbon fibre test airframe.",
        ],
    },
]

EDUCATION = {
    "school": "University of Alberta",
    "program": "Mechanical Engineering, class of 2028",
    "place": "Edmonton, AB",
    "gpa": "3.9 / 4.0",
    "awards": [
        "Dean's Citation in Engineering, three years running",
        "Laurence Decore Award for Student Leadership (2025)",
        "Jason Lang Scholarship",
        "Iron Standard and Dr Eric Newell entrance scholarships (2023)",
    ],
    "certifications": [
        "Certified SolidWorks Associate (CSWA)",
        "Security assessed under Canada's Controlled Goods Program",
    ],
    # Subject areas covered so far, most relevant first. General subjects rather than course
    # titles: a reader scanning for "can he do thermal" gets the answer in one line.
    "coursework": [
        "Heat transfer and thermodynamics",
        "Fluid mechanics",
        "Solid mechanics and materials",
        "Dynamics",
        "Mechanical design and CAD",
        "Measurement and instrumentation",
        "Engineering mathematics",
        "Electrical fundamentals",
    ],
}

LANGUAGES = [
    ("English", ""),
    ("Romanian", "native or near-native"),
    ("French", "learning, aiming for B1"),
]



# ---------------------------------------------------------------------------
# Every piece of wording on the site that is not a project, skill or award.
# Headings, intro lines, button labels and the 404 page live here, so one file
# holds all the text. Edit a string, reload, done.
# ---------------------------------------------------------------------------
TEXT = {
    # Shown in the browser tab, to search engines, and on link previews
    # (LinkedIn, Slack, iMessage)
    "page_title": "Robert Laes, mechanical engineering portfolio",
    "meta_description": "Robert Laes, mechanical engineering student at the University of Alberta working on spacecraft thermal control and cryogenic test hardware.",
    "share_title": "Robert Laes, spacecraft thermal and test hardware",
    "share_description": "Mechanical engineering student at the University of Alberta. Thermal team lead on AlbertaSat's Ex-Alta 3 CubeSat, cryogenic test hardware for ESA's ARIEL.",
    "skip_link": "Skip to content",

    "nav": {
        "work": "Work",
        "skills": "Skills",
        "education": "Education",
        "about": "About",
        "contact": "Contact",
        "resume": "Resume",
    },

    "hero": {
        "cta_work": "See my work",
        "cta_contact": "Get in touch",
        # The note under the buttons explaining the background simulation
        "hint": "Behind this page: a live orbit simulation of two spacecraft I've worked on, lit by the real Sun and running 600× faster than real life.",
        "hint_mouse": "Drag it to turn the view, click a spacecraft, or",
        "hint_touch": "Swipe sideways to turn the view, tap a spacecraft, or",
        "hint_zoom": "zoom out to ARIEL at L2",
    },

    "work": {
        "heading": "Selected work",
        "sub": "Pick a project from the strip, or step through them with the arrows. Each project lists the skills it used; the full set is under the panel.",
        "skills_used": "Skills used",
        "all_skills": "All skills",
        # Shown where the photos would be on a project marked nda=True
        "nda_note": "Photos withheld under NDA",
        "pictures_label": "Pictures",
        "pictures_todo": "To come",
        "pictures_nda": "Withheld under NDA",
        "title_label": "Title",
        "org_label": "Org",
        "type_label": "Type",
    },

    "education": {
        "heading": "Education",
        "gpa_label": "Grade point average",
        "coursework": "Coursework",
        "awards": "Awards",
        "certifications": "Certifications",
    },

    "about": {
        "heading": "About me",
        "languages": "Languages",
        "portrait_alt": "Portrait of Robert Laes",
    },

    "contact": {
        "heading": "Get in touch",
        "sub": "Happy to talk spacecraft thermal work, cryogenic test hardware, or a summer 2027 role. Either address reaches me.",
        "email_label": "Email",
        "socials_label": "Socials",
        "copy_hint": "Copy address",
    },

    # The readout panel that floats over the simulation
    "readout": {
        "tracking": "Tracking",
        "hide": "Hide",
        "show": "Details",   # the button when the readout is collapsed
        "altitude": "Altitude",
        "speed": "Speed",
        "period": "Period",
        "inclination": "Inclination",
        "now": "Now",
        "in_shadow": "In shadow",
        "launch": "Launch",
        "rocket": "Rocket",
        "ex3_launch": "2027, planned",
        "ex3_rocket": "Falcon 9",
        "from_earth": "From Earth",
        "from_l2": "From L2",
        "sun_craft_earth": "Sun–craft–Earth",
        "ariel_launch": "2031, planned",
        "view": "View",
        "view_near": "Earth",
        "view_far": "L2",
        "speed_label": "Time",
        "reset": "Reset view",   # appears beside the readout once the view has been turned
        "reset_label": "Reset the view to how the page opened",
        "fast": "600× faster",
        "live": "Live, real time",
    },

    "footer": {
        "source_link": "Source on GitHub",
    },

    "not_found": {
        "title": "Page not found",
        "heading": "Lost signal",
        "body": "There's nothing at this address. The portfolio is one page, and it's still in orbit.",
        "back": "Go to the portfolio",
    },

}
