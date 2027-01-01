"""Arcadia's app icons, drawn with cairo: a dark tile, an amber A with a sky dot for its bar.   python icons.py <out dir>
icon-180 (Apple touch), icon-192, icon-512, and icon-maskable-512 (the mark kept inside the safe middle of the tile)."""
import sys, os, math, cairocffi as cairo
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icons')
BG, EDGE, AMBER, SKY = (0x0d / 255, 0x14 / 255, 0x11 / 255), (0x22 / 255, 0x2f / 255, 0x29 / 255), (0xf2 / 255, 0xb2 / 255, 0x2a / 255), (0x6f / 255, 0xe0 / 255, 0xf5 / 255)

def draw(size, maskable, name):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size); c = cairo.Context(s); c.scale(size, size)
    r = 0 if maskable else 0.2                                   # a maskable icon fills its square: the launcher cuts the shape
    c.new_sub_path(); c.arc(1 - r, r, r, -math.pi / 2, 0); c.arc(1 - r, 1 - r, r, 0, math.pi / 2); c.arc(r, 1 - r, r, math.pi / 2, math.pi); c.arc(r, r, r, math.pi, 1.5 * math.pi); c.close_path()
    c.set_source_rgb(*BG); c.fill_preserve(); c.clip()
    g = cairo.RadialGradient(0.5, 0.36, 0.05, 0.5, 0.5, 0.75); g.add_color_stop_rgb(0, *EDGE); g.add_color_stop_rgb(1, *BG); c.set_source(g); c.paint()
    k = 0.62 if maskable else 0.78; c.translate(0.5, 0.5); c.scale(k, k); c.translate(-0.5, -0.5)          # the mark, smaller where the edges may be cut away
    # the A: two legs meeting at the top, as one stroke with round joins
    c.set_line_join(cairo.LINE_JOIN_ROUND); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_line_width(0.15); c.set_source_rgb(*AMBER)
    c.move_to(0.2, 0.84); c.line_to(0.5, 0.16); c.line_to(0.8, 0.84); c.stroke()
    c.set_source_rgb(*SKY); c.arc(0.5, 0.64, 0.085, 0, 2 * math.pi); c.fill()                                # where the bar would be: the dot of Arcadia's i
    s.write_to_png(os.path.join(out, name))

os.makedirs(out, exist_ok=True)
for size, maskable, name in [(180, False, 'icon-180.png'), (192, False, 'icon-192.png'), (512, False, 'icon-512.png'), (512, True, 'icon-maskable-512.png'), (1024, False, 'icon-1024.png')]: draw(size, maskable, name)
print('icons in', out)
