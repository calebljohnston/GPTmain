"""Paint the side-view company animation atlas. Run from any folder with Pillow."""
from pathlib import Path
from math import hypot
from PIL import Image, ImageDraw

SIZE = 96
ART = Path(__file__).resolve().parents[1] / 'dist' / 'art'
ROLES = ('rifle', 'scout', 'engineer', 'medic', 'operator', 'driver', 'officer', 'enemyRifle', 'enemyHeavy')
POSES = ('idle', 'aim', 'recoil', 'stride-a', 'stride-b', 'stride-c', 'crouch', 'kit')

# Deep shadow, shadow, local colour, warm light, hard edge light.
FABRICS = {
 'rifle': ('#242925','#414738','#687050','#96966a','#b5ad7a'),
 'scout': ('#242922','#454936','#69704b','#959567','#b3aa7a'),
 'engineer': ('#2b2c24','#514e39','#797857','#a19b70','#c8b987'),
 'medic': ('#2b302b','#505947','#81866a','#a5ac86','#c2c39a'),
 'operator': ('#262d29','#444e41','#66765d','#949e77','#adb993'),
 'driver': ('#312c25','#544a39','#7a684f','#a08b67','#c2ad82'),
 'officer': ('#2c2c24','#4d4d38','#787754','#a39b6e','#beb181'),
 'enemyRifle': ('#202929','#384748','#5d6c69','#8c9890','#aab3a4'),
 'enemyHeavy': ('#222729','#394246','#596461','#848e87','#a6aa9a')}
def material_light(palette):
    # Canvas, wool and steel share the low sun. Raise facing planes and keep
    # inset seams dark so the modelling survives a 60-pixel battlefield tile.
    highlights=('#252a26','#454c40','#beaf82','#ebd5a1','#ffedb7')
    amounts=(.05,.0,.22,.33,.50)
    return tuple('#%02x%02x%02x'%blend(c,t,k) for c,t,k in zip(palette,highlights,amounts))

LEATHER=('#282821','#423a2b','#66513a','#8c6b47','#aa8656')
STEEL=('#263131','#3e4949','#616d6c','#87928a','#adb2a1')
CANVAS=('#302e22','#514b34','#7e7551','#a4996e','#c0b388')
SKINS=[('#40362d','#6a4f3c','#a37b58','#c49b70','#dcbb8f'),
       ('#45352d','#674a37','#8b6346','#b28a63','#d2a77e'),
       ('#42352f','#715340','#a47b5b','#cda582','#dfbc96')]
def blend(a,b,k):
    return tuple(round(x*(1-k)+y*k) for x,y in zip(bytes.fromhex(a[1:]), bytes.fromhex(b[1:])))
def darken(pal,k):
    return [('#%02x%02x%02x'%blend(c,'#292d2b',k)) for c in pal]

class Painter:
    def __init__(self,reverse):
        self.im=Image.new('RGBA',(SIZE,SIZE))
        self.d=ImageDraw.Draw(self.im)
        self.reverse=reverse
    def pt(self,p):
        x,y=p
        return (round(95-x if self.reverse else x),round(y))
    def poly(self,pts,col):
        self.d.polygon([self.pt(p) for p in pts],fill=col)
    def line(self,pts,col,w=1):
        self.d.line([self.pt(p) for p in pts],fill=col,width=w)
    def patch(self,x,y,pts,col):
        self.poly([(x+dx,y+dy) for dx,dy in pts],col)
    def hem(self,x,y,pts,col,w=1):
        self.line([(x+dx,y+dy) for dx,dy in pts],col,w)
    def segment(self,a,b,r1,r2,pal):
        # The faceted sleeve/trouser tapers at each sewn cuff. Keep the light
        # on the same side of the screen when a soldier turns left.
        dx,dy=b[0]-a[0],b[1]-a[1];size=hypot(dx,dy) or 1
        px,py=dy/size,-dx/size
        if (px*(-1 if self.reverse else 1)+py)<0:px,py=-px,-py
        def at(t,j):
            wid=r1*(1-t)+r2*t
            return (a[0]+dx*t+px*wid*j,a[1]+dy*t+py*wid*j)
        self.poly([at(-.03,-.72),at(.03,-1),at(.49,-1.05),at(.94,-.91),
                   at(1.05,-.6),at(1.04,.58),at(.94,.85),at(.59,.77),at(.41,1),at(.09,1)],pal[1])
        self.poly([at(.01,-.7),at(.02,.44),at(.4,.64),at(.86,.53),at(.99,-.19),
                   at(.91,-.68),at(.50,-.58),at(.36,-.86)],pal[2])
        self.poly([at(.03,-.63),at(.03,.14),at(.26,.31),at(.64,-.26),
                   at(.36,-.23),at(.31,-.55),at(.16,-.84)],pal[3])
        self.poly([at(.06,-.85),at(.12,-.90),at(.26,-.63),at(.20,-.39),at(.09,-.50)],pal[4])
        self.line([at(.60,-.67),at(.71,-.43),at(.76,.09)],pal[1])
        self.line([at(.81,-.52),at(.88,-.15),at(.91,.20)],pal[3])
        self.line([at(.96,-.73),at(1.0,.54)],pal[0])

