from PIL import Image, ImageDraw, ImageFont, ImageFilter
W, H = 1280, 720
bg = Image.new('RGB', (W, H), (6, 8, 14))
glow = Image.new('RGB', (W, H), (6, 8, 14))
gd = ImageDraw.Draw(glow)
gd.ellipse((-200, -260, 620, 380), fill=(10, 40, 40))
gd.ellipse((820, 380, 1500, 980), fill=(12, 30, 34))
glow = glow.filter(ImageFilter.GaussianBlur(120))
bg = Image.blend(bg, glow, 0.9)
d = ImageDraw.Draw(bg)
for x in range(0, W, 48):
    d.line((x, 0, x, H), fill=(11, 14, 22))
for y in range(0, H, 48):
    d.line((0, y, W, y), fill=(11, 14, 22))

SG = '/usr/share/fonts/truetype/sand-box/google/Space Grotesk/SpaceGrotesk-VariableFont_wght.ttf'
INTER = '/usr/share/fonts/truetype/sand-box/google/Inter/Inter-VariableFont_opsz,wght.ttf'
MONO = '/usr/share/fonts/truetype/sand-box/google/Geist Mono/GeistMono-VariableFont_wght.ttf'
def font(path, size, weight=None):
    f = ImageFont.truetype(path, size)
    if weight:
        try: f.set_variation_by_axes([weight])
        except Exception:
            try: f.set_variation_by_name(weight)
            except Exception: pass
    return f

logo = Image.open('docs/logo-mark.png').convert('RGB').resize((300, 300), Image.LANCZOS)
mask = Image.new('L', logo.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0, 0, 299, 299), radius=48, fill=255)
# card behind logo
card = (96, 210, 96 + 340, 210 + 340)
d.rounded_rectangle(card, radius=56, fill=(10, 13, 20), outline=(40, 52, 66), width=2)
bg.paste(logo, (116, 230), mask)

f_kicker = font(MONO, 22, 500)
f_title = font(SG, 118, 'Bold')
f_sub = font(SG, 40, 'Medium')
f_body = font(INTER, 25, 400)
f_chip = font(INTER, 21, 600)

x = 496
d.text((x, 118), 'BNB PRIVACY HACKATHON  ·  TRACK FOUR.MEME', font=f_kicker, fill=(45, 212, 191))
d.text((x - 4, 160), 'Tranche', font=f_title, fill=(236, 241, 247))
d.text((x, 312), 'Verifiable baskets of Four.meme', font=f_sub, fill=(214, 222, 232))
d.text((x, 362), 'and Stock Meme tokens', font=f_sub, fill=(214, 222, 232))
d.text((x, 432), 'Prove the basket policy in zero knowledge.', font=f_body, fill=(150, 162, 180))
d.text((x, 468), 'Open one tranche. Keep the rest sealed.', font=f_body, fill=(150, 162, 180))

chips = ['Salted Merkle root', 'ZK policy proof', 'Anchored on BSC testnet']
cx = x
for c in chips:
    w = d.textlength(c, font=f_chip)
    d.rounded_rectangle((cx, 540, cx + w + 32, 582), radius=21, fill=(12, 20, 26), outline=(45, 212, 191), width=1)
    d.text((cx + 16, 549), c, font=f_chip, fill=(94, 234, 212))
    cx += w + 44
print('chips end', cx)
bg.save('profile-assets/banner.png', optimize=True)
bg.save('docs/tranche-banner.png', optimize=True)
