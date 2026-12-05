"""Draw Foothold's 32px side-view squad cels. Feet share row 30 in every pose."""
from pathlib import Path
from PIL import Image, ImageDraw

ROLES = [
    ('#707a4b','#b5bd77'), ('#517c72','#94c6a1'), ('#a76b36','#e6ae64'),
    ('#969980','#e6dbc0'), ('#507b8a','#9ac8bf'), ('#79704d','#d9b672')
]
INK, LEATHER, SKIN, LIGHT = '#242b2b','#694731','#c98d64','#f5c492'
BOOTS, PANTS = '#343c3b','#58614f'

def cel(role, kit, pose):
    pic = Image.new('RGBA',(32,32))
    d = ImageDraw.Draw(pic)
    coat, trim = ROLES[role]
    crouch = (role == 1 or (kit == 6) or (pose == 1 and role in (0,2)))
    lean = 1 if pose == 2 else 0
    y = 3 if crouch else 0
    def poly(points, fill, outline=INK):
        d.polygon([(x+lean,h+y) for x,h in points], fill, outline)
    def rect(box, fill):
        x,h,r,b=box
        d.rectangle((x+lean,h+y,r+lean,b+y),fill)
    # Far leg, near leg, puttees and the lit edges of the boots.
    back = 4 if crouch or role in (0,4) else 7
    d.polygon([(11,19+y),(16,20+y),(12,26),(back+3,29),(back,29),(8,24)],BOOTS,INK)
    d.line((11,23+y,back+2,28),'#77806a',2)
    d.rectangle((back-1,28,back+4,30),INK)
    toe=19 if role%2==0 or crouch else 16
    d.polygon([(12,19+y),(18,18+y),(toe+1,23+y),(toe-1,28),(toe+2,29),(toe+3,30),(toe-4,30),(toe-4,26),(toe-3,24),(12,23+y)],PANTS,INK)
    d.line((toe-3,27,toe,27),'#989071');d.line((toe-1,29,toe+2,29),'#877459')
    # A separate pack silhouette reads behind the coat even at 1x resolution.
    poly([(7,10),(11,9),(13,15),(11,20),(5,20),(4,16)],LEATHER)
    rect((5,12,8,16),'#a38d58')
    if role==4:
        rect((4,9,8,19),'#3f5552');rect((5,2,5,10),INK);rect((5,12,7,13),'#c6c68c')
    if role==2:
        poly([(3,8),(4,7),(6,10),(7,9),(6,7),(8,8),(8,11),(6,12),(7,18),(5,18)],'#a5aea0')
    poly([(11,9),(17,9),(19,12),(17,18),(19,21),(12,23),(8,21),(9,16),(8,13)],coat)
    rect((10,12,12,17),trim)
    d.line((11+lean,11+y,16+lean,19+y),'#d9bd83',1)
    rect((9,19,17,20),LEATHER);rect((12,19,14,20),'#c5ae78')
    # Face in profile, brow, ear, nose and jaw.
    poly([(12,4),(18,4),(19,7),(20,8),(18,9),(18,11),(14,11),(11,8)],SKIN)
    rect((16,7,18,7),LIGHT);rect((17,6,18,6),INK);rect((13,7,13,8),'#e3ab7e')
    if role==5:
        poly([(10,4),(10,2),(15,1),(19,2),(18,4),(21,4),(20,5),(11,5)],coat)
        rect((13,3,17,3),trim)
    else:
        poly([(9,6),(10,3),(12,1),(16,1),(18,2),(19,5),(20,5),(19,6),(15,6),(11,7)],coat)
        rect((12,2,16,2),trim);rect((10,5,18,5),'#475042')
    if role==1:
        rect((11,4,18,5),'#353f40');rect((14,4,16,4),'#accdc0')
    if role==3:
        rect((12,2,15,5),'#ebe4c6');rect((13,2,13,4),'#a74034');rect((12,3,14,3),'#a74034')
    # All carried weapons are drawn into the cel, underneath the hand.
    if 1<=kit<=5:
        tip=(29,27,30,29,30)[kit-1]
        poly([(13,14),(19,11),(tip,11),(tip,12),(21,13),(18,15),(14,17)],'#8a6848')
        rect((20,11,tip,11),'#bec1a3');rect((tip-1,11,tip,12),INK)
        if kit==3: rect((21,9,26,10),'#39454b')
        if kit==4: rect((20,13,22,15),'#495952')
        if kit==5:
            rect((13,10,30,13),INK);rect((15,10,28,12),'#82905d');rect((16,10,27,10),'#c6c68b')
        poly([(12,12),(15,12),(16,15),(20,12),(21,13),(18,16),(14,17),(12,15)],coat)
        rect((19,12,21,13),LIGHT)
    elif kit==6:
        d.line((19,28,24,19),INK,4);d.line((19,27,24,19),'#909a80',2)
        d.line((21,24,25,30),INK);d.line((17,30,23,30),INK)
        poly([(13,12),(15,12),(15,15),(20,15),(20,17),(14,17),(12,15)],coat)
        rect((18,15,20,16),LIGHT)
    else:
        arm = ([(12,12),(15,11),(19,12),(24,10),(25,11),(20,15),(15,15)] if pose==2 else
               [(12,12),(15,12),(17,15),(20,13),(21,14),(18,18),(14,17)] if role in (0,1,3) else
               [(12,12),(15,12),(16,14),(18,10),(20,10),(19,15),(16,17),(13,16)])
        poly(arm,coat); x,h=arm[3];rect((x,h,x+1,h+1),LIGHT)
        if role==4 and pose!=2: rect((17,9,20,10),'#303e3b')
    return pic

if __name__ == '__main__':
    atlas=Image.new('RGBA',(32*7,32*18))
    for pose in range(3):
        for role in range(6):
            for kit in range(7):
                atlas.paste(cel(role,kit,pose),(kit*32,(pose*6+role)*32))
    atlas.save(Path(__file__).with_name('squad-cels.webp'),lossless=True,method=6)
