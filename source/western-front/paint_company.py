"""Draw the field company's nine actors and eight animation frames. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw
from math import hypot

ART = Path(__file__).resolve().parents[1] / 'dist' / 'art'
SIZE = 96
ROLES = ('rifle','scout','engineer','medic','operator','driver','officer','enemyRifle','enemyHeavy')
POSES = ('idle','aim','recoil','stride-a','stride-b','stride-c','crouch','kit')

def ramp(values):
    return tuple('#'+s for s in values.split())
# The five values run from the cool outline through shadow/local/light to
# the small sunward rim. Front and rear limbs have separate material ramps.
LINE='#282c30'
FAR=ramp('282b2b 333c38 4b5143 687054 959268')
WOOL=ramp('2c3030 495047 6d7758 9da16d c8bc84')
OCHRE=ramp('322c30 574837 897347 b4a567 dfca86')
TEAL=ramp('293237 3f5351 63816c 94a987 bdca9a')
BLUE=ramp('252d34 3e515a 627c82 91a7a3 c3c7ae')
NAVY=ramp('232b34 35434e 536575 7f9096 aab7ad')
RED=ramp('372c2b 623e30 99573b c77d52 e9a16c')
LEATHER=ramp('2e2a2b 514234 7f5c3e ab8151 d2a574')
STEEL=ramp('273035 3d4c51 637879 99a9a0 cdd1b9')
WOOD=ramp('322f2a 5b4736 916644 bb945e e2bc83')
SKIN=ramp('3b3130 77503c b57c51 dca273 f2ca91')
DEEPSKIN=ramp('362d2c 654633 966344 bf8b5e dfb87d')
LIGHTSKIN=ramp('423537 815747 b57f69 dfa984 f5d4a7')
BONE=ramp('30363a 716f61 a7a58b d5d3ad f2e5be')
UNIFORM=(WOOL,TEAL,OCHRE,WOOL,TEAL,LEATHER,WOOL,BLUE,NAVY)
FLESH=(SKIN,DEEPSKIN,SKIN,LIGHTSKIN,DEEPSKIN,SKIN,LIGHTSKIN,SKIN,DEEPSKIN)

class Cel:
    """Local painting coordinates face right; the enemy plates face left."""
    def __init__(self, enemy):
        self.enemy=enemy
        self.image=Image.new('RGBA',(SIZE,SIZE))
        self.draw=ImageDraw.Draw(self.image)
    def xy(self,x,y):
        return round(95-x if self.enemy else x),round(y)
    def polygon(self,points,color):
        self.draw.polygon([self.xy(*v) for v in points],fill=color)
    def line(self,points,color,w=1):
        self.draw.line([self.xy(*v) for v in points],fill=color,width=w)
    def at(self,x,y):
        def poly(points,c):
            self.polygon([(x+a,y+b) for a,b in points],c)
        def line(points,c,w=1):
            self.line([(x+a,y+b) for a,b in points],c,w)
        return poly,line

def sleeve(c,a,b,wa,wb,palette,far=False):
    """Paint a curved silhouette and stepped planes rather than a straight tube."""
    dx=b[0]-a[0];dy=b[1]-a[1];length=hypot(dx,dy) or 1
    nx,ny=dy/length,-dx/length
    if ny+(nx if not c.enemy else -nx)>0:
        nx,ny=-nx,-ny
    def uv(t,v):
        w=wa+(wb-wa)*t
        return (a[0]+dx*t+nx*w*v,a[1]+dy*t+ny*w*v)
    def fill(points,idx):
        c.polygon([uv(t,v) for t,v in points],palette[idx])
    fill([(-.09,-.52),(.04,-.97),(.33,-1.09),(.67,-.93),(1.02,-.83),(1.12,-.42),(1.08,.54),(.94,.86),(.64,.84),(.43,1.07),(.16,.99),(-.08,.51)],0)
    fill([(-.02,-.48),(.11,-.85),(.35,-.94),(.64,-.78),(.95,-.75),(1.01,-.46),(.99,.49),(.89,.71),(.61,.70),(.39,.91),(.15,.80),(-.02,.44)],1)
    fill([(.02,-.04),(.17,-.43),(.47,-.37),(.66,-.03),(.94,.04),(.95,.45),(.82,.66),(.53,.60),(.37,.83),(.13,.67)],2)
    fill([(.04,.22),(.11,.03),(.31,.17),(.49,.11),(.61,.28),(.54,.48),(.30,.74),(.13,.65)],3)
    if not far:fill([(.07,.36),(.14,.24),(.30,.34),(.23,.55),(.10,.64)],4)
    fill([(.64,-.70),(.79,-.58),(.89,-.19),(.82,-.12),(.71,-.3)],0)
    fill([(.69,-.05),(.83,.05),(.91,.26),(.79,.16)],3)
    fill([(.92,-.70),(1.0,-.49),(.98,.45),(.91,.69),(.88,.53),(.93,.18)],1)

def boot(c,heel,far=False):
    x,y=heel;p,l=c.at(x,y);r=FAR if far else LEATHER
    p([(-6,-14),(3,-14),(6,-10),(6,-7),(10,-5),(15,-4),(17,-1),(16,2),(9,3),(-6,2),(-8,0),(-7,-7)],r[0])
    p([(-5,-13),(2,-13),(5,-10),(4,-7),(7,-5),(10,-4),(15,-3),(15,0),(8,1),(-5,0),(-6,-4)],r[2])
    p([(-5,-8),(-2,-11),(2,-11),(3,-8),(2,-5),(-1,-2),(-6,-2)],r[1])
    p([(4,-6),(8,-5),(11,-4),(14,-4),(14,-2),(7,-2),(4,-3)],r[3])
    l([(-5,-12),(1,-12),(3,-10)],r[3],2)
    l([(-2,-8),(2,-9)],r[3]);l([(-1,-6),(3,-7)],r[3])
    l([(-5,0),(3,1),(9,1),(15,0)],r[1],2)
    if not far:l([(8,-4),(12,-4)],r[4])

def leg(c,hip,knee,foot,pal,far=False):
    sleeve(c,hip,knee,7.9,6.9,pal,far)
    sleeve(c,(knee[0],knee[1]-2),(foot[0],foot[1]-9),6.2,4.5,pal,far)
    boot(c,foot,far)

def pouch(c,x,y,w,h,pal,buckle=False):
    p,l=c.at(x,y)
    p([(1,0),(w-2,-1),(w,1),(w,h-2),(w-2,h),(2,h),(0,h-3),(0,2)],pal[0])
    p([(2,1),(w-2,1),(w-1,3),(w-2,h-2),(3,h-1),(1,h-3)],pal[2])
    p([(1,2),(w-1,1),(w-2,5),(w//2+1,7),(1,5)],pal[3])
    l([(2,1),(w-3,0)],pal[4])
    l([(2,5),(w//2,7),(w-2,5)],pal[1])
    if buckle:l([(w//2,5),(w//2,8)],LEATHER[1],2);l([(w//2,6),(w//2+1,6)],STEEL[4])

def pack(c,x,y,role,cloth):
    p,l=c.at(x,y)
    if role in ('officer','driver'):return
    if role=='operator':
        p([(-19,8),(-20,-4),(-17,-6),(-5,-6),(-3,20),(-15,22),(-20,19)],STEEL[0])
        p([(-18,-4),(-6,-4),(-5,17),(-9,19),(-16,19)],STEEL[2])
        p([(-19,-4),(-16,-6),(-8,-6),(-6,-4),(-15,-2)],STEEL[3]);l([(-17,-5),(-18,-25)],STEEL[0],2);l([(-19,-24),(-18,-25)],STEEL[4])
        for n in [1,5,9]:l([(-17,n),(-10,n-1)],STEEL[1],2)
        pouch(c,x-18,y+12,10,9,LEATHER);return
    compact=role in ('scout','enemyRifle')
    pouch(c,x-(15 if compact else 20),y,13 if compact else 18,18 if compact else 24,WOOD if role=='engineer' else WOOL,True)
    p([(-17,1),(-19,-3),(-16,-6),(-6,-6),(-3,-3),(-4,1),(-7,3)],cloth[0]);p([(-16,-4),(-7,-5),(-4,-3),(-6,0),(-15,1),(-17,-1)],cloth[3]);l([(-14,-3),(-13,1)],LEATHER[0],2)
    if role=='engineer':
        l([(-18,-7),(-11,20)],LEATHER[0],3);l([(-17,-8),(-10,19)],LEATHER[3])
        p([(-21,-14),(-16,-15),(-13,-12),(-13,-8),(-16,-3),(-20,-5),(-22,-10)],STEEL[0])
        p([(-19,-13),(-16,-14),(-15,-10),(-17,-6),(-20,-7)],STEEL[3])
    if role=='enemyHeavy':
        for j in range(4):p([(-19+j*2,9+j*2),(-16+j*2,8+j*2),(-14+j*2,12+j*2),(-17+j*2,13+j*2)],OCHRE[3])

def coat(c,x,y,role,pal):
    p,l=c.at(x,y)
    # Broad shoulder under a narrow neck. The open skirt overlaps the raised knee.
    p([(-12,3),(-7,-5),(1,-7),(8,-5),(14,0),(16,5),(12,12),(8,20),(10,24),(7,29),(1,29),(-4,26),(-11,29),(-16,26),(-13,18),(-16,10)],pal[0])
    p([(-11,3),(-6,-4),(2,-5),(8,-3),(13,2),(13,6),(10,12),(6,20),(8,25),(6,27),(0,27),(-4,24),(-11,27),(-14,25),(-11,16),(-13,9)],pal[2])
    p([(-12,3),(-6,-4),(1,-5),(5,-3),(2,2),(-4,5),(-8,12),(-12,12)],pal[3])
    p([(-9,1),(-4,-3),(1,-4),(2,-2),(-4,2),(-9,4)],pal[4])
    p([(10,-1),(14,4),(10,11),(6,14),(3,20),(-6,19),(-9,16),(-4,14),(0,8),(7,5)],pal[1])
    p([(-12,20),(-7,18),(1,22),(-5,22),(-11,25),(-14,25)],pal[3]);p([(1,21),(6,18),(7,23),(5,25)],pal[3])
    l([(-10,-1),(5,14)],LEATHER[0],4);l([(-9,-2),(6,13)],OCHRE[3],2)
    l([(-12,18),(-6,20),(7,18)],LEATHER[0],5);l([(-11,17),(-4,19),(7,17)],LEATHER[3],2)
    pouch(c,x-12,y+16,9,9,LEATHER,True);pouch(c,x-2,y+17,8,8,OCHRE)
    p([(-2,-4),(5,-5),(10,-1),(8,3),(2,3)],RED[2] if role=='scout' else pal[1])
    if role=='scout':
        p([(-4,-3),(-8,-2),(-14,-5),(-11,-1),(-17,1),(-11,3),(-2,1)],RED[2])
        l([(-11,-3),(-6,-1),(-2,-1)],RED[3])
    if role=='enemyHeavy':
        for j in range(4):
            i=j*3
            l([(-5+i,1+i),(-2+i,-1+i)],LEATHER[0],4);l([(-5+i,1+i),(-2+i,-1+i)],OCHRE[3],2)
    if role=='medic':
        l([(-8,-1),(4,16)],BONE[2],4)
        pouch(c,x+3,y+12,13,12,BONE,True)
    if role=='officer':
        p([(1,-2),(5,0),(4,4),(1,2)],BONE[3]);l([(-3,16),(8,6)],LEATHER[3],3)

def head(c,x,y,role,flesh,cloth):
    p,l=c.at(x,y);skin=flesh
    # Distinct jaw, visible ear, brow, turned nose; keep large flat cheek shapes.
    p([(-6,2),(-1,3),(6,1),(8,7),(4,12),(-2,12),(-7,7)],skin[1])
    p([(-8,-7),(-2,-11),(6,-10),(10,-7),(11,-4),(10,-1),(14,2),(13,4),(11,4),(11,8),(8,10),(3,11),(-2,8),(-7,5),(-10,1)],skin[0])
    p([(-7,-6),(-1,-9),(6,-8),(9,-6),(10,-3),(8,-1),(12,2),(12,3),(9,3),(10,6),(8,8),(4,9),(0,7),(-5,5),(-8,0)],skin[2])
    p([(-7,-2),(-3,-4),(3,-4),(8,-5),(9,-3),(5,-2),(5,0),(3,0),(1,3),(-3,3),(-3,6),(-6,4)],skin[1])
    p([(5,-3),(9,-4),(10,-3),(9,-1),(12,2),(9,2),(7,0),(6,2),(3,3),(2,1)],skin[3])
    p([(2,3),(6,1),(8,2),(6,4),(2,5)],skin[4])
    p([(1,6),(5,5),(8,5),(10,4),(9,7),(5,8),(1,7)],skin[3])
    p([(-6,0),(-4,-2),(-1,-1),(-2,3),(-4,5),(-6,3)],skin[3])
    l([(-5,1),(-3,0),(-4,2)],skin[1])
    l([(6,-2),(9,-3)],LINE,2);l([(8,-1),(9,-1)],BONE[3]);p([(9,-1),(10,-1),(9,0)],LINE)
    l([(8,4),(10,4)],skin[0]);l([(5,8),(8,7)],skin[4])
    # Eyewear, facial hair and the hat's shape do most of the work at phone scale.
    if role in ('engineer','enemyHeavy'):
        p([(3,4),(8,3),(11,3),(11,5),(7,5),(4,6)],LEATHER[1]);l([(3,8),(6,9),(9,8)],LEATHER[2],2)
    if role=='officer':
        p([(-14,-8),(-13,-14),(-7,-17),(2,-18),(9,-16),(12,-12),(11,-8),(16,-6),(14,-4),(5,-4),(-1,-3),(-11,-4)],cloth[0])
        p([(-12,-10),(-11,-14),(-6,-16),(2,-16),(8,-14),(10,-12),(8,-10),(-4,-8)],cloth[2])
        p([(-10,-13),(-6,-16),(2,-16),(3,-14),(-6,-12)],cloth[4])
        l([(-10,-7),(-1,-8),(9,-9)],LEATHER[3],3);l([(2,-11),(4,-12)],OCHRE[4],2)
        p([(3,-7),(10,-9),(16,-7),(13,-5),(5,-4)],LEATHER[0]);l([(6,-7),(13,-8)],LEATHER[3]);return
    if role in ('scout','driver'):
        cap=TEAL if role=='scout' else LEATHER
        p([(-13,-3),(-14,-9),(-10,-14),(-6,-17),(2,-18),(7,-16),(10,-12),(11,-8),(13,-5),(8,-4),(4,-5),(-2,-4),(-6,-1),(-11,0)],cap[0])
        p([(-12,-8),(-9,-13),(-5,-16),(1,-16),(6,-14),(8,-11),(9,-7),(5,-7),(-1,-6),(-7,-4),(-12,-3)],cap[2])
        p([(-11,-10),(-8,-13),(-4,-15),(0,-15),(0,-13),(-4,-11),(-8,-8),(-11,-7)],cap[3])
        l([(-8,-12),(-5,-15),(-1,-15)],cap[4],2)
        l([(-11,-4),(-3,-7),(7,-8)],cap[1],3);l([(-10,-5),(-4,-7),(6,-9)],cap[3],2)
        if role=='scout':
            for k in [0,4,8]:l([(-8+k,-7),(-6+k,-11)],cap[1])
        else:
            p([(-14,-4),(-9,-6),(-5,-4),(-5,1),(-8,6),(-12,5),(-14,2)],LEATHER[1])
            l([(-12,-3),(-9,-4),(-8,0),(-11,3)],LEATHER[3],2)
            l([(-9,-10),(-1,-11),(8,-12)],LINE,3)
            for bx in (0,6):
                p([(bx-2,-13),(bx+2,-14),(bx+4,-12),(bx+3,-10),(bx-1,-9),(bx-3,-10)],STEEL[0])
                l([(bx-1,-12),(bx+2,-13)],STEEL[4],2)
        return
    r=BLUE if role.startswith('enemy') else cloth
    if role.startswith('enemy'):
        shell=[(-14,-5),(-12,-12),(-8,-16),(-3,-18),(5,-17),(10,-14),(12,-9),(14,-7),(16,-6),(15,-4),(9,-4),(4,-4),(1,-1),(-7,1),(-14,1),(-17,-2)]
    else:
        shell=[(-16,-3),(-15,-7),(-12,-12),(-8,-16),(-3,-18),(3,-18),(9,-15),(12,-11),(12,-8),(15,-7),(16,-5),(12,-3),(3,-3),(-6,-1),(-12,0),(-16,-1)]
    p(shell,r[0]);p([(-14,-5),(-11,-11),(-7,-14),(-2,-17),(3,-16),(8,-14),(10,-11),(11,-8),(13,-6),(5,-6),(-3,-4),(-11,-2),(-14,-2)],r[2])
    p([(-12,-7),(-9,-12),(-5,-15),(1,-16),(5,-15),(6,-13),(0,-11),(-4,-9),(-7,-5),(-13,-3)],r[3])
    if c.enemy:p([(2,-15),(5,-15),(9,-12),(11,-9),(8,-10),(5,-12)],r[4])
    else:p([(-12,-8),(-9,-13),(-5,-15),(0,-16),(1,-14),(-4,-13),(-9,-9)],r[4])
    p([(-13,-3),(-7,-4),(4,-7),(12,-8),(15,-6),(12,-5),(4,-5),(-6,-2),(-13,0)],r[1])
    l([(-13,-3),(-7,-4),(3,-6),(10,-7)],r[3],2)
    l([(-11,-1),(-8,4),(-4,7),(1,8)],LEATHER[1],2)
    if role=='rifle':
        for a,b in [(-9,-9),(-5,-12),(-1,-14),(3,-13),(6,-11),(-7,-6),(-1,-8)]:
            l([(a,b),(a+2,b+2)],r[1])
    if role=='medic':
        p([(-11,-12),(-5,-15),(1,-14),(1,-9),(-5,-7),(-10,-8)],BONE[3])
        l([(-8,-11),(-1,-13)],RED[2],2)
    if role=='engineer':
        l([(-13,-7),(-6,-8),(7,-11)],LEATHER[1],3)
        for a in (-3,4):
            p([(a-3,-11),(a+1,-13),(a+4,-11),(a+3,-8),(a,-7),(a-3,-8)],STEEL[0])
            l([(a-1,-10),(a+1,-11)],STEEL[4],2)

def grip(c,x,y,pal):
    p,l=c.at(x,y)
    p([(-4,-2),(-2,-4),(2,-4),(4,-2),(4,0),(6,1),(4,4),(-1,5),(-4,3)],pal[0])
    p([(-3,-1),(-1,-3),(2,-3),(3,-1),(2,0),(4,1),(3,3),(0,3),(-3,2)],pal[2])
    p([(-2,-1),(-1,-3),(2,-3),(3,-1),(1,-1),(-1,1)],pal[3]);l([(-1,-2),(1,-3)],pal[4])
    l([(1,2),(3,1)],pal[1])

def weapon(c,x,y,role,aiming):
    heavy=role=='enemyHeavy';slope=0 if aiming else .29
    def coords(points):return [(x+a,y+b+a*slope) for a,b in points]
    def p(pts,col):c.polygon(coords(pts),col)
    def l(pts,col,w=1):c.line(coords(pts),col,w)
    length=31 if heavy else 25 if role=='scout' else 29
    p([(-14,1),(-11,-1),(-5,-1),(0,-3),(14,-3),(18,-2),(19,1),(9,3),(4,3),(2,6),(-2,6),(-3,4),(-9,7),(-13,6)],WOOD[0])
    p([(-12,1),(-7,0),(-4,1),(1,-2),(15,-2),(17,0),(13,1),(3,2),(0,4),(-2,3),(-7,4),(-12,5)],WOOD[2])
    l([(-11,1),(-7,1),(-5,2)],WOOD[4]);l([(-3,1),(2,-1),(12,-1)],WOOD[3],2)
    p([(-2,-3),(0,-5),(9,-5),(11,-4),(13,-4),(14,-3),(length,-3),(length,-1),(10,-1),(6,0),(0,0)],STEEL[0])
    l([(1,-4),(9,-4),(11,-3)],STEEL[3]);l([(14,-3),(length-2,-3)],STEEL[2]);l([(length-3,-4),(length-1,-4)],STEEL[3])
    p([(1,3),(2,6),(5,7),(8,5),(7,1),(6,2),(6,4),(4,5)],STEEL[0])
    if heavy:
        p([(6,1),(14,1),(13,7),(11,9),(6,8),(3,5)],STEEL[0]);p([(7,3),(12,2),(12,5),(10,7),(6,5)],STEEL[2])
        p([(12,-6),(22,-6),(24,-4),(22,-2),(12,-2)],STEEL[0])
        for j in (14,17,20):l([(j,-5),(j+1,-5)],STEEL[3])
        l([(21,0),(23,5)],STEEL[2],2)
    else:l([(-9,6),(-3,9),(8,8),(15,2)],LEATHER[1])
    return (x+length,y-2+length*slope)

def field_tool(c,x,y,role):
    p,l=c.at(x,y)
    if role=='scout':
        p([(-4,-4),(-1,-6),(3,-6),(4,-5),(10,-6),(12,-5),(12,1),(9,3),(5,2),(1,3),(-3,1)],STEEL[0])
        p([(-1,-5),(3,-5),(4,-2),(2,1),(-1,0)],STEEL[2]);p([(6,-4),(10,-5),(11,-4),(10,0),(6,1),(5,-2)],STEEL[2])
        l([(7,-3),(9,-4)],STEEL[4],2)
    elif role=='operator':
        p([(-1,-6),(5,-6),(7,-4),(5,-2),(4,-1),(3,3),(5,4),(2,6),(-3,4),(-3,1),(0,-1)],STEEL[0]);l([(-1,-5),(3,-6)],STEEL[3],2)
        l([(-1,5),(-4,9),(-9,10),(-12,7)],STEEL[1])
    elif role in ('officer','rifle','enemyRifle'):
        p([(-7,-3),(-3,-5),(2,-3),(7,-6),(12,-3),(9,5),(4,7),(-2,5),(-7,7)],BONE[1])
        p([(-6,-2),(-3,-4),(2,-2),(4,5),(-2,4),(-6,5)],BONE[3])
        p([(3,-2),(7,-5),(11,-3),(8,4),(4,5)],BONE[2]);l([(-4,2),(0,0),(6,1),(9,-2)],TEAL[2])
    elif role=='engineer':
        l([(-4,5),(7,-10)],STEEL[0],4);l([(-3,5),(6,-9)],STEEL[3],2)
        p([(3,-11),(5,-15),(7,-15),(7,-12),(10,-11),(12,-14),(13,-12),(11,-7),(6,-6)],STEEL[1]);l([(5,-12),(7,-9),(10,-9)],STEEL[4])
    else:
        pouch(c,x-6,y-3,16,11,BONE if role=='medic' else WOOL,True)
        if role=='medic':l([(-3,-1),(3,-1)],RED[2],2);l([(-3,2),(1,2)],RED[2])

def soldier(row,col):
    role,pose=ROLES[row],POSES[col]
    c=Cel(row>=7);cloth=UNIFORM[row];flesh=FLESH[row]
    ready=pose in ('aim','recoil')
    walking=col in (3,4,5)
    acting=pose=='kit' or (pose=='idle' and role in ('scout','engineer','medic','operator','driver','officer'))
    gun_up=ready or (pose=='idle' and role in ('enemyHeavy','enemyRifle'))
    heavy=role=='enemyHeavy';low=pose=='crouch' or (heavy and not walking) or (role=='scout' and not walking)
    # hip, near knee, near ankle, far knee, far ankle are staged per key pose.
    # One boot stays under load in the three stride frames, the other clears.
    if walking:
        steps=[((41,57),(56,66),(65,88),(32,74),(17,83)),((47,56),(46,69),(43,88),(63,67),(52,76)),((43,56),(33,71),(21,82),(56,64),(62,88))]
        h,nk,nf,fk,ff=steps[col-3]
    elif low:
        h=(35,70 if pose=='crouch' else 65 if heavy else 63)
        if pose=='recoil':h=(32,h[1]+3)
        if heavy and pose=='idle':h=(34,69)
        # Gunner braces with one knee on the earth. Scouts balance on the
        # back toe in a low three-point stance and can move off quickly.
        nk=(h[0]+18,h[1]+(3 if heavy else 1));nf=(h[0]+17,88)
        fk=(h[0]-5 if heavy else h[0]-11,86);ff=(h[0]-17,84 if heavy else 87)
    elif ready:
        h=(40 if col==1 else 36,53 if col==1 else 56)
        nk=(h[0]+13,69 if col==1 else 68);nf=(57,88)
        if role=='engineer':h=(h[0]-1,h[1]+4);nk=(h[0]+16,70);nf=(60,88)
        elif role=='officer':h=(h[0]+2,h[1]-1);nk=(h[0]+7,71);nf=(53,88)
        elif role=='operator':h=(h[0]+1,h[1]+3);nk=(h[0]+5,72);nf=(50,88)
        fk=(34 if col==1 else 32,70);ff=(21,88)
    else:
        h=(40+[0,-1,-4,-2,-3,1,4,1,0][row],55+[1,2,6,3,4,3,-2,2,2][row])
        nk=(h[0]+8,72);nf=(h[0]+7,88);fk=(h[0]-11,73);ff=(h[0]-14,87)
    leg(c,(h[0]-3,h[1]),fk,ff,FAR,True);leg(c,(h[0]+1,h[1]),nk,nf,cloth)
    lean=8 if (low or ready) else 6 if walking else [2,7,5,3,3,1,-1,3,7][row]
    if pose=='recoil':lean-=5
    x=h[0]+lean;y=h[1]-24+(4 if pose=='kit' else 0)
    pack(c,x,y,role,cloth)
    muzzle_x=min(62,x+15) if gun_up else x+11
    muzzle_y=y+(1 if gun_up else 13)+(0 if pose!='recoil' else -3)
    if acting:
        tool_x=x+(16 if role in ('scout','operator') else 18)
        tool_y=y+(-7 if role in ('scout','operator') else 12)
        far_hand=(tool_x+2,tool_y+2);near_hand=(tool_x-4,tool_y+2)
    else:
        far_hand=(muzzle_x+11,muzzle_y+(0 if gun_up else 4));near_hand=(muzzle_x+1,muzzle_y+2)
    far_elbow=(x+15,y+15) if not walking else (x+14+(col-4)*2,y+13)
    sleeve(c,(x+5,y+2),far_elbow,6.0,4.7,FAR,True)
    sleeve(c,far_elbow,far_hand,4.7,3.1,FAR,True)
    coat(c,x,y,role,cloth)
    hx=x+7+(3 if gun_up else 0);hy=y-10+(3 if gun_up else 0)
    head(c,hx,hy,role,flesh,cloth)
    if role=='enemyHeavy':
        # A short scarf protects the neck behind the broad shoulder of the
        # gunner. Leave a bright strip of brass across the forward shoulder.
        p,l=c.at(x,y)
        p([(-6,-4),(-1,-5),(7,-3),(10,2),(6,4),(2,2),(-4,0)],NAVY[1])
        l([(-5,-3),(0,-3),(5,-1)],NAVY[3],2)
        for j in range(4):
            d=j*3
            p([(-7+d,-3+d),(-4+d,-4+d),(-2+d,d),(-5+d,1+d)],LEATHER[0])
            l([(-6+d,-3+d),(-4+d,d)],OCHRE[4],2)
    if acting:field_tool(c,tool_x,tool_y,role)
    else:weapon(c,muzzle_x,muzzle_y,role,gun_up)
    grip(c,*far_hand,flesh)
    near_elbow=(x-3,y+11) if gun_up else (x-4,y+17)
    if role in ('scout','operator') and acting:near_elbow=(x+2,y+11)
    if walking:near_elbow=(x-7+3*(col-4),y+16-(col%2)*2)
    sleeve(c,(x-6,y),near_elbow,9.4 if heavy else 8.5 if role=='engineer' else 7.3,7.0 if heavy else 6.0,cloth)
    rolled=role in ('scout','engineer','driver')
    sleeve(c,near_elbow,(near_hand[0]-2,near_hand[1]+1),5.8,3.6,flesh if rolled else cloth)
    if rolled:
        sleeve(c,(x-5,y+7),(near_elbow[0]+1,near_elbow[1]),6.0,6.1,cloth)
    grip(c,*near_hand,LEATHER if role in ('engineer','driver','enemyHeavy') else flesh)
    if role=='medic':
        p,l=c.at(x,y)
        p([(-12,3),(-8,2),(-3,3),(-2,8),(-7,9),(-12,8)],BONE[3])
        l([(-10,5),(-5,5)],RED[2],2)
    if role=='engineer':
        p,l=c.at(x-8,y)
        p([(-6,4),(-2,1),(4,1),(5,4),(2,7),(-3,8),(-6,6)],LEATHER[1]);l([(-5,4),(-2,2),(3,2)],LEATHER[3],2)
    if role=='officer':
        p,l=c.at(x-6,y)
        p([(-5,3),(-1,1),(3,2),(2,6),(-2,7),(-5,6)],cloth[1])
        l([(-4,3),(-1,4),(2,2)],OCHRE[3]);l([(-4,5),(-1,6),(2,4)],OCHRE[4])
    return c.image

if __name__=='__main__':
    atlas=Image.new('RGBA',(SIZE*len(POSES),SIZE*len(ROLES)))
    for i,_ in enumerate(ROLES):
        for j,_ in enumerate(POSES):atlas.alpha_composite(soldier(i,j),(j*SIZE,i*SIZE))
    atlas.save(ART/'field-company.webp',lossless=True,method=6)
