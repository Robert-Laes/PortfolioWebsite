"""All portfolio content lives in this file. Edit it and refresh the browser.

Writing rule for this file: short sentences, active voice, real examples.

Images are never listed by filename. Each image slot has a name like
"cubesat-thermal-model-1", and the site shows the real picture once you add
static/images/cubesat-thermal-model-1.jpg (.jpeg, .png and .webp also work).

Skills link to projects by id. Every id in a project's "skills" list must
exist in SKILLS, and the app refuses to start if one doesn't.
"""
from markupsafe import Markup


def _g(lo, hi):
    """Render 'G ≈ lo–hi W/K' as math notation (MathML)."""
    return Markup(
        "<math><mi>G</mi><mo>≈</mo><mn>{}</mn><mo>–</mo><mn>{}</mn>"
        "<mspace width=\"0.2em\"></mspace><mtext>W/K</mtext></math>"
    ).format(lo, hi)


SITE = {
    "name": "Robert Laes",
    "headline": "I build thermal models and test hardware for spacecraft.",
    "intro": (
        "I study mechanical engineering at the University of Alberta. I lead the "
        "thermal team on AlbertaSat's CubeSat, and on co-op at Blue Sky Spectroscopy "
        "I design, machine and wire cryogenic test hardware for ESA's ARIEL mission."
    ),
    "open_to": "I'm looking for a summer 2027 aerospace internship or co-op, from May 2027 for 4 to 12 months.",
    "about": [
        "I like work I can hold. On AlbertaSat I lead an 8-person thermal team. "
        "I build the satellite's thermal model in Ansys Thermal Desktop, and I run "
        "the vacuum chamber that tests the hardware.",
        "At Blue Sky Spectroscopy I design and machine test jigs. I also built a "
        "relief valve and rewired a large cryostat that will test hardware for "
        "ESA's ARIEL telescope. My first co-op, at J.R. Paine & Associates, put me "
        "on construction sites running more than 20 soil compaction tests a day.",
        "I want a career in Canadian aerospace. Outside work I hike, rock climb, "
        "ride and fix my own bike, play guitar and chess, and read aerospace "
        "history. I'm also learning French.",
    ],
    # Fill these in and the buttons appear in the Contact section.
    "email": "",
    "linkedin": "",
    "github": "https://github.com/Robert-Laes",
    "repo": "https://github.com/Robert-Laes/PortfolioWebsite",
}

SKILL_GROUPS = ["Thermal and space", "Analysis", "Design and fabrication", "Test and electrical", "Software"]

SKILLS = [
    {"id": "sc-thermal", "name": "Spacecraft thermal control", "group": "Thermal and space"},
    {"id": "heat-transfer", "name": "Heat transfer", "group": "Thermal and space"},
    {"id": "tcc", "name": "Contact conductance", "group": "Thermal and space"},
    {"id": "orbits", "name": "Orbital mechanics", "group": "Thermal and space"},
    {"id": "thermal-desktop", "name": "Ansys Thermal Desktop", "group": "Analysis"},
    {"id": "fea", "name": "Modal FEA in Ansys Mechanical", "group": "Analysis"},
    {"id": "hand-calcs", "name": "Hand calculations", "group": "Analysis"},
    {"id": "literature", "name": "Literature review", "group": "Analysis"},
    {"id": "solidworks", "name": "SolidWorks (CSWA)", "group": "Design and fabrication"},
    {"id": "fusion", "name": "Autodesk Fusion", "group": "Design and fabrication"},
    {"id": "autocad", "name": "AutoCAD", "group": "Design and fabrication"},
    {"id": "gdt", "name": "GD&T to ASME Y14.5-2018", "group": "Design and fabrication"},
    {"id": "cam", "name": "CAM and CNC machining", "group": "Design and fabrication"},
    {"id": "printing", "name": "3D printing", "group": "Design and fabrication"},
    {"id": "dfm", "name": "Design for manufacturing", "group": "Design and fabrication"},
    {"id": "composites", "name": "Carbon fibre fabrication", "group": "Design and fabrication"},
    {"id": "tvac", "name": "Thermal vacuum testing", "group": "Test and electrical"},
    {"id": "cryo", "name": "Cryogenic testing", "group": "Test and electrical"},
    {"id": "vacuum", "name": "Vacuum and leak testing", "group": "Test and electrical"},
    {"id": "plc", "name": "PLC programming", "group": "Test and electrical"},
    {"id": "instrumentation", "name": "Sensors and gauges", "group": "Test and electrical"},
    {"id": "wiring", "name": "Wiring and fault tracing", "group": "Test and electrical"},
    {"id": "kicad", "name": "KiCad schematics", "group": "Test and electrical"},
    {"id": "astm", "name": "ASTM field testing", "group": "Test and electrical"},
    {"id": "python", "name": "Python", "group": "Software"},
    {"id": "flask", "name": "Flask", "group": "Software"},
    {"id": "javascript", "name": "JavaScript", "group": "Software"},
    {"id": "apps-script", "name": "Google Apps Script", "group": "Software"},
    {"id": "excel", "name": "Excel", "group": "Software"},
]

