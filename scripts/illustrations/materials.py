"""
Original flat illustrations for Tolofy's material grades and materials.
Writes SVG sources to assets/materials/src/ and is rendered to PNG by render.js.
Run: python3 scripts/illustrations/materials.py && node scripts/illustrations/render.js
"""
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "assets" / "materials" / "src"
OUT.mkdir(parents=True, exist_ok=True)

# Brand-led palette for illustrations (sprout is illustration-only).
HARA, RAAT, TAAMBA, TAAMBA_D, RET, CREAM, KOYLA, SPROUT = "#0E5A47", "#093D31", "#C0652F", "#9A4A1E", "#F1E6D3", "#FBF7F0", "#1E2B27", "#6BBF59"
BG = {"paper": "#F6E9D6", "plastic": "#E3F0EC", "metal": "#EFE3DA", "glass": "#E4F1E1"}


def frame(material: str, body: str) -> str:
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
  <rect width="256" height="256" rx="40" fill="{BG[material]}"/>
  <circle cx="200" cy="54" r="34" fill="#FFFFFF" opacity="0.45"/>
  <circle cx="44" cy="196" r="22" fill="#FFFFFF" opacity="0.35"/>
  <ellipse cx="128" cy="214" rx="86" ry="12" fill="{KOYLA}" opacity="0.10"/>
  {body}
</svg>'''


def newspaper(x=0, y=0, s=1.0):
    def sheet(dx, dy, rot, shade):
        lines = "".join(f'<rect x="{14}" y="{22 + i * 10}" width="{60 if i % 3 else 30}" height="4" rx="2" fill="#9AA5A1"/>' for i in range(5))
        return f'''<g transform="translate({dx} {dy}) rotate({rot} 50 35)">
          <rect width="100" height="70" rx="4" fill="{shade}" stroke="#C9CFCC" stroke-width="2"/>
          <rect x="14" y="10" width="72" height="7" rx="2" fill="{KOYLA}" opacity="0.75"/>{lines}
          <rect x="78" y="22" width="12" height="38" rx="2" fill="#C9CFCC"/></g>'''
    return f'''<g transform="translate({x} {y}) scale({s})">
      {sheet(0, 62, -4, "#E9ECEA")}{sheet(6, 40, 3, "#F4F5F4")}{sheet(2, 18, -2, "#FFFFFF")}
      <path d="M48 16 C 52 60, 50 100, 52 136" stroke="{TAAMBA_D}" stroke-width="3" fill="none"/>
    </g>'''


def cardboard(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <rect x="0" y="96" width="140" height="18" rx="3" fill="#B97A45"/>
      <rect x="6" y="80" width="130" height="18" rx="3" fill="#C98B55"/>
      <rect x="2" y="64" width="136" height="18" rx="3" fill="#B97A45"/>
      <path d="M30 64 L30 18 L110 18 L110 64 Z" fill="#D49A62"/>
      <path d="M30 18 L14 2 L60 2 L70 18 Z" fill="#C98B55"/>
      <path d="M110 18 L126 2 L80 2 L70 18 Z" fill="#B97A45"/>
      <rect x="60" y="30" width="22" height="8" rx="2" fill="{CREAM}" opacity="0.7"/>
      <path d="M44 48 h50" stroke="#A86A38" stroke-width="3"/>
    </g>'''


