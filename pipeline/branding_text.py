# Adds the channel name to the rendered art (thick black outline, meme-style like the captions).
import json
from PIL import Image, ImageDraw, ImageFont
cfg = json.load(open('config/channel.json'))
name = cfg['name'].upper()
FONT = '/usr/share/fonts/opentype/inter/Inter-Black.otf'
def text(img, s, size, cx, cy, fill, stroke):
    d = ImageDraw.Draw(img); f = ImageFont.truetype(FONT, size)
    d.text((cx, cy), s, font=f, fill=fill, anchor='mm', stroke_width=stroke, stroke_fill='black')
b = Image.open('branding/banner_raw.png').convert('RGB'); b = b.resize((2560, 1440), Image.LANCZOS)
# the middle 1546x423 is the only part visible on every device
text(b, name, 150, 1280, 700, '#ffd83b', 18)
text(b, cfg.get('banner_tagline', ''), 50, 1280, 800, 'white', 10)
b.save('branding/banner.png')
p = Image.open('branding/pfp_raw.png').convert('RGB'); p = p.resize((800, 800), Image.LANCZOS)
# no text on the pfp: the face reads better at small sizes
p.save('branding/pfp.png')
