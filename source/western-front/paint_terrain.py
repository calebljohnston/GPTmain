"""Prepare the illustrated battlefields, sky extensions, road verges, and dressing. Run with Pillow."""
from pathlib import Path
from math import cos, exp, pi
import random

from PIL import Image, ImageEnhance, ImageFilter

SOURCE = Path(__file__).resolve().parent
OUTPUT = SOURCE.parent / 'dist' / 'art'
# Each 512×86 master has a different horizon. Register its walkable strip at the
# same height so boots and equipment stay attached when the battlefield changes.
LOCATIONS = [
    # Walkable strip boundary, chroma and reflected light.
    (.80, .76, '#d2bba0'),  # beach wrack and wash
    (.84, .75, '#d0c4a1'),  # grassy ditch
    (.91, .70, '#c7c8ba'),  # riparian weeds
    (.87, .73, '#cbbba6'),  # rubble and sleepers
    (.84, .73, '#c6cbd0'),  # snow lip
    (.82, .82, '#c3b19f'),  # shell grit
]
WIDTH, HEIGHT = 320, 72
SCALE = 2


def register_plate(master, road_level):
    boundary = round(master.height * road_level)
    out = Image.new('RGB', (WIDTH, HEIGHT))
    for top, bottom, dest_top, dest_bottom in [(0, boundary, 0, 54), (boundary, master.height, 54, HEIGHT)]:
        band = master.crop((0, top, master.width, bottom))
        out.paste(band.resize((WIDTH, dest_bottom - dest_top), Image.Resampling.LANCZOS), (0, dest_top))
    return out


def grade(plate, scene, saturation, reflected, colors=48):
    # Broad background shapes should read at small phone sizes. Leave architecture
    # at eye level legible and lower the contrast of clutter underneath the actors.
    plate = ImageEnhance.Color(plate).enhance(saturation)
    plate = ImageEnhance.Contrast(plate).enhance(.90)
    soft = plate.filter(ImageFilter.GaussianBlur(.82 if scene == 1 else .62))
    haze = Image.blend(soft, Image.new('RGB', plate.size, reflected), .28 if scene == 1 else .22)
    mask = Image.new('L', plate.size)
    pixels = mask.load()
    for y in range(plate.height):
        py = y * HEIGHT / plate.height
        for x in range(plate.width):
            px = x * WIDTH / plate.width
            # Atmospheric perspective groups treeline values behind the squad.
            mid = exp(-((py - 49) / 15) ** 2)
            left = exp(-((px - 72) / 51) ** 2)
            right = exp(-((px - 246) / 43) ** 2)
            pixels[x, y] = round(255 * (.30 + mid * (.34 + .32 * max(left, right))))
    plate = Image.composite(haze, plate, mask)
    return plate.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')


# Side facing the camera, sun-facing rim, and crest height in source pixels.
SHOULDERS = [
    ((76, 59, 52), (209, 179, 138), (10, 4, 6, 1, 0, 2, 1, 7)),    # beach scrape
    ((45, 52, 37), (157, 166, 87),  (13, 5, 8, 1, 0, 2, 2, 9)),    # vegetation bank
    ((41, 54, 57), (155, 167, 147), (10, 4, 7, 1, 1, 3, 2, 13)),   # river bank
    ((55, 52, 51), (169, 146, 125), (7,  4, 5, 0, 1, 3, 1, 8)),    # rail ballast
    ((67, 78, 97), (200, 214, 222), (10, 3, 7, 1, 0, 2, 4, 10)),   # snow on slate
    ((63, 53, 52), (179, 150, 123), (12, 4, 6, 1, 0, 3, 1, 9)),    # bluff shoulder
]


def near_edge(plate, scene):
    """Paint the camera-side lip of the road as an independent foreground plane."""
    width, height = plate.size
    shade, light, profile = SHOULDERS[scene]
    landmarks = (0, .09, .23, .37, .55, .71, .88, 1)
    rgba = Image.new('RGBA', plate.size)
    road, out = plate.load(), rgba.load()
    noise = random.Random(825 + scene)
    station = 0
    for x in range(width):
        t = x / (width-1)
        while station < len(landmarks)-2 and t > landmarks[station+1]:
            station += 1
        mix = (t-landmarks[station])/(landmarks[station+1]-landmarks[station])
        blend = (1-cos(pi*mix))/2
        rise = (1-blend)*profile[station] + blend*profile[station+1]
        uneven = noise.choice([0,0,0,.38,.80]) if rise>2 else 0
        top = max(0, round(height-1 - (rise+uneven)*height/HEIGHT))
        for y in range(top,height):
            f=(y-top)/max(1,height-top)
            # Sample a different, closer piece of material than the far plate
            # underneath. A sliver of the top plane catches the local sunlight.
            src_x = (x+round(width*.081)-round(f*width*.009)) % width
            src_y = min(height-1, round(height*.885 + height*.110*f))
            material = road[src_x,src_y][:3]
            target, amount = (light, .22) if y-top < max(1, .66*height/HEIGHT) else (shade, .24+.14*f)
            if rise<=1.8: amount*=.45
            out[x,y] = tuple(round(a*(1-amount)+b*amount) for a,b in zip(material,target))+(255,)
    return rgba



def generate():
    master = Image.open(SOURCE / 'terrain-plates.webp').convert('RGB')
    sheet_size = (WIDTH*SCALE, HEIGHT*SCALE*len(LOCATIONS))
    terrain = Image.new('RGB', sheet_size)
    verge = Image.new('RGBA', sheet_size)
    for i, (road_level, chroma, reflected) in enumerate(LOCATIONS):
        row = master.crop((0, 86*i, 512, 86*(i+1)))
        plate = grade(register_plate(row, road_level), i, chroma, reflected)
        edge = near_edge(plate, i)
        size = (WIDTH*SCALE, HEIGHT*SCALE)
        terrain.paste(plate.resize(size, Image.Resampling.NEAREST), (0, i*size[1]))
        verge.paste(edge.resize(size, Image.Resampling.NEAREST), (0, i*size[1]))
    for name, image in [('terrain', terrain), ('verge', verge)]:
        image.save(OUTPUT / f'frontline-{name}.webp', lossless=True, method=6)


