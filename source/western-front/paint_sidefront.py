"""Author six single-plane side-scrolling landscapes and three damageable defenses.

Every tile has a straight walkable upper edge at row 120. All scenery is baked
into the tile, so a camera pan translates the complete illustration equally.
Run with Pillow from any directory to regenerate the lossless WebPs.
"""
from pathlib import Path
import math
import random

from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
W, H, ROAD = 480, 160, 120

# Sky zenith and horizon, background ink, middle-distance shadow and light,
# ground lip, subsurface highlights, main earth, recess, deep shadow.
PALETTES = {
    'beach': ['#7799ac','#ead7b6','#839799','#577579','#92a3a0','#e7bd7e','#bc9467','#9d7659','#765b4c','#574943'],
    'pasture': ['#8bb4b6','#f4d9ab','#96a18e','#5d7166','#9ca378','#bbbc78','#a69869','#806c50','#615746','#4a463d'],
    'crossing': ['#889aa9','#d9cfc1','#879798','#687d78','#a8aa90','#bcb790','#a79b7e','#867963','#666353','#4f5149'],
    'depot': ['#92a0a4','#dfbf9d','#a09385','#746f66','#a99b81','#c9b499','#a38b76','#806e63','#645c54','#494a45'],
    'ridge': ['#8195ac','#d8dce1','#939eac','#657b83','#a5b8b5','#e3e8db','#aaafb0','#80858a','#646e75','#4e5a62'],
    'battery': ['#81899e','#e6b893','#988c89','#726f70','#ae9684','#b8ae80','#9d8c6d','#7e705c','#615d51','#4e5048']
}


def rgb(s):
    return tuple(bytes.fromhex(s[1:]))


def blend(a, b, fraction):
    left, right = rgb(a), rgb(b)
    return tuple(round(x + (y-x)*fraction) for x,y in zip(left,right))


def cloud(d, x, y, w, h, light, shade):
    # Lumpy shoulders and two discrete undersides, like hand-shaped sprite cels.
    pts = [(0,.77),(.06,.64),(.15,.62),(.18,.41),(.26,.38),(.28,.27),(.34,.27),
           (.39,.04),(.49,0),(.54,.15),(.59,.19),(.61,.37),(.72,.35),(.79,.46),
           (.8,.60),(.91,.60),(.93,.72),(1,.76),(.92,.82),(.70,.83),(.63,.95),
           (.27,1),(.2,.9),(.08,.89)]
    points = lambda ps:[(x+round(xx*w),y+round(yy*h)) for xx,yy in ps]
    d.polygon(points(pts),fill=light)
    d.polygon(points([(.11,.78),(.30,.68),(.35,.60),(.44,.66),(.49,.57),
                      (.62,.63),(.7,.59),(.79,.70),(.94,.74),(.9,.81),(.67,.83),
                      (.62,.93),(.29,.99),(.20,.89)]),fill=shade)


def ridge(d,r,y,bottom,amp,color,freq):
    points=[(x,y+int(amp*(.57*math.sin(x/freq)+.28*math.cos(x/(freq*.53))+
                            .15*math.sin(x/13)))+r.randint(-1,1)) for x in range(-10,W+21,7)]
    d.polygon(points+[(W+4,bottom),(-8,bottom)],fill=color)