def boot(p,x,y,back):
    pal=darken(LEATHER,.28) if back else LEATHER
    p.patch(x,y,[(-4,-9),(2,-9),(3,-5),(5,-3),(9,-2),(10,0),(10,1),(-5,1),(-5,-3)],pal[0])
    p.patch(x,y,[(-3,-8),(2,-8),(2,-4),(5,-2),(8,-2),(8,0),(-4,0)],pal[2])
    p.hem(x,y,[(-3,-8),(1,-8),(1,-6)],pal[3]);p.hem(x,y,[(2,-4),(4,-3),(7,-2)],pal[3])
def leg(p,hip,knee,heel,cloth,back=False):
    pal=darken(cloth,.34 if back else .14)
    p.segment(hip,knee,5.4,4.8,pal);p.segment(knee,(heel[0],heel[1]-7),4.9,3.0,pal)
    p.segment((heel[0]-.2,heel[1]-13),(heel[0],heel[1]-5),3.4,3.0,darken(CANVAS,.35 if back else .2))
    boot(p,*heel,back)

def gun(p,x,y,role,firing):
    # Coordinates follow the weapon's own axis. The barrel and wood stock have
    # a different silhouette at rest, held against the hip, and shouldered.
    dy=0 if firing else .20
    def q(pts):return [(x+i,y+j+i*dy) for i,j in pts]
    heavy=role=='enemyHeavy'
    p.poly(q([(-9,1),(-4,0),(2,-2),(19,-2),(21,0),(7,2),(2,4),(-7,5),(-10,6)]),LEATHER[0])
    p.poly(q([(-8,2),(0,0),(3,-1),(18,-1),(18,0),(4,1),(0,3),(-8,4)]),LEATHER[2])
    p.line(q([(-7,2),(0,0),(9,-1)]),LEATHER[4])
    p.poly(q([(0,-3),(12,-3),(13,-2),(23,-2),(23,0),(0,0)]),STEEL[0])
    p.line(q([(1,-3),(12,-3)]),STEEL[4]);p.line(q([(-4,1),(2,-1),(8,-1)]),LEATHER[4],2)
    barrel=31 if heavy else (23 if role=='scout' else 28)
    p.line(q([(15,-2),(barrel,-2)]),STEEL[0],2);p.line(q([(16,-3),(barrel-1,-3)]),STEEL[3]);p.line(q([(barrel-1,-3),(barrel,-3)]),STEEL[4])
    p.line(q([(1,2),(2,4),(4,4),(5,2)]),LEATHER[0])
    if heavy:
        p.poly(q([(6,1),(11,1),(9,7),(5,6)]),STEEL[1])
        p.line(q([(17,0),(16,5)]),STEEL[1])
        for i in (15,18,21):p.line(q([(i,-3),(i,-2)]),STEEL[4])
    else:p.line(q([(-6,5),(4,8),(13,6),(18,1)]),LEATHER[1])
