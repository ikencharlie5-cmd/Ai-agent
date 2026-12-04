# Upscale a thumbnail frame to 1080x1920 and slam big outlined text in the top third.
import sys, textwrap
from PIL import Image, ImageDraw, ImageFont
src, out, text = sys.argv[1:4]
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
img = Image.open(src).convert('RGB').resize((1080, 1920), Image.LANCZOS)
d = ImageDraw.Draw(img)
size = 150
while True:
    f = ImageFont.truetype(FONT, size)
    lines = textwrap.wrap(text, width=max(6, int(1000 / (size * 0.62))))
    if all(d.textlength(l, font=f) <= 980 for l in lines) and len(lines) <= 3: break
    size -= 8
y = 330 - (len(lines) - 1) * size * 0.55
for n, l in enumerate(lines):
    d.text((540, y + n * size * 1.08), l, font=f, fill='#ffd83b' if n % 2 == 0 else 'white', anchor='mm', stroke_width=max(10, size // 10), stroke_fill='black')
img.save(out, quality=92)
