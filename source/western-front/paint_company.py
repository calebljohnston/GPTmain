"""Build the nine field actors and their matching die portraits. Requires Pillow."""
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

SOURCE = Path(__file__).resolve().parent
ART = SOURCE.parent / 'dist' / 'art'
ROLES = ('rifle', 'scout', 'engineer', 'medic', 'operator', 'driver', 'officer', 'enemyRifle', 'enemyHeavy')
CELL = 96
MASTER = 144
MASTER_POSES = ('ready', 'aim', 'walk-contact', 'walk-push', 'crouch', 'use-kit', 'walk-pass')
POSES = ('ready', 'aim', 'recoil', 'walk-contact', 'walk-pass', 'walk-push', 'crouch', 'use-kit')
# Crops in normalized 96px coordinates, including each role's identification:
# scarf, knit cap, earphones/antenna, medic's helmet, goggles, service cap, bandolier.
HEAD = (
    (20, 11, 64, 55), (23, 18, 66, 61), (21, 10, 67, 56),
    (18, 14, 65, 61), (17, 12, 64, 59), (20, 14, 65, 59),
    (21, 9, 65, 53), (20, 14, 64, 58), (17, 7, 69, 59),
)


def pixel_finish(image):
    """Keep the transparent silhouette clean at 40–80 displayed pixels."""
    image = image.convert('RGBA')
    alpha = image.getchannel('A').point(lambda a: 0 if a < 53 else min(255, (a-53)*255/154))
    # An unsharp mask at the final pixel size holds the steel rim and facial features.
    # Clear chroma in transparent pixels before filtering the low-resolution colors.
    rgb = image.convert('RGBa').convert('RGBA').convert('RGB')
    sharpened = rgb.filter(ImageFilter.UnsharpMask(radius=.65, percent=90, threshold=4))
    sharpened.putalpha(alpha)
    return sharpened


def recoil(aim):
    """The shoulder absorbs the kick, the bent knees and soles stay planted."""
    # Deform the original pose around its hips; the visible firing actor and the
    # muzzle anchor use the same still-facing-right cell coordinate system.
    size = aim.width
    mesh = []
    for top, bottom, shift_top, shift_bottom, raise_top, raise_bottom in (
        (0, 32, 2.2, 3.1, .6, 1.4), (32, 58, 3.1, .65, 1.4, .25),
        (58, 76, .65, 0, .25, 0), (76, 96, 0, 0, 0, 0),
    ):
        mesh.append(((0, top, size, bottom),
                    (shift_top, top+raise_top, shift_bottom, bottom+raise_bottom,
                     size+shift_bottom, bottom+raise_bottom, size+shift_top, top+raise_top)))
    return aim.transform((size,size), Image.Transform.MESH, mesh, resample=Image.Resampling.BICUBIC)


def illustrated_cel(master, role, pose, size):
    x = MASTER_POSES.index(pose)*MASTER
    tile = master.crop((x,role*MASTER,x+MASTER,(role+1)*MASTER))
    return tile.resize((size,size), Image.Resampling.LANCZOS)


def build():
    master = Image.open(SOURCE/'company-cels.webp').convert('RGBA')
    assert master.size == (MASTER*len(MASTER_POSES), MASTER*len(ROLES))
    field = Image.new('RGBA', (CELL*len(POSES), CELL*len(ROLES)))
    portraits = Image.new('RGBA', (64*len(ROLES),64))
    for i, role in enumerate(ROLES):
        poses = {pose:illustrated_cel(master,i,pose,CELL) for pose in MASTER_POSES}
        poses['recoil'] = recoil(poses['aim'])
        for j, pose in enumerate(POSES):
            tile = pixel_finish(poses[pose])
            if role.startswith('enemy'):
                tile = ImageOps.mirror(tile)
            field.alpha_composite(tile,(j*CELL,i*CELL))
        x,y,r,b = HEAD[i]
        bust = master.crop((round(x*MASTER/CELL),round(i*MASTER+y*MASTER/CELL),
                            round(r*MASTER/CELL),round(i*MASTER+b*MASTER/CELL)))
        bust = pixel_finish(bust.resize((64,64),Image.Resampling.LANCZOS))
        if role.startswith('enemy'):
            bust = ImageOps.mirror(bust)
        portraits.alpha_composite(bust,(64*i,0))
    field.save(ART/'field-company.webp',quality=94,alpha_quality=98,method=6)
    portraits.save(ART/'field-portraits.webp',lossless=True,method=6)


if __name__ == '__main__':
    build()
