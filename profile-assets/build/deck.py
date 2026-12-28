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
ACC = (45, 212, 191); TEXT = (236, 241, 247); MUTED = (150, 162, 180); LINE = (40, 50, 64)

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

def panel(d, box, radius=28):
    d.rounded_rectangle(box, radius=radius, fill=(14, 18, 27), outline=LINE, width=2)

def header(bg, d, kicker, title, page):
    logo = Image.open('docs/logo-mark.png').convert('RGB').resize((64, 64), Image.LANCZOS)
    m = Image.new('L', logo.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 63, 63), 14, fill=255)
    bg.paste(logo, (110, 64), m)
    d.text((190, 80), 'Tranche', font=font(SG, 32, 'Bold'), fill=TEXT)
    d.text((110, 190), kicker, font=font(MONO, 24, 500), fill=ACC)
    d.text((106, 228), title, font=font(SG, 68, 'Bold'), fill=TEXT)
    d.text((W - 110, 84), f'{page} / 6', font=font(MONO, 22), fill=MUTED, anchor='ra')
    d.text((110, H - 70), 'BNB Privacy Hackathon · Track Four.meme', font=font(INTER, 22, 400), fill=MUTED)
    d.text((W - 110, H - 70), 'Pau Pérez', font=font(INTER, 22, 400), fill=MUTED, anchor='ra')

def wrap(d, text, f, width):
    words = text.split(); lines = []; cur = ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=f) <= width: cur = t
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines

def para(d, text, xy, f, width, fill, lh):
    x, y = xy
    for ln in wrap(d, text, f, width):
        d.text((x, y), ln, font=f, fill=fill); y += lh
    return y

slides = []

# 1 cover
bg, d = base()
logo = Image.open('docs/logo-mark.png').convert('RGB').resize((420, 420), Image.LANCZOS)
m = Image.new('L', logo.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 419, 419), 64, fill=255)
d.rounded_rectangle((150, 330, 150 + 480, 330 + 480), radius=80, fill=(10, 13, 20), outline=LINE, width=2)
bg.paste(logo, (180, 360), m)
d.text((740, 318), 'BNB PRIVACY HACKATHON  ·  TRACK FOUR.MEME', font=font(MONO, 28, 500), fill=ACC)
d.text((734, 366), 'Tranche', font=font(SG, 150, 'Bold'), fill=TEXT)
d.text((740, 560), 'Verifiable baskets of Four.meme', font=font(SG, 54, 'Medium'), fill=(214, 222, 232))
d.text((740, 628), 'and Stock Meme tokens', font=font(SG, 54, 'Medium'), fill=(214, 222, 232))
d.text((740, 724), 'Prove the basket policy in zero knowledge. Open one tranche.', font=font(INTER, 32, 400), fill=MUTED)
d.text((740, 768), 'Keep the rest sealed.', font=font(INTER, 32, 400), fill=MUTED)
d.text((740, 860), 'Pau Pérez  ·  silizabusiness.github.io/tranche', font=font(MONO, 26), fill=ACC)
slides.append(bg)

# 2 problem
bg, d = base()
header(bg, d, 'THE PROBLEM', 'Private strategy or public trust. Not both.', 2)
cols = [
    ('Publish the basket', 'Every token and weight becomes visible. Copy-traders follow the manager, launches get front-run, and holders see exactly how concentrated the basket is.'),
    ('Keep it private', 'Investors and auditors must trust the manager\'s word that weights add up to 100%, that no single meme dominates, and that no excluded token is inside.'),
    ('Tranche', 'The rules become publicly verifiable while the composition stays sealed. The manager opens one position only when an auditor or investor asks for it.'),
]
for i, (t, body) in enumerate(cols):
    x = 110 + i * 575
    panel(d, (x, 380, x + 535, 860))
    d.rounded_rectangle((x, 380, x + 535, 386), radius=3, fill=ACC if i == 2 else (90, 100, 116))
    d.text((x + 40, 430), t, font=font(SG, 42, 'Bold'), fill=ACC if i == 2 else TEXT)
    para(d, body, (x + 40, 510), font(INTER, 28, 400), 455, (200, 210, 222), 42)
para(d, 'Stock Meme tokens, quoted in tokenized stock assets on Four.meme, make baskets more common and the disclosure problem sharper.', (110, 910), font(INTER, 28, 400), 1700, MUTED, 40)
slides.append(bg)

# 3 how it works
bg, d = base()
header(bg, d, 'HOW IT WORKS', 'Seal, prove, anchor, open.', 3)
steps = [
    ('01', 'Seal', 'Each position gets a 32-byte salt and Pedersen commitments to its weight, token and category. keccak256 leaves form a Merkle root.'),
    ('02', 'Prove the policy', 'A zero-knowledge proof shows the weights sum to 10,000 bps, respect the cap, avoid excluded tokens and meet category minimums.'),
    ('03', 'Anchor', 'One BSC testnet transaction stores TRANCHE1: + root + policy hash in its calldata, fixing both in time.'),
    ('04', 'Open one tranche', 'A receipt reveals one position with its salt and Merkle path, bound to its sealed slot in the policy proof.'),
]
for i, (n, t, body) in enumerate(steps):
    x = 110 + i * 430
    panel(d, (x, 390, x + 395, 880))
    d.text((x + 36, 420), n, font=font(MONO, 30, 500), fill=ACC)
    d.text((x + 36, 480), t, font=font(SG, 40, 'Bold'), fill=TEXT)
    para(d, body, (x + 36, 560), font(INTER, 26, 400), 325, (200, 210, 222), 38)
    if i < 3:
        d.line((x + 398, 635, x + 428, 635), fill=ACC, width=3)
