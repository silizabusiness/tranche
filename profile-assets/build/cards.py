from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1920, 1080
SG = '/usr/share/fonts/truetype/sand-box/google/Space Grotesk/SpaceGrotesk-VariableFont_wght.ttf'
INTER = '/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf'
MONO = '/usr/share/fonts/truetype/sand-box/google/Geist Mono/GeistMono-VariableFont_wght.ttf'
def font(path, size, weight=None):
    f = ImageFont.truetype(path, size)
    if weight:
        try: f.set_variation_by_axes([weight] if path != INTER else [14, weight])
        except Exception:
            try: f.set_variation_by_name(weight)
            except Exception: pass
    return f
def base():
    bg = Image.new('RGB', (W, H), (6, 8, 14))
    glow = Image.new('RGB', (W, H), (6, 8, 14))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-300, -380, 900, 520), fill=(10, 38, 38))
    gd.ellipse((1300, 640, 2200, 1400), fill=(12, 28, 32))
    glow = glow.filter(ImageFilter.GaussianBlur(160))
    bg = Image.blend(bg, glow, 0.9)
    d = ImageDraw.Draw(bg)
    for x in range(0, W, 64): d.line((x, 0, x, H), fill=(10, 13, 20))
    for y in range(0, H, 64): d.line((0, y, W, y), fill=(10, 13, 20))
    return bg, d
ACC = (45, 212, 191); TEXT = (236, 241, 247); MUTED = (150, 162, 180)

bg, d = base()
logo = Image.open('docs/logo-mark.png').convert('RGB').resize((440, 440), Image.LANCZOS)
m = Image.new('L', logo.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 439, 439), 66, fill=255)
d.rounded_rectangle((150, 300, 650, 800), radius=84, fill=(10, 13, 20), outline=(40, 52, 66), width=2)
bg.paste(logo, (180, 330), m)
d.text((760, 318), 'BNB PRIVACY HACKATHON  ·  TRACK FOUR.MEME', font=font(MONO, 30, 500), fill=ACC)
d.text((754, 366), 'Tranche', font=font(SG, 160, 'Bold'), fill=TEXT)
d.text((760, 570), 'Verifiable baskets of Four.meme', font=font(SG, 58, 'Medium'), fill=(214, 222, 232))
d.text((760, 642), 'and Stock Meme tokens', font=font(SG, 58, 'Medium'), fill=(214, 222, 232))
d.text((760, 750), 'Prove the basket policy in zero knowledge.', font=font(INTER, 34, 400), fill=MUTED)
bg.save('profile-assets/video/s-intro.png')

bg, d = base()
d.text((160, 150), 'THE PROBLEM', font=font(MONO, 30, 500), fill=ACC)
d.text((154, 196), 'Private strategy or public trust.', font=font(SG, 84, 'Bold'), fill=TEXT)
d.text((154, 296), 'Not both.', font=font(SG, 84, 'Bold'), fill=ACC)
cards = [
    ('Publish the basket', 'The strategy is exposed. Copy-traders follow the manager and launches get front-run.'),
    ('Keep it private', 'Investors must trust that weights add up to 100%, respect the cap and avoid excluded tokens.'),
    ('Tranche', 'The policy is proven in zero knowledge. One tranche opens on request. The rest stays sealed.'),
]
for i, (t, body) in enumerate(cards):
    x = 160 + i * 545
    d.rounded_rectangle((x, 470, x + 505, 880), radius=32, fill=(14, 18, 27), outline=(40, 50, 64), width=2)
    d.rounded_rectangle((x, 470, x + 505, 477), radius=3, fill=ACC if i == 2 else (90, 100, 116))
    d.text((x + 40, 520), t, font=font(SG, 44, 'Bold'), fill=ACC if i == 2 else TEXT)
    words = body.split(); lines = []; cur = ''
    f = font(INTER, 30, 400)
    for w in words:
        tt = (cur + ' ' + w).strip()
        if d.textlength(tt, font=f) <= 425: cur = tt
        else: lines.append(cur); cur = w
    lines.append(cur)
    y = 610
    for ln in lines:
        d.text((x + 40, y), ln, font=f, fill=(200, 210, 222)); y += 44
bg.save('profile-assets/video/s-problem.png')

bg, d = base()
logo = Image.open('docs/logo-mark.png').convert('RGB').resize((300, 300), Image.LANCZOS)
m = Image.new('L', logo.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 299, 299), 48, fill=255)
bg.paste(logo, (810, 170), m)
d.text((W // 2, 520), 'Tranche', font=font(SG, 120, 'Bold'), fill=TEXT, anchor='ma')
d.text((W // 2, 680), 'Prove the basket policy. Open one tranche. Keep the rest sealed.', font=font(SG, 44, 'Medium'), fill=ACC, anchor='ma')
d.text((W // 2, 790), 'silizabusiness.github.io/tranche', font=font(MONO, 34), fill=(214, 222, 232), anchor='ma')
d.text((W // 2, 850), 'github.com/silizabusiness/tranche', font=font(MONO, 34), fill=MUTED, anchor='ma')
bg.save('profile-assets/video/s-outro.png')
print('cards ok')