def mixed_paper(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <rect x="0" y="40" width="90" height="100" rx="4" fill="#FFFFFF" stroke="#D8DCDA" stroke-width="2" transform="rotate(-8 45 90)"/>
      <rect x="20" y="30" width="90" height="104" rx="6" fill="{HARA}"/>
      <rect x="28" y="30" width="6" height="104" fill="{RAAT}"/>
      <rect x="48" y="52" width="50" height="16" rx="3" fill="{CREAM}"/>
      <circle cx="128" cy="118" r="24" fill="#F4F5F4" stroke="#D8DCDA" stroke-width="2"/>
      <path d="M112 112 l10 6 l8 -10 l10 8 M116 128 l12 -4 l10 6" stroke="#C9CFCC" stroke-width="2" fill="none"/>
    </g>'''


def pet_bottles(x=0, y=0, s=1.0):
    def bottle(dx, h, cap):
        return f'''<g transform="translate({dx} {140 - h})">
          <rect x="16" y="0" width="16" height="12" rx="3" fill="{cap}"/>
          <path d="M14 12 h20 l8 22 v{h - 44} a8 8 0 0 1 -8 8 h-20 a8 8 0 0 1 -8 -8 v-{h - 44} z" fill="#CFE8F2" stroke="#8CC3D6" stroke-width="2.5"/>
          <rect x="6" y="{h * 0.45}" width="36" height="{h * 0.2}" fill="{HARA}" opacity="0.85"/>
          <path d="M14 40 v{h - 70}" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" opacity="0.8"/></g>'''
    return f'<g transform="translate({x} {y}) scale({s})">{bottle(0, 120, HARA)}{bottle(46, 140, TAAMBA)}{bottle(92, 104, "#3D7FA6")}</g>'


def hdpe_can(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <path d="M10 40 h80 a10 10 0 0 1 10 10 v80 a10 10 0 0 1 -10 10 h-80 a10 10 0 0 1 -10 -10 v-80 a10 10 0 0 1 10 -10 z" fill="#E8A23A"/>
      <path d="M20 40 v-18 a10 10 0 0 1 10 -10 h30 a10 10 0 0 1 10 10 v18" fill="none" stroke="#E8A23A" stroke-width="12"/>
      <rect x="70" y="18" width="20" height="16" rx="3" fill="{HARA}"/>
      <rect x="18" y="70" width="64" height="40" rx="6" fill="{CREAM}"/>
      <rect x="26" y="80" width="40" height="6" rx="3" fill="{HARA}"/><rect x="26" y="92" width="28" height="6" rx="3" fill="#9AA5A1"/>
      <path d="M118 60 h34 a6 6 0 0 1 6 6 v68 a6 6 0 0 1 -6 6 h-34 a6 6 0 0 1 -6 -6 v-68 a6 6 0 0 1 6 -6 z" fill="#3D7FA6"/>
      <rect x="124" y="44" width="22" height="18" rx="4" fill="#FFFFFF"/>
    </g>'''


def pp_tubs(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <path d="M6 40 h100 l-10 96 h-80 z" fill="#2F8F6F"/>
      <rect x="0" y="32" width="112" height="14" rx="5" fill="{HARA}"/>
      <path d="M10 40 C 10 0, 102 0, 102 40" fill="none" stroke="#9AA5A1" stroke-width="5"/>
      <path d="M118 96 h56 l-6 40 h-44 z" fill="#FFFFFF" stroke="#D8DCDA" stroke-width="2"/>
      <rect x="114" y="88" width="64" height="10" rx="4" fill="#E66A5A"/>
      <path d="M20 60 v60" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.4"/>
    </g>'''


def iron(x=0, y=0, s=1.0):
    teeth = "".join(f'<rect x="-6" y="-44" width="12" height="16" rx="2" fill="#6F7774" transform="rotate({a})"/>' for a in range(0, 360, 45))
    return f'''<g transform="translate({x} {y}) scale({s})">
      <rect x="0" y="100" width="150" height="16" rx="8" fill="#7D6A5C"/>
      <rect x="10" y="80" width="140" height="16" rx="8" fill="#8B776A" transform="rotate(-6 80 88)"/>
      <rect x="4" y="56" width="20" height="58" rx="4" fill="#5E6664"/>
      <g transform="translate(110 54)">{teeth}<circle r="32" fill="#6F7774"/><circle r="12" fill="{BG["metal"]}"/></g>
      <path d="M40 60 q 10 -30 40 -26" stroke="#A3502C" stroke-width="10" fill="none" stroke-linecap="round"/>
    </g>'''


def aluminium(x=0, y=0, s=1.0):
    def can(dx, tilt, band):
        return f'''<g transform="translate({dx} 40) rotate({tilt} 24 50)">
          <rect x="0" y="8" width="48" height="92" rx="10" fill="#C9D0CE"/>
          <rect x="4" y="0" width="40" height="12" rx="5" fill="#AEB6B3"/>
          <rect x="0" y="36" width="48" height="30" fill="{band}"/>
          <rect x="8" y="16" width="6" height="76" rx="3" fill="#FFFFFF" opacity="0.6"/></g>'''
    return f'''<g transform="translate({x} {y}) scale({s})">
      <path d="M0 120 h150 l-14 22 h-122 z" fill="#B7BFBC"/><path d="M0 120 h150" stroke="#DDE2E0" stroke-width="4"/>
      {can(10, -6, HARA)}{can(60, 0, TAAMBA)}{can(108, 8, "#3D7FA6")}
    </g>'''


def copper(x=0, y=0, s=1.0):
    rings = "".join(f'<ellipse cx="60" cy="{70 + i * 9}" rx="54" ry="22" fill="none" stroke="{TAAMBA if i % 2 else "#D9824A"}" stroke-width="7"/>' for i in range(5))
    return f'''<g transform="translate({x} {y}) scale({s})">
      {rings}
      <path d="M112 40 h34 v60" stroke="{TAAMBA_D}" stroke-width="14" fill="none" stroke-linejoin="round"/>
      <rect x="138" y="96" width="24" height="12" rx="3" fill="#D9824A"/>
      <path d="M116 40 h26" stroke="#E9A47A" stroke-width="3"/>
    </g>'''


def brass(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <path d="M30 30 h60 l-6 14 c 34 10, 40 70, 0 92 h-48 c -40 -22, -34 -82, 0 -92 z" fill="#D4A72C"/>
      <path d="M34 60 c -8 20, -6 44, 8 60" stroke="#F3D57A" stroke-width="6" fill="none" stroke-linecap="round"/>
      <rect x="24" y="24" width="72" height="10" rx="5" fill="#B8891C"/>
      <path d="M120 120 v-40 h34 v16 h-18 v24 z" fill="#C99A26"/><rect x="134" y="60" width="16" height="22" rx="3" fill="#B8891C"/>
      <circle cx="142" cy="56" r="10" fill="#D4A72C"/>
    </g>'''


def glass(x=0, y=0, s=1.0):
    return f'''<g transform="translate({x} {y}) scale({s})">
      <rect x="20" y="0" width="18" height="14" rx="3" fill="{HARA}"/>
      <path d="M22 14 h14 v26 c 18 8, 22 20, 22 34 v62 a8 8 0 0 1 -8 8 h-42 a8 8 0 0 1 -8 -8 v-62 c 0 -14, 4 -26, 22 -34 z" fill="#4E9A5F" opacity="0.9"/>
      <path d="M8 80 v50" stroke="#BFE3C4" stroke-width="5" stroke-linecap="round"/>
      <rect x="74" y="56" width="70" height="88" rx="12" fill="#DDEFF0" stroke="#A9CFD2" stroke-width="3" opacity="0.95"/>
      <rect x="70" y="46" width="78" height="16" rx="5" fill="{TAAMBA}"/>
      <path d="M86 72 v54" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round"/>
    </g>'''


GRADES = {
    "akhbaar": ("paper", newspaper(78, 40, 1.0)),
    "gatta": ("paper", cardboard(58, 70, 1.0)),
    "mixed_paper": ("paper", mixed_paper(52, 46, 1.0)),
    "pet_clear": ("plastic", pet_bottles(58, 48, 1.0)),
    "hdpe_mixed": ("plastic", hdpe_can(50, 54, 1.0)),
    "pp_mixed": ("plastic", pp_tubs(38, 62, 1.0)),
    "iron": ("metal", iron(52, 72, 1.0)),
    "aluminium": ("metal", aluminium(52, 54, 1.0)),
    "copper": ("metal", copper(48, 66, 1.0)),
    "brass": ("metal", brass(52, 60, 1.0)),
    "glass_mixed": ("glass", glass(54, 56, 1.0)),
}
MATERIALS = {
    "paper": cardboard(30, 104, 0.75) + newspaper(118, 52, 0.85),
    "plastic": hdpe_can(24, 82, 0.8) + pet_bottles(128, 54, 0.62) ,
    "metal": copper(20, 92, 0.7) + aluminium(112, 78, 0.68),
    "glass": glass(54, 56, 1.0),
}

for code, (material, body) in GRADES.items():
    (OUT / f"{code}.svg").write_text(frame(material, body))
for code, body in MATERIALS.items():
    (OUT / f"{code}.svg").write_text(frame(code, body))
print(f"wrote {len(GRADES) + len(MATERIALS)} SVGs to {OUT}")