def portrait_plate(row, road_level, size):
    """Register the walkable edge of the tall illustration to the actors' far lane."""
    horizon_end = round(row.height * road_level)
    road_start = round(size[1] * .75)
    plate = Image.new('RGB', size)
    for top, end, dest_top, dest_end in ((0, horizon_end, 0, road_start),
                                        (horizon_end, row.height, road_start, size[1])):
        band = row.crop((0, top, row.width, end))
        plate.paste(band.resize((size[0], dest_end-dest_top), Image.Resampling.LANCZOS), (0, dest_top))
    return plate


def generate_portrait():
    source = Image.open(SOURCE / 'terrain-portrait-plates.webp').convert('RGB')
    cell = (720, 302)
    rows = len(LOCATIONS)
    atlas_size = (cell[0], cell[1] * rows)
    terrain = Image.new('RGB', atlas_size)
    # Where the six full-height paintings meet sand, grass, bank, railbed,
    # snow and grit. This keeps architectural proportions intact above them.
    road_edges = (.86, .86, .86, .83, .86, .85)
    for i, (_, chroma, reflected) in enumerate(LOCATIONS):
        row = source.crop((0, source.height*i//rows, source.width, source.height*(i+1)//rows))
        composed = portrait_plate(row, road_edges[i], cell)
        terrain.paste(grade(composed, i, chroma, reflected, colors=192), (0, i*cell[1]))

    terrain_path = OUTPUT / 'frontline-terrain-portrait.webp'
    terrain.save(terrain_path, quality=87, method=6)
    # Start from the decoded scene so native terrain colour is consistent.
    decoded = Image.open(terrain_path).convert('RGB')
    verge = Image.new('RGBA', atlas_size)
    for i in range(rows):
        edge = near_edge(decoded.crop((0, i*cell[1], cell[0], (i+1)*cell[1])), i)
        verge.paste(edge, (0, i*cell[1]))
    verge.save(OUTPUT / 'frontline-verge-portrait.webp', lossless=True, method=6)


def generate_sky():
    # The art extends the original sky, roofs and tree crowns beyond the old
    # frame. Each cut was registered against the landscape's top landmark band.
    master = Image.open(SOURCE / 'terrain-upper-plates.webp').convert('RGB')
    base = Image.open(OUTPUT / 'frontline-terrain.webp').convert('RGB')
    frame = (WIDTH, 54)
    atlas = Image.new('RGB', (WIDTH*2, frame[1]*2*len(LOCATIONS)))
    for i, cut in enumerate([87, 87, 86, 85, 87, 87]):
        src = master.crop((0, 133*i, master.width, 133*i + cut))
        top = src.resize(frame, Image.Resampling.LANCZOS)
        # Match the boundary's local reflected colours while preserving the
        # higher-altitude cloud values. The two planes meet inside this band.
        edge = base.crop((0, i*HEIGHT*SCALE, base.width, i*HEIGHT*SCALE+2))
        edge = edge.resize((WIDTH, 1), Image.Resampling.LANCZOS)
        for y in range(frame[1]-3, frame[1]):
            row = top.crop((0, y, WIDTH, y+1))
            top.paste(Image.blend(row, edge, (y-frame[1]+4)/4), (0, y))
        top = top.quantize(colors=70, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
        atlas.paste(top.resize((WIDTH*2, frame[1]*2), Image.Resampling.NEAREST), (0, i*frame[1]*2))
    atlas.save(OUTPUT / 'frontline-sky.webp', quality=88, method=6)


def generate_dressing():
    # Mid-distance objects and the camera-side road verge have different
    # silhouettes by location. All twelve share a cell size and foot baseline.
    source = Image.open(SOURCE / 'field-dressing-source.webp').convert('RGBA')
    atlas = Image.new('RGBA', (4*128, 3*96))
    for i in range(12):
        x, y = (i%4)*192, (i//4)*144
        item = source.crop((x, y, x+192, y+144)).resize((128, 96), Image.Resampling.LANCZOS)
        alpha = item.getchannel('A').point(lambda v: 0 if v < 70 else min(255, round(v*1.15)))
        color = ImageEnhance.Color(item.convert('RGB')).enhance(.75)
        # Neutralise isolated near-white source highlights under daylight.
        color = ImageEnhance.Contrast(color).enhance(.88)
        color = color.quantize(colors=50, method=Image.Quantize.MEDIANCUT,
                               dither=Image.Dither.NONE).convert('RGBA')
        color.putalpha(alpha)
        atlas.paste(color, ((i%4)*128, (i//4)*96))
    atlas.save(OUTPUT / 'frontline-dressing.webp', quality=93, method=6)


def generate_cover():
    # Each column shares one scale and boot baseline so knocked-down stones
    # stay on the same spot while the defense changes during the roll.
    source = Image.open(SOURCE / 'cover-cels.webp').convert('RGBA')
    cover = source.resize((128*3, 80*2), Image.Resampling.LANCZOS)
    alpha = cover.getchannel('A')
    cover = ImageEnhance.Color(cover.convert('RGB')).enhance(.81)
    cover.putalpha(alpha)
    cover.save(OUTPUT / 'field-cover.webp', quality=93, alpha_quality=99, method=6)


if __name__ == '__main__':
    generate()
    generate_portrait()
    generate_sky()
    generate_dressing()
    generate_cover()