def wood(d,r,x,y,s,shadow,light,bright=None):
    # One irregular crown, clusters lit together, trunks always on the horizon.
    rr=max(2,int(s*.38))
    d.rectangle((x-1,y-int(s*.78),x,y),fill=shadow)
    intervals=[(-.38,.52,.54),(.34,.50,.58),(-.04,.80,.66),(.03,.44,.79)]
    for dx,dy,m in intervals:
        a=x+int(dx*s); b=y-int(s*dy); q=max(2,int(rr*m))
        d.ellipse((a-q,b-q,a+q,b+q),fill=shadow)
        d.polygon([(a-q,b),(a-q+1,b-q//2),(a-q//2,b-q),(a,b-q),(a+q//2,b-q//2),
                   (a+1,b-q//3),(a,b),(a-q//2,b+1)],fill=light)
        if bright and q>3:
            d.line((a-q+2,b-q//2,a-1,b-q+1),fill=bright)


def conifer(d,x,y,h,dark,lite):
    d.line((x,y-h,x,y),fill=dark)
    for f in (.32,.52,.74,.94):
        top=y-h+int(h*(f-.32)); bot=y-h+int(h*f)
        wd=max(1,int(h*f*.3))
        d.polygon([(x,top),(x+wd,bot-1),(x+wd-2,bot-1),(x+wd-2,bot),
                   (x,bot-1),(x-wd,bot+1)],fill=dark)
        d.polygon([(x,top),(x-1,bot-2),(x-wd,bot)],fill=lite)


def shore(d,r,p):
    d.rectangle((0,74,W,ROAD-1),fill='#779297')
    # Headlands and the pale chipped rock face form a clean Channel horizon.
    d.polygon([(300,76),(319,71),(335,71),(347,65),(374,64),(390,57),(425,55),
               (450,54),(468,51),(W,51),(W,88),(349,87)],fill='#8c9d94')
    d.polygon([(342,73),(367,68),(387,65),(416,61),(445,62),(480,57),(480,83),
               (458,84),(440,82),(418,84),(389,80),(373,82),(349,78)],fill='#c5c5ad')
    for x in (366,382,409,427,447,468):
        y=66-int((x-366)*.07)
        d.line((x,y,x-2,y+10),fill='#a4afa2',width=2)
    for _ in range(130):
        y=r.randint(83,115);x=r.randrange(W);w=r.randrange(3,16)
        d.line((x,y,x+w,y),fill=r.choice(('#98aaa5','#b8beb0','#6d898e')))
    for x,y,sz in [(40,80,1),(151,77,.77),(249,79,.55)]:
        def hull(points,color):
            d.polygon([(x+round(a*sz),y+round(b*sz)) for a,b in points],fill=color)
        hull([(-21,-2),(-12,-3),(13,-3),(22,-5),(18,0),(-16,0)],'#667f83')
        hull([(-7,-4),(-7,-7),(-3,-7),(-3,-10),(0,-10),(0,-5),(7,-4)],'#72878a')
        d.line((x+1,y-11*sz,x+1,y-3*sz),fill='#6e8185')
    # A distant navigation light marks this particular beach.
    x=440
    d.polygon([(x-3,57),(x-1,42),(x+2,42),(x+4,57)],fill='#ded8bb')
    d.rectangle((x-1,42,x+2,46),fill='#aa7e68');d.rectangle((x-2,39,x+2,41),fill='#697c77')
    d.line((x-4,41,x+4,41),fill='#718077')
    for x in (14,185,325):
        d.line((x,116,x+12,110),fill='#c6c2ac')
        d.line((x+1,117,x+15,112),fill='#9aa99f')
    # A quiet strip of shingle puts the squad on the coast, rather than at
    # the margin of a blue rectangle. The contact line stays ruler straight.
    sand=[(0,109),(37,108),(68,111),(100,110),(135,111),(181,107),
          (227,109),(261,107),(296,110),(331,109),(360,107),(409,109),
          (443,106),(480,108),(480,120),(0,120)]
    d.polygon(sand,fill='#c7b799')
    d.line(sand[:-2],fill='#d7d4bb')
    for x in range(-2,W,8):
        y=115+r.randint(-3,3)
        d.line((x,y,x+r.randint(1,5),y),fill=r.choice(('#d8c7a5','#a8a68e')))
    for x,y in [(25,115),(35,116),(183,113),(363,114),(454,112)]:
        d.line((x,y,x-2,y-3),fill='#939c83')
        d.line((x,y,x+2,y-5),fill='#a3a588')


def orchard(d,r,p):
    ridge(d,r,76,ROAD,7,p[2],98)
    ridge(d,r,91,ROAD,8,p[4],54)
    for x in range(-3,W+16,8):
        wood(d,r,x,100+int(5*math.sin(x/52)),r.randint(9,15),'#687f6b','#8d9b7b')
    # Chapel and farm roofs make distinct silhouettes above the hedgerow.
    x=313;y=98
    d.rectangle((x,y-17,x+35,y+1),fill='#ccc3a1')
    d.polygon([(x-4,y-17),(x+5,y-28),(x+27,y-28),(x+39,y-17)],fill='#806f62')
    d.line((x+5,y-28,x+27,y-28),fill='#ac8b73')
    d.rectangle((x+27,y-33,x+39,y+1),fill='#a7a48c')
    d.rectangle((x+28,y-33,x+32,y-1),fill='#c9c3a3')
    d.polygon([(x+25,y-33),(x+33,y-51),(x+41,y-33)],fill='#626e6b')
    d.line((x+33,y-51,x+33,y-55),fill='#717773')
    d.rectangle((x+30,y-29,x+32,y-25),fill='#747b6d')
    for xx in (x+4,x+14,x+23):
        d.rounded_rectangle((xx,y-11,xx+3,y-5),radius=1,fill='#8b9180')
    for xx,yy in [(69,98),(98,94),(391,97)]:
        d.rectangle((xx,yy,xx+19,yy+9),fill='#c4b697')
        d.polygon([(xx-3,yy),(xx+2,yy-6),(xx+17,yy-6),(xx+22,yy)],fill='#938373')
        d.rectangle((xx+13,yy+3,xx+15,yy+9),fill='#888e75')
    for xx in (9,29,174,195,218,457,479):
        wood(d,r,xx,115,r.randint(20,32),'#62765f','#84946b','#a3aa79')
    for x in range(0,W,30):
        d.rectangle((x,110,x+1,118),fill='#7e826c')
        d.line((x,113,x+30,112),fill='#989678')


def viaduct(d,r,p):
    ridge(d,r,72,ROAD,6,p[2],84)
    for x in range(-4,495,8):
        wood(d,r,x,94,r.randint(12,19),'#74877d','#899891')
    d.rectangle((0,94,W,119),fill='#93a6a5')
    for _ in range(75):
        x=r.randrange(W);y=r.randrange(97,119)
        d.line((x,y,x+r.randint(4,23),y),fill=r.choice(('#b6bfaf','#7f9698','#a7b5ae')))
    # A continuous arcade in pure side elevation. Cut the arch openings from
    # the separate bridge image to preserve the drawn river and tree line.
    bridge=Image.new('RGBA',(W,H)); b=ImageDraw.Draw(bridge)
    b.rectangle((42,72,432,97),fill='#a69e86')
    b.rectangle((42,72,432,74),fill='#cbc0a4')
    b.line((42,76,432,76),fill='#857f70')
    for x in range(45,431,39):
        b.rectangle((x+3,93,x+32,98),fill=(0,0,0,0))
        b.pieslice((x+3,79,x+32,107),180,360,fill=(0,0,0,0))
        b.arc((x+1,77,x+34,109),180,360,fill='#d1c2a1',width=2)
        b.arc((x+3,79,x+32,107),180,360,fill='#7c8074',width=1)
        b.line((x+1,87,x+1,97),fill='#898a77')
        b.line((x+35,83,x+35,96),fill='#bcb298')
        for k in range(4):
            xx=x+r.randint(1,35);yy=r.randint(75,77)
            b.line((xx,yy,xx+3,yy),fill='#9b9582')
    d._image.paste(bridge,(0,0),bridge)
    for x in (10,18,34,436,451,473):
        wood(d,r,x,103,r.randint(24,37),'#65796d','#87947e')


def depot(d,r,p):
    ridge(d,r,88,ROAD,4,p[2],72)
    # Disused yard, seen exactly broadside. Upper masonry catches the low sun.
    for xx,w,h in [(38,80,35),(141,45,22),(300,91,39),(396,63,29)]:
        y=108-h
        d.rectangle((xx,y,xx+w,108),fill='#ae9984')
        d.rectangle((xx,y+4,xx+w,y+5),fill='#bda78e')
        d.polygon([(xx-3,y),(xx+8,y-8),(xx+w-5,y-8),(xx+w+3,y)],fill='#797875')
        d.line((xx+8,y-8,xx+w-5,y-8),fill='#b2a393')
        for x in range(xx+6,xx+w-6,12):
            d.rectangle((x,y+9,x+6,y+16),fill='#718083')
            d.line((x+1,y+10,x+2,y+13),fill='#a4aaaa')
            d.line((x+3,y+9,x+3,y+16),fill='#95958b')
        for k in range(22):
            x=r.randint(xx+2,xx+w-5);z=r.randint(y+18,108)
            d.line((x,z,x+3,z),fill='#a08e7a')
        for x in (xx+9,xx+w-20):
            d.rectangle((x,99,x+9,108),fill='#87877b')
    for x,h in ((108,56),(118,52),(379,62)):
        d.polygon([(x-2,88),(x-1,h),(x+2,h),(x+3,88)],fill='#938982')
        d.line((x-2,h,x+2,h),fill='#c6ae97')
    for x in (13,252):
        d.rectangle((x,74,x+1,115),fill='#858579')
        d.rectangle((x-2,76,x+9,79),fill='#b58d73')
        d.rectangle((x+6,75,x+8,79),fill='#cbbb9b')
    d.line((0,113,W,113),fill='#938779')
    for x in range(-6,W,19):
        d.rectangle((x,111,x+8,112),fill='#9f8d7e')


def mountains(d,r,p):
    d.polygon([(0,78),(30,72),(56,52),(67,59),(87,42),(102,54),(125,36),
               (154,63),(171,54),(196,72),(223,55),(245,62),(271,36),(284,45),
               (304,25),(323,44),(339,33),(367,66),(384,49),(415,69),(435,52),
               (448,59),(466,45),(480,57),(480,119),(0,119)],fill='#a2b0bc')
    for x,y,w in [(56,52,13),(87,42,16),(125,36,27),(271,36,18),(304,25,25),(339,33,19),(384,49,13),(466,45,12)]:
        d.polygon([(x,y),(x+w,y+w),(x+4,y+10),(x+1,y+11),(x-1,y+6),
                   (x-7,y+12),(x-3,y+5),(x-w//2,y+w//2)],fill='#e4e5dd')
        d.polygon([(x,y+2),(x+7,y+9),(x+15,y+23),(x+5,y+12)],fill='#8599a6')
    ridge(d,r,80,ROAD,8,'#869aa2',59)
    for x in range(-4,492,6):
        conifer(d,x,100+int(5*math.sin(x/69)),r.randint(10,18),'#738991','#93a5a8')
    ridge(d,r,104,ROAD,7,'#a4b3b3',61)
    for x,h in [(3,24),(16,19),(201,18),(214,22),(227,13),(441,22),(463,28),(479,36)]:
        conifer(d,x,114,h,'#627c7e','#91a2a1')


def bastion(d,r,p):
    ridge(d,r,77,ROAD,7,p[2],92)
    ridge(d,r,96,ROAD,8,'#919187',71)
    # The coastal signal tower and a broken curtain wall are scenery. The
    # interactive pillbox sits closer to the company at the road edge.
    x=346;y=99
    d.rectangle((x,y-36,x+21,y),fill='#9f9788')
    d.rectangle((x+14,y-35,x+21,y),fill='#89887d')
    d.rectangle((x-3,y-38,x+24,y-34),fill='#b3a18d')
    d.rectangle((x+2,y-34,x+12,y-30),fill='#777b76')
    d.line((x+6,y-39,x+6,y-59),fill='#84827d')
    d.line((x+6,y-55,x+17,y-43),fill='#9d9085')
    for xx in range(x-2,x+23,5):
        d.line((xx,y-38,xx,y-42),fill='#8e8b7f')
    d.line((x-2,y-42,x+23,y-42),fill='#9d9386')
    d.polygon([(256,110),(260,94),(276,92),(280,85),(295,83),(322,87),(325,100),
               (343,92),(359,98),(370,91),(409,92),(425,110)],fill='#989883')
    for xx in (12,23,163,196,413,426,452):
        d.line((xx,115,xx+2,103),fill='#767e72'); d.line((xx+2,108,xx+9,102),fill='#858b78')
    for xx in range(-15,483,12):
        y=109+int(math.sin(xx/36)*3)
        d.ellipse((xx-8,y,xx+8,119),fill='#8e957e')


def ground(d,r,kind,p):
    lip,light,earth,shadow,deep=p[5:]
    # Two readable bands below the top edge carry the terrain through a pan.
    d.rectangle((0,ROAD-2,W,H),fill=earth)
    d.rectangle((0,ROAD-2,W,ROAD+1),fill=lip)
    d.line((0,ROAD+2,W,ROAD+2),fill=light)
    points=[(x,ROAD+8+r.randint(-2,2)) for x in range(-6,W+8,7)]
    d.polygon(points+[(W+4,ROAD+4),(-8,ROAD+4)],fill=light)
    for x,y in [(r.randrange(W),r.randrange(132,163)) for _ in range(52)]:
        w=r.randint(3,18);h=r.randint(2,6)
        d.polygon([(x,y),(x+w-3,y-1),(x+w,y+1),(x+w-3,y+h),(x+2,y+h)],fill=shadow)
        d.line((x+1,y-1,x+w-5,y-2),fill=light)
    for _ in range(115):
        x=r.randrange(W);y=r.randrange(ROAD+5,H)
        d.line((x,y,x+r.randint(1,4),y),fill=r.choice((light,shadow)))
    if kind in ('pasture','battery','crossing'):
        for x in range(-2,W+3):
            if r.random()>.20: continue
            y=119-r.randrange(1,4)
            d.line((x,y,x+1,119),fill=r.choice((lip,'#929776','#9a9d72')))
    if kind=='depot':
        d.line((0,117,W,117),fill='#9d9c93')
        d.line((0,119,W,119),fill='#5f6768')
        for x in range(-7,W,18):
            d.rectangle((x,120,x+7,123),fill='#827263')
    if kind=='ridge':
        for x in range(-3,W,13):
            sz=r.randrange(2,7)
            d.polygon([(x,120),(x+sz+3,120),(x+sz,124),(x+2,122)],fill=lip)


def board(kind,fn):
    r=random.Random(710+list(PALETTES).index(kind))
    p=PALETTES[kind]; im=Image.new('RGB',(W,H));d=ImageDraw.Draw(im)
    for y in range(ROAD):
        d.line((0,y,W,y),fill=blend(p[0],p[1],min(1,y/100)))
    light=blend(p[1],'#fff2d2',.40);shade=blend(p[1],p[0],.53)
    cloud_x=-r.randint(4,47)
    while cloud_x < W:
        w=r.randint(42,97); h=r.randint(6,18)
        cloud(d,cloud_x,r.randint(7,37),w,h,light,shade)
        cloud_x+=w+r.randint(28,68)
    fn(d,r,p);ground(d,r,kind,p)
    im.save(HERE/('sidefront-'+kind+'.webp'),lossless=True,method=6)
    return im


def defense_atlas():
    atlas=Image.new('RGBA',(72*3,48*3))
    for row in range(3):
        for wear in range(3):
            im=Image.new('RGBA',(72,48));d=ImageDraw.Draw(im)
            ink='#414337'; seam='#796b48';light='#cfbb7e';middle='#a49564'
            if row==0:
                piles=[[(8,39,19),(26,38,21),(45,39,19)],[(12,32,19),(31,31,20),(49,32,14)],[(19,25,17),(35,25,19)]]
                for height,bags in enumerate(piles):
                    for bag,(x,y,w) in enumerate(bags):
                        if wear and height==2 and (bag==0 or wear==2):continue
                        if wear==2 and height==1 and bag==1:continue
                        d.polygon([(x,y+2),(x+2,y),(x+w-3,y-1),(x+w,y+2),(x+w-1,y+7),(x+w-4,y+8),(x+2,y+8),(x-1,y+6)],fill=ink)
                        d.polygon([(x+1,y+2),(x+3,y+1),(x+w-4,y),(x+w-1,y+2),(x+w-2,y+6),(x+2,y+6)],fill=middle)
                        d.line((x+3,y+1,x+w-5,y),fill=light);d.line((x+1,y+4,x+4,y+6),fill=seam)
                        d.line((x+w-4,y+2,x+w-6,y+4),fill=seam)
            elif row==1:
                top=23+wear*5
                d.polygon([(4,47),(6,42),(14,39),(17,33),(24,30),(28,top),(42,top-2),(47,top+2),(55,top+4),(58,39),(66,44),(69,47)],fill=ink)
                d.polygon([(6,46),(17,39),(20,34),(29,30),(30,top+1),(43,top),(55,top+6),(58,39),(67,46)],fill='#877a57')
                d.polygon([(8,44),(18,36),(25,31),(30,top),(43,top-1),(52,top+4),(48,top+7),(39,top+3),(30,top+5),(25,35),(16,41)],fill='#a29666')
                d.line([(10,42),(20,34),(26,31),(30,top),(41,top-1)],fill='#beb17a',width=2)
                for x,h in [(42,9),(48,7),(53,5)]:
                    d.line((x,46,x-1,46-h),fill='#625a43',width=2)
            else:
                top=15+wear*3
                d.polygon([(8,47),(10,top+5),(16,top),(50,top),(63,top+6),(65,47)],fill='#424942')
                d.polygon([(11,46),(13,top+6),(18,top+2),(50,top+2),(54,top+5),(54,46)],fill='#969383')
                d.polygon([(53,top+4),(61,top+8),(63,46),(54,46)],fill='#6b7268')
                d.line((15,top+5,47,top+4),fill='#c6baa0',width=2)
                d.rectangle((17,top+8,46,top+12),fill='#333e3d')
                d.line((16,top+13,46,top+13),fill='#c5b99b')
                d.polygon([(9,46),(13,41),(21,42),(24,39),(34,42),(37,46)],fill='#78795e')
                d.line([(49,top+10),(46,top+18),(48,top+21),(43,43)],fill='#777d72')
                if wear:
                    d.polygon([(11,top),(24,top-1),(21,top+3),(18,top+2),(15,top+7),(11,top+6)],fill=(0,0,0,0))
                if wear==2:
                    d.polygon([(36,top-1),(51,top-1),(58,top+7),(50,top+5),(46,top+9),(43,top+5),(37,top+5)],fill=(0,0,0,0))
                    d.line([(29,top+14),(26,top+17),(28,top+21),(24,44)],fill='#5f665f',width=2)
            atlas.alpha_composite(im,(wear*72,row*48))
    atlas.save(HERE/'sidefront-defense.webp',lossless=True,method=6)


if __name__=='__main__':
    for name,draw in zip(PALETTES,[shore,orchard,viaduct,depot,mountains,bastion]):
        board(name,draw)
    defense_atlas()
