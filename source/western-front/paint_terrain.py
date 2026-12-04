"""Prepare six illustrated backplates and their registered foreground. Run with Pillow."""
from pathlib import Path
from math import cos, exp, pi
import random

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

SOURCE = Path(__file__).resolve().parent
OUTPUT = SOURCE.parent / 'dist' / 'art'
# Each 512×86 master has a different horizon. Register its walkable strip at the
# same height so boots and equipment stay attached when the battlefield changes.
LOCATIONS = [
    # walkable strip starts, chroma, reflected light, local foreground features
    (.80, .76, '#d2bba0', ((69, 17, 4), (229, 12, 3))),  # beach wrack and wash
    (.84, .75, '#d0c4a1', ((55, 18, 5), (210, 14, 4))),  # grassy ditch
    (.91, .70, '#c7c8ba', ((61, 13, 3), (224, 22, 6))),  # riparian weeds
    (.87, .73, '#cbbba6', ((75, 20, 3), (234, 17, 4))),  # rubble and sleepers
    (.84, .73, '#c6cbd0', ((66, 18, 4), (213, 21, 5))),  # snow lip
    (.82, .82, '#c3b19f', ((61, 14, 4), (225, 16, 4))),  # shell grit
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


def near_edge(plate, scene, features):
    """Isolate the near-camera beach wash, scrub, rubble or snow from the painting."""
    rng = random.Random(825 + scene)
    mask = Image.new('L', plate.size)
    pen = ImageDraw.Draw(mask)
    for x in range(WIDTH):
        edges = 10 * max(0, 1 - x/30) ** 2 + 12 * max(0, 1 - (WIDTH-1-x)/27) ** 2
        clumps = sum(rise * (1 + cos(pi*(x-center)/radius))/2 for center, radius, rise in features if abs(x-center)<radius)
        noise = rng.choice([0, 0, 1, 1, 2]) if edges+clumps > .75 else 0
        top = max(0, round(HEIGHT - 1 - edges - clumps - noise))
        pen.line((x, top, x, HEIGHT-1), fill=255)
    edge = plate.convert('RGBA')
    edge.putalpha(mask)
    return edge


def generate():
    master = Image.open(SOURCE / 'terrain-plates.webp').convert('RGB')
    sheet_size = (WIDTH*SCALE, HEIGHT*SCALE*len(LOCATIONS))
    terrain = Image.new('RGB', sheet_size)
    verge = Image.new('RGBA', sheet_size)
    for i, (road_level, chroma, reflected, features) in enumerate(LOCATIONS):
        row = master.crop((0, 86*i, 512, 86*(i+1)))
        plate = grade(register_plate(row, road_level), i, chroma, reflected)
        edge = near_edge(plate, i, features)
        size = (WIDTH*SCALE, HEIGHT*SCALE)
        terrain.paste(plate.resize(size, Image.Resampling.NEAREST), (0, i*size[1]))
        verge.paste(edge.resize(size, Image.Resampling.NEAREST), (0, i*size[1]))
    for name, image in [('terrain', terrain), ('verge', verge)]:
        image.save(OUTPUT / f'frontline-{name}.webp', lossless=True, method=6)


def portrait_plate(row, scene, road_level, size):
    """Reframe the central landmarks for the taller field without moving the boss cues."""
    # Small horizontal crop around the registered scene anchor. Preserve every
    # boss light's normalized x even when the portrait camera is panned.
    x_anchor = {2: .52, 5: .73}.get(scene, .50)
    crop_width = round(row.width * .91)
    left = round((row.width - crop_width) * x_anchor)
    row = row.crop((left, 0, left + crop_width, row.height))
    # The original plates are 6:1. In a taller view most of the extra height
    # belongs in the sky, near slope and walking strip, not the arches or barrel.
    landmark = .445 if scene == 5 else .48
    core_scale = .65
    boundaries = [(0, 0), (.22, landmark + (.22-landmark)*core_scale),
                  (.60, landmark + (.60-landmark)*core_scale), (.75, .75), (1, 1)]
    rendered = Image.new('RGB', size)
    for (y0, d0), (y1, d1) in zip(boundaries, boundaries[1:]):
        t0 = round(y0 / .75 * road_level * row.height) if y0 <= .75 else row.height
        t1 = round(y1 / .75 * road_level * row.height) if y1 <= .75 else row.height
        top, bottom = round(d0*size[1]), round(d1*size[1])
        band = row.crop((0, t0, row.width, t1))
        rendered.paste(band.resize((size[0], bottom - top), Image.Resampling.LANCZOS), (0, top))
    return rendered


def generate_portrait():
    source = Image.open(SOURCE / 'terrain-portrait-plates.webp').convert('RGB')
    cell = (672, 168)
    rows = len(LOCATIONS)
    atlas_size = (cell[0], cell[1] * rows)
    terrain = Image.new('RGB', atlas_size)
    masks = []
    for i, (road, chroma, reflected, features) in enumerate(LOCATIONS):
        row = source.crop((0, source.height*i//rows, source.width, source.height*(i+1)//rows))
        composed = portrait_plate(row, i, road, cell)
        terrain.paste(grade(composed, i, chroma, reflected, colors=92), (0, i*cell[1]))
        template = Image.new('RGB', (WIDTH, HEIGHT))
        masks.append(near_edge(template, i, features).getchannel('A').resize(cell, Image.Resampling.NEAREST))

    terrain_path = OUTPUT / 'frontline-terrain-portrait.webp'
    terrain.save(terrain_path, quality=87, method=6)
    # Use the same decoded colors for the verge so there is no registration seam.
    decoded = Image.open(terrain_path).convert('RGB')
    verge = Image.new('RGBA', atlas_size)
    for i, mask in enumerate(masks):
        edge = decoded.crop((0, i*cell[1], cell[0], (i+1)*cell[1])).convert('RGBA')
        edge.putalpha(mask)
        verge.paste(edge, (0, i*cell[1]))
    verge.save(OUTPUT / 'frontline-verge-portrait.webp', lossless=True, method=6)


if __name__ == '__main__':
    generate()
    generate_portrait()
