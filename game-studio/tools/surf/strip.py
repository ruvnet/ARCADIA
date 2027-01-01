# Frames of a film laid out in rows, each with its number and what the log says of it: for reading how the surf game moves where nobody can watch it.
# The frames are those tests/browser/surf_play.mjs takes (PAGES=1 gives the whole page with what the game writes over the picture), named f00, f01, ...; its log is <prefix>.log.
#   python3 tools/surf/strip.py <prefix> <out.jpg> <first> <last> [cols=4] [width of one=422] [suffix=_page]      (needs Pillow)
import sys, re, os
from PIL import Image, ImageDraw, ImageFont
pre, out, a, b = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]); cols = int(sys.argv[5]) if len(sys.argv) > 5 else 4; w = int(sys.argv[6]) if len(sys.argv) > 6 else 422; suf = sys.argv[7] if len(sys.argv) > 7 else '_page'
log = {}
if os.path.exists(pre + '.log'):
    for line in open(pre + '.log', errors='replace'):
        m = re.match(r'(f\d+) at ([\d.]+) s of play: (\w+) tau ([\d.-]+) h ([\d.-]+) tube ([\d.]+) fast ([\d.]+)', line)
        if m: log[m[1]] = f'{m[2]}s {m[3]} h{m[5]} v{m[7]}' + (f' tube{m[6]}' if float(m[6]) > 0 else '')
names = [f'f{i:02d}' for i in range(a, b + 1)]; ims = []
for n in names:
    p = f'{pre}_{n}{suf}.png'
    if os.path.exists(p): ims.append((n, Image.open(p).convert('RGB')))
if not ims: sys.exit('no frames')
h = round(ims[0][1].height * w / ims[0][1].width); rows = -(-len(ims) // cols); sheet = Image.new('RGB', (cols * w, rows * (h + 16)), (12, 14, 16)); d = ImageDraw.Draw(sheet)
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 12)
except Exception: font = ImageFont.load_default()
for i, (n, im) in enumerate(ims):
    x, y = (i % cols) * w, (i // cols) * (h + 16); sheet.paste(im.resize((w, h), Image.LANCZOS), (x, y + 16)); d.text((x + 4, y + 1), f'{n}  {log.get(n, "")}', fill=(230, 220, 190), font=font)
sheet.save(out, quality=88); print(out, sheet.size, len(ims), 'frames')
