"""Paint the terrain board's tabletop miniatures. Cells face right until row six."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps
import math

CELL = 96
SCALE = 3
KIT_TIPS = [89, 90, 80, 96, 91, 92, 72]
COATS = ['#637954', '#727757', '#77644c', '#77805c', '#536c67', '#69765b', '#737b7d']
HELMETS = ['#849365', '#a8936d', '#8b785c', '#879370', '#6a8580', '#596548', '#77848d']

class Counter:
    def __init__(self):
        self.image = Image.new('RGBA', (CELL*SCALE, CELL*SCALE))
        self.brush = ImageDraw.Draw(self.image)
    def xy(self, coords):
        return [int(v*SCALE) for v in coords]
    def oval(self, box, fill, outline=None, width=1):
        self.brush.ellipse(self.xy(box), fill, outline, width=round(width*SCALE))
    def polygon(self, coords, fill):
        self.brush.polygon(self.xy(coords), fill)
    def line(self, coords, color, width):
        self.brush.line(self.xy(coords), color, width=round(width*SCALE), joint='curve')
    def block(self, box, radius, fill, outline=None):
        self.brush.rounded_rectangle(self.xy(box), round(radius*SCALE), fill, outline, width=SCALE)
    def tile(self):
        return self.image.resize((CELL,CELL), Image.Resampling.LANCZOS)

def soldier(row, kit):
    p=Counter()
    enemy=row==6
    # Enamel rim and a low swaged brass edge read as a miniature board piece.
    p.oval((5,10,83,88), '#302f2a83')
    p.oval((5,6,82,83), '#303a31', '#2b332c', 2)
    p.oval((7,7,80,79), '#a8996f', '#dec891', 1)
    p.oval((10,10,77,76), '#283830' if not enemy else '#534430')
    p.oval((12,12,75,74), '#536254' if not enemy else '#79664e')
    p.oval((14,13,73,71), '#687665' if not enemy else '#87765d')
    p.polygon((14,53,31,68,58,68,73,52,69,63,61,71,26,71), '#3d5042' if not enemy else '#5d4c39')
    # Pack, broad shoulders and bent arms, foreshortened from above.
    p.block((20,27,38,58),5,'#443f34','#2e352c')
    p.line((24,28,24,56),'#9c8860',3)
    p.oval((26,19,53,41), COATS[row], '#303c32', 2)
    p.oval((26,46,54,67), COATS[row], '#303c32', 2)
    p.polygon((31,31,49,25,59,38,54,56,32,58,27,45),COATS[row])
    p.line((31,26,45,31,54,49),'#c6b18a',2)
    p.line((32,57,47,53,52,46),'#4b4d3d',3)
    p.line((43,23,53,26,60,40),'#303c31',7)
    p.line((44,22,53,25,60,39),COATS[row],5)
    p.oval((56,35,64,44),'#c6ac84','#766849')
    p.line((41,60,54,57,64,49),'#303c31',8)
    p.line((42,59,54,56,64,48),COATS[row],5)
    p.oval((61,44,69,52),'#c8b08a','#78674c')
    # Visor and circular helmet; a different insignia or pack for each role.
    p.oval((27,28,55,59),'#3b4035')
    p.oval((26,26,55,56),HELMETS[row],'#344032',2)
    p.oval((28,28,51,51),HELMETS[row])
    p.line((30,37,33,31,39,29,44,30),'#c5bd91',2)
    p.line((33,50,43,53,50,49),'#505745',2)
    if row==1:
        for y in [26,58]:
            p.oval((24,y,30,y+7),'#8b7854','#504e3d')
    if row==2:
        p.line((22,31,26,52),'#dad1b5',2)
        p.line((20,32,24,30,26,33),'#c1c0ab',3)
    if row==3:
        p.oval((32,32,47,47),'#dcd6b9')
        p.line((36,39,43,39),'#964c36',3)
        p.line((39,36,39,43),'#964c36',3)
    if row==4:
        p.line((20,29,12,18,10,13),'#3d4037',2)
        p.oval((20,36,26,44),'#bbb298')
    if row==5:
        p.line((38,32,45,39,38,46),'#ddc78e',2)
    # Each kit has its own painted outline and a known right-hand barrel endpoint.
    tip=76 if kit=='pistol' else KIT_TIPS[kit]
    if kit=='pistol':
        p.polygon((61,42,65,41,67,46,65,51,61,50),'#584431')
        p.block((59,39,tip,44),1,'#34423e','#28322f')
        p.line((61,40,tip-1,40),'#bfbdad',1)
        p.line((63,45,66,45,68,43),'#526055',1)
    elif kit==6:
        p.oval((51,47,69,61),'#353d35','#9e9d80',2)
        p.line((60,54,tip,41),'#2f3733',8)
        p.line((61,53,tip,41),'#9aa18a',5)
        p.oval((tip-4,37,tip+3,44),'#343e37','#b4b49b',1)
    elif kit==5:
        p.line((46,43,tip,43),'#2d3831',10)
        p.line((48,41,tip-2,41),'#9caa81',5)
        p.line((54,43,82,43),'#657855',2)
        p.line((88,38,88,47),'#4e5847',3)
    else:
        p.polygon((45,42,52,39,67,40,67,45,50,49,47,49),'#4b3b29')
        p.line((48,45,62,42),'#ae8054',4)
        p.line((57,42,tip,42),'#293433',4)
        p.line((63,41,tip-1,41),'#bbc1b1',1)
        p.line((58,43,74,43),'#796a52',3)
        if kit==3:
            p.block((61,37,74,41),1,'#2b3632')
            p.line((63,37,70,37),'#c2c5b3',1)
        if kit==4:
            p.oval((63,44,71,51),'#424d43','#798478')
            p.line((77,41,85,36),'#494f44',2)
    tile=p.tile()
    return ImageOps.mirror(tile) if enemy else tile

def defense(row, wear):
    p=Counter()
    if row in (7,8):
        if row==8:
            p.polygon((36,8,57,10,71,23,77,46,67,72,48,88,34,81,45,66,48,48,44,26),'#433f31')
            p.polygon((33,6,54,7,67,21,73,45,63,68,45,84,32,79,42,64,45,47,41,24),'#79734f')
        for i in range(7):
            if wear and (i==2 or (wear==2 and i in [4,5])): continue
            a=(i-3)*.32
            x,y=53-19*math.cos(a),47+38*math.sin(a)
            color=['#b9aa79','#a6966d','#baac80'][i%3] if row==7 else ['#948754','#877c51','#918255'][i%3]
            p.oval((x-6,y-10,x+8,y+12),'#514c3b')
            p.oval((x-7,y-11,x+6,y+9),color,'#756b50',1)
            p.line((x-4,y-5,x-4,y-1),'#dacba3',1)
    else:
        p.polygon((26,14,61,9,77,23,80,68,65,82,33,78,21,64),'#383b32')
        p.polygon((24,12,60,6,73,20,76,64,63,76,30,72,19,59),'#969984')
        p.polygon((31,18,58,13,66,23,69,59,61,67,35,64,27,55),'#727b70')
        p.line((26,17,23,56,32,69),'#c5c4ab',3)
        p.block((23,32,30,56),1,'#303c37')
        p.oval((40,28,61,50),'#474f46','#b0b29a',2)
        p.line((43,39,56,37),'#8f9682',2)
        if wear:
            p.line((67,22,57,26,61,32,51,38),'#464c44',3)
        if wear==2:
            p.polygon((20,49,32,41,39,47,33,57,41,61,26,65),'#484e43')
    return p.tile()

atlas=Image.new('RGBA',(CELL*7,CELL*10))
for r in range(7):
    for k in range(7):
        atlas.paste(soldier(r,k),(k*CELL,r*CELL))
for r in range(7,10):
    for damage in range(3):
        atlas.paste(defense(r,damage),(damage*CELL,r*CELL))
atlas.save(Path(__file__).with_name('view-pieces.webp'),lossless=True,method=6)