def satchel(p,x,y,w,h,pal):
    sx=1 if p.reverse else -1
    p.patch(x,y,[(-w//2+1,-h//2),(w//2-1,-h//2),(w//2,-h//2+2),(w//2,h//2-1),(w//2-2,h//2+1),(-w//2+1,h//2),(-w//2,h//2-2)],pal[1])
    p.patch(x,y,[(-w//2+1,-h//2+2),(w//2-1,-h//2+1),(w//2-2,h//2-1),(-w//2+2,h//2-1)],pal[2])
    p.patch(x,y,[(-w//2,-h//2+1),(w//2,-h//2),(w//2-1,-1),(1,1),(-w//2,-1)],pal[3])
    p.hem(x,y,[(sx*(w//2-1),-h//2+1),(0,-h//2)],pal[4])
    p.hem(x,y,[(0,-1),(0,2)],pal[1])

def soldier(row,col):
    role=ROLES[row];pose=POSES[col];enemy=row>=7
    cloth=material_light(FABRICS[role]);skin=SKINS[[1,0,1,2,1,0,2,2,0][row]]
    p=Painter(enemy);crouch=pose=='crouch' or (role in ('scout','enemyHeavy') and pose in ('idle','aim','recoil','kit'))
    walking=pose.startswith('stride')
    aiming=pose in ('aim','recoil') or (role in ('rifle','enemyRifle','enemyHeavy') and pose=='idle')
    acting=pose=='kit' or (pose=='idle' and role in ('medic','operator','officer','scout'))
    hipx=45
    hipy=67 if crouch else 53+(2 if pose=='stride-b' else 1 if walking else 0)
    if crouch: back=((hipx-10,84),(hipx-18,89));front=((hipx+14,67),(hipx+13,89))
    elif pose=='stride-a':back=((hipx-5,71),(hipx-17,86));front=((hipx+13,72),(hipx+18,89))
    elif pose=='stride-b':back=((hipx+9,72),(hipx-1,81));front=((hipx-2,74),(hipx-6,89))
    elif pose=='stride-c':back=((hipx+11,71),(hipx+18,89));front=((hipx-6,72),(hipx-17,86))
    else:back=((hipx-5,73),(hipx-12,89));front=((hipx+9,71),(hipx+11,89))
    leg(p,(hipx-2,hipy),*back,cloth,True);leg(p,(hipx+1,hipy+1),*front,cloth)
    # Local torso frame leans into the forward foot and carries the head with it.
    x=hipx+(4 if crouch or walking else 1)+(2 if pose=='aim' else -3 if pose=='recoil' else 0)
    y=hipy-23+(1 if pose=='aim' else -1 if pose=='recoil' else 3 if pose=='kit' else 0)
    T=lambda pts,col:p.patch(x,y,pts,col)
    L=lambda pts,col,w=1:p.hem(x,y,pts,col,w)
    equip=role not in ('officer','driver')
    if equip:
        bag=darken(CANVAS,.22) if enemy else CANVAS
        if role=='operator':
            satchel(p,x-9,y+9,12,22,STEEL)
            L([(-13,2),(-15,-15)],STEEL[1]);L([(-14,3),(-13,0)],STEEL[3])
            for j in [1,3,5]:L([(-13,j+4),(-8,j+4)],STEEL[1])
        else:
            satchel(p,x-9,y+9,13,17,material_light(bag))
            T([(-16,0),(-15,-2),(-6,-1),(-4,2),(-5,4),(-16,3),(-17,1)],bag[1])
            L([(-15,-1),(-8,0),(-6,1)],bag[3])
            L([(-14,-1),(-14,3)],LEATHER[1])
            if role=='engineer':
                L([(-17,-4),(-10,21)],LEATHER[2],2);T([(-19,-5),(-18,-8),(-14,-8),(-13,-4),(-16,0)],STEEL[2])
    # Back arm supports the barrel or reaches forward with a kit.
    if aiming:gunx,guny=x+9,y+(1 if pose in ('aim','recoil') else 5)
    else:gunx,guny=x+7,y+12
    handFar=(gunx+10,guny+(0 if aiming else 3))
    handNear=(gunx+1,guny+2)
    if acting:
        gy=y+(-5 if role in ('scout','operator') else 11)
        handFar=(x+16,gy+1);handNear=(x+10,gy)
    p.segment((x+4,y+3),(x+13,y+13),4.7,3.5,darken(cloth,.22))
    p.segment((x+13,y+13),handFar,3.8,2.4,darken(cloth,.18))
    T([(-5,-1),(1,-3),(7,-1),(10,4),(7,11),(5,18),(7,24),(3,27),(-9,26),(-11,24),(-9,17),(-8,8),(-9,3)],cloth[0])
    T([(-5,0),(1,-2),(6,0),(8,3),(6,11),(4,18),(5,24),(1,25),(-8,25),(-9,23),(-7,15),(-8,6)],cloth[2])
    T([(-6,2),(-1,-1),(4,1),(5,4),(-1,7),(-5,14),(-7,21),(-8,20),(-6,10)],cloth[3])
    T([(7,5),(5,15),(2,19),(-6,18),(1,15),(3,11),(0,8)],cloth[1])
    T([(-7,20),(3,20),(6,24),(1,24),(-3,23),(-6,25),(-9,24)],cloth[2])
    L([(-6,1),(-2,0),(1,1)],cloth[4]);L([(3,9),(1,14),(3,15)],cloth[3])
    T([(-6,1),(-2,-1),(2,0),(2,2),(-2,3),(-4,5),(-7,4)],cloth[4])
    L([(-8,19),(-5,18),(-3,18)],cloth[3])
    # Straps cross outside the coat and disappear behind the belt pockets.
    L([(-4,1),(-1,5),(4,9),(5,14)],LEATHER[1],3);L([(-4,1),(0,5),(4,8)],CANVAS[3])
    L([(-8,18),(-3,20),(6,19)],LEATHER[0],3)
    satchel(p,x-5,y+19,6,6,CANVAS);satchel(p,x+2,y+19,5,6,LEATHER)
    hx=x+5+(3 if aiming else 0);hy=y-10+(2 if aiming else 0)
    H=lambda pts,col:p.patch(hx,hy,pts,col)
    K=lambda pts,col,w=1:p.hem(hx,hy,pts,col,w)
    H([(-4,2),(3,2),(4,8),(1,10),(-4,8)],skin[1])
    H([(-6,-3),(-5,-6),(3,-6),(7,-3),(6,-1),(8,1),(7,2),(7,4),(5,7),(1,7),(-3,5),(-5,2)],skin[1])
    H([(-1,-4),(4,-5),(6,-3),(5,0),(7,1),(6,2),(5,3),(5,5),(3,6),(0,5),(-2,3)],skin[2])
    H([(2,-3),(5,-3),(5,-1),(7,1),(5,1),(4,0),(2,0)],skin[3])
    K([(3,0),(4,0)],skin[0]);K([(4,3),(6,3)],skin[1]);K([(1,4),(3,5)],skin[3])
    H([(-4,-1),(-2,-1),(-2,2),(-4,3),(-5,1)],skin[3]);K([(-4,-1),(-3,0)],skin[2])
    H([(0,1),(3,0),(4,1),(6,1),(5,2),(2,3),(0,3)],skin[3])
    K([(2,1),(4,0),(5,1)],skin[4])
    K([(1,5),(3,6),(5,5)],skin[3])
    # Tin helmets, wool caps and an officer's peaked cap have separate silhouettes.
    hat=darken(cloth,.07) if not enemy else material_light(STEEL)
    if role=='officer':
        H([(-8,-7),(-4,-10),(3,-10),(8,-8),(7,-5),(10,-4),(7,-3),(-6,-3)],cloth[0])
        H([(-7,-7),(-3,-9),(3,-9),(7,-8),(5,-6),(-5,-5)],cloth[3]);K([(-5,-4),(5,-5)],LEATHER[3]);K([(3,-5),(4,-5)],CANVAS[4])
    elif role in ('scout','driver'):
        H([(-8,-4),(-8,-7),(-5,-10),(0,-11),(5,-9),(7,-6),(8,-4),(4,-3),(-4,-2)],hat[1])
        H([(-7,-7),(-4,-10),(0,-10),(4,-9),(4,-7),(0,-5),(-7,-5)],hat[2])
        H([(-6,-7),(-4,-9),(0,-10),(1,-9),(-1,-8),(-4,-7)],hat[4]);K([(-6,-4),(0,-5),(6,-5)],hat[3],2)
        if role=='driver':K([(-4,-6),(2,-7),(5,-7)],STEEL[0],2);K([(0,-7),(2,-7)],STEEL[3])
    else:
        H([(-9,-3),(-9,-6),(-7,-9),(-4,-11),(1,-12),(5,-10),(7,-7),(7,-5),(10,-4),(10,-3),(4,-2),(-3,-1),(-8,0)],hat[0])
        H([(-8,-5),(-7,-8),(-4,-10),(1,-11),(4,-9),(6,-6),(6,-4),(1,-3),(-7,-2)],hat[2])
        H([(-7,-6),(-5,-9),(-2,-10),(1,-10),(2,-8),(-1,-7),(-3,-4),(-7,-4)],hat[3])
        H(([(-1,-11),(2,-10),(4,-9),(6,-6),(3,-6),(1,-8)] if enemy else
           [(-7,-7),(-5,-10),(-2,-11),(1,-11),(-1,-9),(-4,-8)]),hat[4])
        K([(-7,-3),(-1,-4),(5,-5),(9,-4)],hat[3])
        if role=='rifle':
            for i,j in [(-5,-7),(-2,-8),(1,-9),(3,-7),(-4,-5),(0,-6)]:K([(i,j),(i+1,j+1)],hat[1])
        if role=='medic':
            T([(1,-18),(7,-19),(8,-15),(2,-14)],'#c7c3a2')
            L([(4,-18),(5,-15)],'#8e4939');L([(3,-16),(7,-17)],'#8e4939')
        K([(-5,-1),(-4,3),(0,6)],LEATHER[1])
    if acting:
        if role=='scout':
            p.patch(x+12,y-6,[(-2,-3),(4,-4),(8,-3),(8,1),(2,2),(-2,1)],STEEL[0])
            p.hem(x+12,y-6,[(0,-3),(6,-3)],STEEL[3])
        elif role=='operator':
            p.hem(x,y,[(7,-3),(11,-6),(14,-5)],STEEL[0],3);p.hem(x,y,[(10,-1),(10,8),(4,11)],STEEL[1])
        elif role=='officer':
            T([(7,9),(11,7),(15,9),(20,7),(18,14),(14,16),(9,14)],CANVAS[3]);L([(15,10),(14,14)],CANVAS[1])
        else:
            satchel(p,x+11,y+14,12,9,CANVAS)
            if role=='medic':
                L([(11,12),(11,16)],'#e1d6ad',3);L([(9,14),(13,14)],'#e1d6ad',2)
    else:gun(p,gunx,guny,role,aiming)
    p.patch(*handFar,[(-3,-1),(1,-2),(3,-1),(3,1),(1,3),(-2,3)],skin[2]);p.hem(*handFar,[(-1,-1),(2,-1)],skin[3])
    elbow=(x-1,y+13) if aiming else (x-1,y+16)
    if acting and role in ('scout','operator'):elbow=(x+3,y+9)
    p.segment((x-4,y+4),elbow,5.0,4.1,cloth)
    p.segment(elbow,(handNear[0]-2,handNear[1]+1),3.7,2.8,cloth)
    p.patch(*handNear,[(-3,0),(-1,-2),(2,-2),(3,-1),(2,0),(4,1),(2,3),(-1,3)],skin[2]);p.hem(*handNear,[(-1,-1),(1,-2),(2,-1)],skin[3])
    if role=='medic':
        T([(-8,6),(-3,4),(-1,9),(-6,11)],'#d6d2b0');L([(-6,8),(-3,7)],'#8b483a',2)
    return p.im

if __name__=='__main__':
    atlas=Image.new('RGBA',(SIZE*len(POSES),SIZE*len(ROLES)))
    for row,role in enumerate(ROLES):
        for col,pose in enumerate(POSES):
            atlas.alpha_composite(soldier(row,col),(col*SIZE,row*SIZE))
    atlas.save(ART/'field-company.webp',lossless=True,method=6)