_TCC_MATH = Markup(
    '<div class="eq">'
    '<math display="block"><mrow>'
    '<mover><mi>Q</mi><mo accent="true">˙</mo></mover>'
    '<mo>=</mo><mi>G</mi><mspace width="0.1em"></mspace>'
    '<mi mathvariant="normal">Δ</mi><mi>T</mi>'
    "</mrow></math>"
    "<p>Heat flow <math><mover><mi>Q</mi><mo accent=\"true\">˙</mo></mover></math> "
    "across a joint (W) equals its conductance <math><mi>G</mi></math> (W/K) "
    'times the temperature drop <math><mi mathvariant="normal">Δ</mi><mi>T</mi></math> '
    "(K) across it. A low <math><mi>G</mi></math> traps heat on the hot side.</p>"
    "</div>"
)

PROJECTS = [
    {
        "slug": "cubesat-thermal-model",
        "title": "CubeSat thermal model",
        "short": "CubeSat thermal model",
        "cat": "Spacecraft",
        "org": "AlbertaSat",
        "role": "Thermal Team Lead",
        "blurb": (
            "I model the whole satellite to find its hottest and coldest orbits. "
            "I presented the results to the Canadian Space Agency at the Critical Design Review."
        ),
        "skills": ["sc-thermal", "heat-transfer", "thermal-desktop", "autocad", "orbits"],
        "bullets": [
            "I build the satellite geometry in AutoCAD and run finite-difference thermal simulations in Ansys Thermal Desktop.",
            "I run orbital cases to find the worst hot and cold conditions, then check each component against its temperature limits.",
            "I work with subsystem leads to fit thermal control features into their designs.",
            "I presented the hot and cold cases at the satellite's CDR for the CSA. The satellite is now in assembly, integration and test.",
            "When Thermal Desktop froze on a read-only file, I traced it to a crashed acad.exe process that still held the file lock.",
        ],
        "captions": ["Thermal model overview", "Hot and cold case results", "CDR slide"],
        "model3d": True,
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
        "skills": ["tcc", "sc-thermal", "heat-transfer", "literature", "thermal-desktop"],
        "math": _TCC_MATH,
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
        "skills": ["tvac", "plc", "instrumentation", "vacuum", "wiring"],
        "bullets": [
            "I wrote the PLC code that runs the chamber's thermal cycles.",
            "The old setup logged thermocouples by screen-capturing the control software. I moved logging into the PLC's own memory, which saves about 2 hours per test and removes copying errors.",
            "I traced a dead Granville-Phillips 307 ion gauge to charred pins 13 and 14 and a failed grid circuit, after I tested the cable and found it sound.",
            "When a short tripped a fuse and cut power during testing, I followed the wiring back until I found it.",
        ],
        "captions": ["TVAC chamber", "PLC logging setup", "Thermocouple data"],
    },
    {
        "slug": "ariel-test-jig",
        "title": "ARIEL test jigs and resonance check",
        "short": "ARIEL test jigs",
        "cat": "Design",
        "org": "Blue Sky Spectroscopy",
        "role": "Research Associate (co-op)",
        "blurb": (
            "The cryostat's chiller and compressor vibrate at fixed frequencies. I design "
            "and machine jigs for ARIEL hardware and use FEA to keep their natural modes "
            "away from those frequencies, so vibration doesn't show up as measurement noise."
        ),
        "skills": ["fea", "python", "fusion", "cam", "gdt", "cryo"],
        "bullets": [
            "I model the jigs in Autodesk Fusion, write the CAM toolpaths and machine them.",
            "I run modal FEA in Ansys Mechanical, scripted in Python, and compare each jig's fundamental modes with the driving frequencies.",
            "I draw the parts to ASME Y14.5-2018.",
            "The jigs hold ARIEL cryoharnesses and heatsinks during cryogenic tests.",
        ],
        "captions": ["Jig CAD", "Mode shape", "Machined jig"],
        "model3d": True,
    },
    {
        "slug": "overpressure-valve",
        "title": "Vacuum-rated overpressure valve",
        "short": "Overpressure valve",
        "cat": "Design",
        "org": "Blue Sky Spectroscopy",
        "role": "Research Associate (co-op)",
        "blurb": (
            "A cryostat needs a safe way to vent if pressure builds. I designed, "
            "prototyped and machined a relief valve that fits the cryostat's tight space."
        ),
        "skills": ["fusion", "hand-calcs", "printing", "cam", "gdt", "vacuum", "cryo"],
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
        "short": "Cryostat rewiring",
        "cat": "Test",
        "org": "Blue Sky Spectroscopy",
        "role": "Research Associate (co-op)",
        "blurb": (
            "I rewired a large-volume cryostat to get it ready for ARIEL hardware tests, "
            "and I mapped every instrumentation channel along the way."
        ),
        "skills": ["wiring", "kicad", "excel", "instrumentation", "vacuum", "cryo"],
        "bullets": [
            "I mapped the instrumentation pinouts and drew the wiring schematics in Excel and KiCad.",
            "I tested every signal channel for continuity before reassembly.",
            "I reassembled and modified the cryostat, then ran pump-down and helium leak tests.",
        ],
        "captions": ["Wiring schematic", "Channel map", "Reassembled cryostat"],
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
        "skills": ["solidworks", "dfm", "composites"],
        "bullets": [
            "I co-developed a payload release mechanism with the payload and mechanical teams. It lets the payload deploy on its own at peak altitude.",
            "I designed the stand-off rail guides in SolidWorks and drew the manufacturing package with DFM in mind.",
            "I built a carbon fibre test airframe for destructive testing.",
        ],
        "captions": ["Payload release mechanism", "Rail guide CAD", "Test airframe"],
        "model3d": True,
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
        "skills": ["astm"],
        "bullets": [
            "I ran more than 20 compaction and moisture tests a day across five job sites with a balloon density volumeter, following ASTM procedures.",
            "I checked each result against City of Edmonton requirements and took failures straight to the site foreman or project manager to arrange rework and a retest.",
            "I drove the company vehicle between and around active sites.",
        ],
        "captions": ["Balloon density test", "Job site", "Results log"],
    },
    {
        "slug": "onboarding-automation",
        "title": "Onboarding email automation",
        "short": "Onboarding script",
        "cat": "Software",
        "org": "AlbertaSat",
        "role": "Team member",
        "blurb": "I wrote a Google Apps Script that sends AlbertaSat's onboarding emails, so nobody has to send them by hand.",
        "skills": ["apps-script"],
        "bullets": [
            "I wrote it in Google Apps Script.",
            "It sends the onboarding emails new team members need.",
        ],
        "captions": ["Script overview", "Example email", "Workflow"],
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
        "skills": ["python", "flask", "javascript", "orbits"],
        "bullets": [
            "The background propagates orbits with Kepler's equation and J2 drift, lit by the real Sun and turning with the real Earth.",
            "The ISS uses the latest elements from CelesTrak, fetched by the Flask server.",
            "Zoom out to see the Moon's orbit, Sun–Earth L2 and ARIEL's planned halo orbit.",
            "I colour each orbit by its thermal environment: gold in sunlight, blue in Earth's shadow.",
        ],
        "link": ("View the source on GitHub", SITE["repo"]),
        "captions": ["Site overview", "Orbit view", "Skill map"],
    },
]

EXPERIENCE = [
    {
        "role": "Research Associate (co-op)",
        "org": "Blue Sky Spectroscopy",
        "place": "Lethbridge, AB",
        "dates": "May to December 2026",
        "bullets": [
            "I design and machine cryogenic test jigs for ESA's ARIEL mission, and I run modal FEA in Ansys Mechanical to keep them clear of the chiller's driving frequencies.",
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
    "details": [
        "Jason Lang Scholarship",
        "CSWA certified in SolidWorks",
        "Security assessed under Canada's Controlled Goods Program",
    ],
    "coursework": [
        "Heat transfer (MEC E 371)",
        "Advanced strength of materials (MEC E 380)",
        "Fluid and structural mechanics (MEC E 331)",
        "Fourier analysis and PDEs (MEC E 300, MATH 300)",
        "Dynamics",
        "Mechanics of materials",
    ],
}

LANGUAGES = [
    ("English", ""),
    ("Romanian", "native or near-native"),
    ("French", "learning, aiming for B1"),
]

READING = [
    ("More Than My Share of It All", "Kelly Johnson"),
    ("Skunk Works", "Ben Rich"),
    ("Carrying the Fire", "Michael Collins"),
]