slides.append(bg)

# 4 product screenshot proofs
bg, d = base()
header(bg, d, 'SELECTIVE DISCLOSURE', 'One tranche open. Five stay sealed.', 4)
shot = Image.open('profile-assets/screen-2.png').convert('RGB')
shot = shot.crop((0, 250, 1440, 900)).resize((1080, int(650 * 1080 / 1440)), Image.LANCZOS)
panel(d, (104, 372, 104 + 1096, 372 + shot.height + 16), 22)
bg.paste(shot, (112, 380))
x = 1250
items = [
    ('Receipt contents', 'Symbol, token, category, weight, reference price, salt, commitment openings and Merkle path for one position.'),
    ('Not in the receipt', 'The tokens, categories and weights of the other five positions.'),
    ('Policy still proven', 'The attached zero-knowledge proof covers the whole basket, including the sealed tranches.'),
]
y = 380
for t, body in items:
    d.text((x, y), t, font=font(SG, 34, 'Bold'), fill=ACC)
    y = para(d, body, (x, y + 50), font(INTER, 26, 400), 560, (200, 210, 222), 38) + 36
slides.append(bg)

# 5 verification + chain
bg, d = base()
header(bg, d, 'AUDITOR DESK AND BNB CHAIN', 'Nineteen checks, including the live anchor.', 5)
shot = Image.open('profile-assets/screen-3.png').convert('RGB')
shot = shot.crop((0, 250, 1440, 900)).resize((1040, int(650 * 1040 / 1440)), Image.LANCZOS)
panel(d, (104, 372, 104 + 1056, 372 + shot.height + 16), 22)
bg.paste(shot, (112, 380))
x = 1210
rows = [
    ('Anchor transaction', '0x1a9832f7…b85640e2'),
    ('Block', '151,113,100 · BSC testnet'),
    ('Merkle root', '0x096424e7…ec4e0567'),
    ('Four.meme TokenManager2', '0x5c952063…9550762b · mainnet'),
    ('OpenFour Registry', '0x912CEf0C…D69F0B9550762b'[:0] + '0x912CEf0C…cFb317Ab94 · mainnet'),
]
y = 380
for k, v in rows:
    d.text((x, y), k, font=font(INTER, 24, 500), fill=MUTED)
    d.text((x, y + 34), v, font=font(MONO, 26, 500), fill=TEXT)
    y += 92
para(d, 'Tamper weight (demo) changes the disclosed weight and the desk rejects the receipt immediately.', (x, y + 4), font(INTER, 25, 400), 600, ACC, 36)
slides.append(bg)

# 6 different
bg, d = base()
header(bg, d, 'WHAT MAKES TRANCHE DIFFERENT', 'Baskets with proofs, anchored on BNB Chain.', 6)
points = [
    ('A different line of the track', 'Verifiable baskets of Four.meme and Stock Meme tokens with selective disclosure, rather than another sealed launch or holder proof.'),
    ('Zero-knowledge policy proofs', 'Pedersen commitments and sigma proofs on secp256k1 show the sum, cap, exclusion list and category balance without opening any position.'),
    ('Real reads and a real anchor', 'Six live Four.meme tokens read from TokenManager2, OpenFour Registry reads on mainnet and testnet, and a confirmed BSC testnet anchor.'),
    ('Complete auditor flow', 'Four working views, CSV import and export, 19 receipt checks, tamper detection and 30 automated tests.'),
]
for i, (t, body) in enumerate(points):
    x = 110 + (i % 2) * 870
    y = 380 + (i // 2) * 250
    panel(d, (x, y, x + 830, y + 220))
    d.text((x + 36, y + 30), t, font=font(SG, 36, 'Bold'), fill=ACC)
    para(d, body, (x + 36, y + 90), font(INTER, 26, 400), 760, (200, 210, 222), 38)
d.text((110, 905), 'Live demo   silizabusiness.github.io/tranche', font=font(MONO, 26), fill=TEXT)
d.text((110, 945), 'Code        github.com/silizabusiness/tranche', font=font(MONO, 26), fill=TEXT)
slides.append(bg)

for i, s in enumerate(slides):
    s.save(f'profile-assets/build/deck-{i+1}.png')
slides[0].save('docs/profile/tranche-pitch-deck.pdf', save_all=True, append_images=slides[1:], resolution=144)
slides[0].save('profile-assets/tranche-pitch-deck.pdf', save_all=True, append_images=slides[1:], resolution=144)
print('ok')
