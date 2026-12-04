"""Build the field loadout cels from the registered illustrations. Requires Pillow."""
from pathlib import Path
from statistics import median
from PIL import Image, ImageDraw, ImageFilter

SOURCE = Path(__file__).resolve().parent
ART = SOURCE.parent / 'dist' / 'art'
MASTER = 144
CELL = 96
ROWS = 6


def art_tile(master, row, column):
    tile = master.crop((column*MASTER, row*MASTER, (column+1)*MASTER, (row+1)*MASTER))
    return tile.resize((CELL, CELL), Image.Resampling.LANCZOS)


def muzzle(tile):
    alpha = tile.getchannel('A')
    for x in reversed(range(CELL)):
        ys = [y for y in range(10,62) if alpha.getpixel((x,y))>142]
        if ys:
            return (x, round(median(ys)))
    raise ValueError('Missing raised kit')


def rest_in_hands(under, overlay, region):
    # Keep the drawn fingers and their silhouettes in front of the equipment.
    result = Image.alpha_composite(under, overlay)
    for y in range(region[1],region[3]):
        for x in range(region[0],region[2]):
            r,g,b,a=under.getpixel((x,y))
            if a>150 and r>106 and 17<r-g<74 and 13<g-b<68:
                result.putpixel((x,y),(r,g,b,a))
    return result


def launcher(person):
    # The same shoulder and both hands that hold the compact issued kit carry
    # this broader olive silhouette. It shares their cel during every motion.
    tip_x,tip_y=muzzle(person)
    kit=Image.new('RGBA', person.size)
    brush=ImageDraw.Draw(kit)
    butt_x, butt_y = 44,tip_y+5
    end_x,end_y = min(94,tip_x+2),tip_y
    brush.line((butt_x,butt_y,end_x,end_y), fill='#393c32',width=7)
    brush.line((butt_x,butt_y-1,end_x,end_y-1),fill='#73775b',width=4)
    brush.line((butt_x+1,butt_y-2,end_x-1,end_y-2),fill='#a9a082',width=1)
    brush.line((end_x-1,end_y-3,end_x,end_y+2),fill='#4b5042',width=2)
    return rest_in_hands(person,kit,(43,tip_y-5,77,tip_y+10)),(end_x,end_y)


def mortar(person,row):
    # A small emplacement sits on the same baseline as the kneeling crew.
    # The maps and supply bags remain beside the person who operates it.
    hand_x, hand_y = [(52,62),(49,70),(52,65),(50,66),(50,68),(53,63)][row]
    end_x,end_y=hand_x+10,hand_y-7
    foot_x,foot_y=hand_x-1,89
    kit=Image.new('RGBA',person.size);brush=ImageDraw.Draw(kit)
    brush.ellipse((foot_x-7,foot_y-1,end_x+8,92),fill=(53,47,34,80))
    brush.line((foot_x,foot_y,end_x,end_y),fill='#373e35',width=6)
    brush.line((foot_x,foot_y-1,end_x-1,end_y),fill='#797c65',width=3)
    brush.line((hand_x+4,hand_y+6,end_x+9,foot_y+1),fill='#555a46',width=2)
    brush.line((end_x-2,end_y-1,end_x+2,end_y+1),fill='#a7a18a',width=2)
    brush.line((foot_x-5,foot_y+1,foot_x+6,foot_y+1),fill='#504e3f',width=3)
    return rest_in_hands(person,kit,(hand_x-8,hand_y-3,hand_x+5,hand_y+5)),(end_x,end_y)


def build():
    master=Image.open(SOURCE/'loadout-people.webp').convert('RGBA')
    assert master.size==(MASTER*7,MASTER*ROWS)
    ready=Image.new('RGBA',(CELL*7,CELL*ROWS))
    motion=Image.new('RGBA',(CELL*2,CELL*ROWS))
    anchors=[]
    for row in range(ROWS):
        poses=[art_tile(master,row,col) for col in range(7)]
        # A person supplies the whole silhouette. There is no free equipment
        # sprite in the browser and no rifle in the unissued column.
        cels=poses[:5]
        heavy,heavy_tip=launcher(poses[2])
        emplacement,emplacement_tip=mortar(poses[6],row)
        cels.extend([heavy,emplacement])
        anchors.append([(0,0),*[muzzle(tile) for tile in cels[1:5]],heavy_tip,emplacement_tip])
        for col,image in enumerate(cels):
            ready.alpha_composite(image,(col*CELL,row*CELL))
        for col,src in enumerate(poses[5:]):
            motion.alpha_composite(src,(col*CELL,row*CELL))
    ready.save(ART/'field-loadouts.webp',quality=93,alpha_quality=98,method=6)
    motion.save(ART/'field-support.webp',quality=93,alpha_quality=98,method=6)
    print('Muzzle coordinates:', anchors)


if __name__=='__main__':
    build()
