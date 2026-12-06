"""Bake Breakthrough's miniature French valley with Blender 4.3+.

    blender -b -t 6 -P paint_wave_valley.py

The road centerlines are in the same 1000 by 510 board coordinates as
wave-field.mjs. Only permanent scenery lives here. The game draws every
defense, its destruction, and the troops themselves at runtime.
"""
from pathlib import Path
from tempfile import TemporaryDirectory
import math
import random

import bpy
from mathutils import Vector
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

SOURCE = Path(__file__).resolve().parent
OUTPUT = SOURCE / 'wave-valley.webp'
W, H = 1000, 510
MARGIN = 180   # Extra scenery revealed above and below the route in portrait.
S = 2
RNG = random.Random(66311)
NOISE = np.random.default_rng(732)
UPPER = [(-55,272),(72,266),(153,259),(226,253),(315,201),(407,143),(535,139),
         (669,167),(749,200),(805,248),(863,247),(921,241),(940,240)]
LOWER = [(226,253),(316,306),(410,346),(535,352),(670,324),(750,296),(805,248)]
BROOK = [(633,-215),(605,-165),(626,-115),(619,-67),(593,-28),(560,19),(578,60),(570,99),(553,143),(558,180),
         (587,218),(605,259),(601,294),(571,350),(602,390),(638,430),(634,466),(667,540),(686,580),(675,634),(704,701)]
SCENES = [(430,92,37),(657,116,35),(572,402,33),(345,384,32),(922,245,48),(72,266,33)]
ANGLE = math.radians(53)
SINE = math.sin(ANGLE)


def smooth(points, samples=20):
    positions = np.asarray(points, dtype=float)
    path = []
    for i in range(len(positions) - 1):
        p0,p1,p2,p3 = positions[[max(0,i-1),i,i+1,min(len(positions)-1,i+2)]]
        for t in np.arange(samples)/samples:
            v = .5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t*t*t)
            path.append(v)
    return np.array(path+[positions[-1]])


ROADS = [smooth(UPPER), smooth(LOWER)]
RIVER = smooth(BROOK)
ROAD_POINTS = np.concatenate(ROADS)


def clear(x,y,r):
    for xx,yy,rr in SCENES:
        if (x-xx)**2 + (y-yy)**2 < (r+rr)**2:
            return False
    if np.min((ROAD_POINTS[:,0]-x)**2 + (ROAD_POINTS[:,1]-y)**2) < (r+26)**2:
        return False
    return np.min((RIVER[:,0]-x)**2 + (RIVER[:,1]-y)**2) > (r+12)**2


def surface_points(path,width):
    tangent = np.gradient(path,axis=0)
    normal=tangent[:, ::-1].copy()
    normal[:,0] *= -1
    normal /= np.maximum(.001,np.linalg.norm(normal,axis=1)[:,None])
    return path + normal * np.asarray(width).reshape(-1,1)


def scaled(points):
    return list(map(tuple,np.rint((np.asarray(points)+[0,MARGIN])*S).astype(int)))


def paint_ground(path):
    size=(W*S,(H+MARGIN*2)*S)
    yy,xx=np.mgrid[:size[1],:size[0]]/S
    yy-=MARGIN
    def noise(w,h):
        n=Image.fromarray(NOISE.integers(0,255,(h,w),dtype=np.uint8)).resize(size,Image.Resampling.BICUBIC)
        return (np.asarray(n,dtype=np.float32)-128)/70
    n = noise(9,6)*.45 + noise(63,28)*.35 + noise(215,100)*.20
    green = np.array([115,140,93]) + n[:,:,None]*np.array([16,15,10])
    glint = np.cos(xx/109-yy/84)*4
    green += glint[:,:,None]*np.array([1,.7,-.3])
    plate=Image.fromarray(np.uint8(np.clip(green,0,255)))
    db=ImageDraw.Draw(plate)
    # Distinct agricultural parcels give the two curving lanes physical scale.
    def parcel(polygon, color, slope, spacing, count):
        mask=Image.new('L', size);m=ImageDraw.Draw(mask)
        m.polygon(scaled(polygon),fill=255)
        crop=Image.new('RGB',size,color)
        c=ImageDraw.Draw(crop)
        for i in range(-1300,1600,spacing):
            v=RNG.randint(-9,7)
            col=tuple(max(0,min(255,k+v)) for k in color)
            c.line(scaled([(i-140*slope,-220),(i+730*slope,750)]),fill=col,width=S*max(1,spacing//2))
        for _ in range(count):
            x=RNG.uniform(0,W);y=RNG.uniform(-MARGIN,H+MARGIN)
            lum=RNG.choice([-12,7,10])
            c.line(scaled([(x,y),(x+RNG.uniform(1,3),y-1.3)]),fill=tuple(k+lum for k in color),width=S)
        plate.paste(crop,(0,0),mask)
    # Off-board land is continuous with the map and framed differently by each phone.
    parcel([(-20,-195),(227,-190),(236,-117),(182,-67),(38,-46),(-20,-75)],(129,146,78),-.7,6,2800)
    parcel([(238,-194),(452,-193),(521,-115),(496,-42),(396,-22),(298,-57)],(175,159,97),.32,7,2300)
    parcel([(708,-182),(1010,-193),(1022,-107),(959,-72),(785,-51),(714,-90)],(137,147,85),-.57,6,2000)
    parcel([(-25,585),(107,550),(199,591),(229,689),(-30,708)],(162,154,96),.38,6,2400)
    parcel([(267,572),(398,534),(515,565),(541,636),(413,685),(296,655)],(162,143,88),-.42,6,2200)
    parcel([(737,549),(880,518),(1034,555),(1045,664),(857,690),(757,622)],(120,144,89),.72,7,2200)
    parcel([(-40,-10),(192,-20),(225,73),(186,134),(40,177),(-25,137)],(168,152,83),-.53,5,4000)
    parcel([(293,-10),(532,-15),(537,46),(496,92),(345,103),(291,52)],(129,145,76),-.68,6,1800)
    parcel([(620,-11),(833,-15),(858,57),(774,109),(698,86),(635,51)],(170,151,90),.57,6,2500)
    parcel([(887,-33),(1050,-28),(1060,149),(956,126),(884,74)],(98,129,86),-.75,8,2200)
    parcel([(330,232),(418,187),(531,181),(554,208),(572,246),(552,275),(413,285),(351,269)],(187,161,87),-.54,7,5000)
    parcel([(294,399),(468,419),(496,541),(339,554),(274,461)],(131,146,83),-.58,7,1800)
    parcel([(750,357),(842,320),(905,337),(908,431),(842,493),(735,456)],(167,152,83),.74,5,2200)
    parcel([(-25,348),(109,345),(216,394),(199,527),(-25,545)],(100,132,80),-.57,6,2000)
    # Ground grain is subordinate to the two broad bands the player follows.
    road_img=Image.fromarray(np.uint8(np.clip(np.array([188,164,119])+n[:,:,None]*np.array([10,9,6]),0,255)))
    roadmask=Image.new('L',size); rm=ImageDraw.Draw(roadmask)
    for path_line in ROADS:
        left=surface_points(path_line,23+np.sin(np.arange(len(path_line))*.51)*.95)
        right=surface_points(path_line,-23+np.cos(np.arange(len(path_line))*.44)*.85)
        shape=scaled(np.concatenate((left,right[::-1])))
        db.polygon(scaled(np.concatenate((surface_points(path_line,27),surface_points(path_line,-27)[::-1]))),fill=(102,117,65))
        db.polygon(scaled(np.concatenate((surface_points(path_line,25),surface_points(path_line,-25)[::-1]))),fill=(151,145,93))
        rm.polygon(shape,fill=255)
    plate.paste(road_img,(0,0),roadmask)
    for section in ROADS:
        for off in [-10,10]:
            pts=surface_points(section,off+.7*np.sin(np.arange(len(section))*.16))
            for i in range(0,len(pts)-3,4):
                if RNG.random() < .79:
                    db.line(scaled(pts[i:i+5]), fill=RNG.choice([(178,151,110),(179,154,114),(184,160,120)]),width=2*S)
    for _ in range(22500):
        x,y=RNG.randrange(size[0]),RNG.randrange(size[1])
        if roadmask.getpixel((x,y)):
            db.line((x,y,x+RNG.randrange(1,5),y),fill=RNG.choice([(161,142,105),(209,187,146),(190,168,128)]),width=1)
    for w,col in [(17,(107,122,84)),(14,(154,153,105)),(12,(111,133,115)),(10,(71,117,120)),(7,(78,137,142))]:
        left=surface_points(RIVER,w+np.sin(np.arange(len(RIVER))*.12)*1.35)
        right=surface_points(RIVER,-w)
        db.polygon(scaled(np.concatenate((left,right[::-1]))),fill=col)
    for _ in range(820):
        i=RNG.randrange(len(RIVER));x,y=RIVER[i]
        x+=RNG.uniform(-8,8);y+=RNG.uniform(-2,2)
        db.line(scaled([(x,y),(x+RNG.uniform(1,4.4),y-.4)]),fill=RNG.choice([(130,169,155),(114,158,151),(78,129,132)]),width=1)
    # A few old shell holes communicate the setting even when the map is empty.
    # The small crescent of dark soil always sits on the same side of the bowl.
    for x,y,r in [(279,162,7),(291,153,4.2),(389,102,5),(758,239,6),
                  (778,228,4.6),(823,311,5),(485,398,4.5),(479,410,2.9),(204,205,4.2)]:
        for dx,dy,scale,col in [(0,0,1.3,(134,131,88)),(.4,.45,1.08,(161,143,101)),
                               (0,-.1,.82,(111,110,78)),(.25,.5,.60,(122,118,84))]:
            db.ellipse((int((x+dx-r*scale)*S),int((y+MARGIN+dy-r*.63*scale)*S),
                        int((x+dx+r*scale)*S),int((y+MARGIN+dy+r*.63*scale)*S)),fill=col)
    # The objective is a freight depot. Let the dirt road end in its yard.
    yard=[(879,228),(896,205),(940,203),(967,216),(968,259),(949,274),(899,272),(880,253)]
    db.polygon(scaled(yard),fill=(144,143,120))
    for _ in range(2200):
        x,y=RNG.uniform(881,964),RNG.uniform(204,270)
        if (abs(x-923)/45)**3+(abs(y-238)/33)**3<.9:
            db.line(scaled([(x,y),(x+RNG.uniform(.5,2),y+.2)]),fill=RNG.choice([(135,137,115),(157,153,129),(167,159,132)]),width=S)
    # Circular tower foundations and the depot yard connect dynamic buildings
    # to the painted ground without baking in a building that could be destroyed.
    for x,y,rr in SCENES:
        if x==72: continue
        rx,ry=(39,26) if x==922 else (21,13)
        p=[(x+rx*math.cos(k*math.tau/12)*RNG.uniform(.91,1.08),
            y+ry*math.sin(k*math.tau/12)*RNG.uniform(.91,1.08)) for k in range(12)]
        db.polygon(scaled(p),fill=(154,146,104))
        for _ in range(int(rx*2)):
            dx,dy=RNG.uniform(-rx,rx),RNG.uniform(-ry,ry)
            if (dx/rx)**2+(dy/ry)**2<.88:
                db.line(scaled([(x+dx,y+dy),(x+dx+1.8,y+dy)]),fill=(182,165,125),width=2)
    data=np.asarray(plate).astype(np.float32)
    data+=noise(256,113)[:,:,None]*2.7+NOISE.normal(0,1.6,size=(size[1],size[0],1))
    Image.fromarray(np.uint8(np.clip(data,0,255))).save(path)


def linear(x):
    return ((x+.055)/1.055)**2.4 if x>=.04045 else x/12.92


materials={}
verts=[];faces=[];indices=[]
def material(color):
    if color not in materials:
        m=bpy.data.materials.new(color)
        rgb=[linear(int(color[i:i+2],16)/255) for i in (0,2,4)]
        m.diffuse_color=(*rgb,1); m.use_nodes=True
        bs=m.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=(*rgb,1)
        bs.inputs['Roughness'].default_value=.85
        materials[color]=m
    return list(materials).index(color)


def model(points,polys,colors):
    # Faces are added in world coordinates so the entire static diorama can be one mesh.
    offset=len(verts);verts.extend(points)
    faces.extend([tuple(offset+i for i in f) for f in polys])
    if isinstance(colors,str):colors=[colors]*len(polys)
    indices.extend(map(material,colors))


def xyz(x,y,z=0):
    return (x,(H/2-y)/SINE,z)


def ellipsoid(x,y,z,rx,ry,rz,palette,segments=10):
    # Slightly irregular triangulated forms retain foliage planes at hand-held size.
    vertices=[];polygons=[];colors=[]
    phase=RNG.uniform(0,2*math.pi)
    for ring in range(1,5):
        elevation=math.pi*ring/5
        for j in range(segments):
            theta=math.tau*j/segments+phase+.17*(ring%2)
            variation=RNG.uniform(.91,1.07)
            vertices.append((x+rx*variation*math.sin(elevation)*math.cos(theta),
                         y+ry*variation*math.sin(elevation)*math.sin(theta),
                         z+rz*math.cos(elevation)*variation))
    vertices.extend([(x,y,z+rz),(x,y,z-rz)])
    def tri(a,b,c):
        polygons.append((a,b,c));colors.append(RNG.choice(palette))
    for j in range(segments):
        nxt=(j+1)%segments
        tri(4*segments,j,nxt)
        for i in range(3):
            a=i*segments+j;b=i*segments+nxt;c=b+segments;d=a+segments
            tri(a,d,b);tri(b,d,c)
        tri(4*segments+1,3*segments+nxt,3*segments+j)
    model(vertices,polygons,colors)


def local(x,y,angle,px,py,height):
    x0,y0,_=xyz(x,y)
    return (x0+px*math.cos(angle)-py*math.sin(angle),y0+px*math.sin(angle)+py*math.cos(angle),height)


def block(x,y,base,w,d,h,color,angle=0,offset=(0,0)):
    px,py=offset
    points=[local(x,y,angle,px+i*w/2,py+j*d/2,base+k*h) for k in (0,1) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    model(points,[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)],color)


def beam(p,q,radius,color,n=6):
    d=Vector(q)-Vector(p)
    if d.length<.001:return
    perp=d.cross(Vector((0,0,1)))
    if perp.length<.01:perp=d.cross(Vector((1,0,0)))
    a=perp.normalized()*radius;b=d.normalized().cross(a)
    points=[tuple(Vector(pt)+a*math.cos(i*math.tau/n)+b*math.sin(i*math.tau/n)) for pt in (p,q) for i in range(n)]
    model(points,[tuple(reversed(range(n))),tuple(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],color)


def farmhouse(x,y,w,d,h,angle,roof):
    block(x,y,0,w,d,h,'bcb396',angle)
    block(x,y,0,w+.7,d+.7,2,'897d69',angle)
    peak=h+d*.43
    pts=[local(x,y,angle,i,j,k) for i,j,k in [(-w/2-1,-d/2-1,h),(-w/2-1,d/2+1,h),(-w/2-1,0,peak),
         (w/2+1,-d/2-1,h),(w/2+1,d/2+1,h),(w/2+1,0,peak)]]
    model(pts,[(0,2,1),(3,4,5),(0,3,5,2),(2,5,4,1)],['bfb39a','c9baa1',roof,roof])
    beam(pts[2],pts[5],.55,'73675c',7)
    for i in range(int(w/3.5)):
        px=-w/2+1.5+i*3.5
        light=RNG.choice(['796b61','847568','72645a']) if roof!='69757a' else RNG.choice(['788488','768082','637475'])
        beam(local(x,y,angle,px,-d/2-.8,h+.3),local(x,y,angle,px,0,peak+.14),.15,light,4)
    for px in [-w*.28,w*.29]:
        for height in ([h*.57] if h<14 else [3.9,h*.65]):
            block(x,y,height,3,.6,3.6,'484f4e',angle,(px,-d/2-.25))
            for k in (-1,1):
                block(x,y,height,1.2,.75,3.6,'596e69',angle,(px+2.2*k,-d/2-.26))
            block(x,y,height-.4,4.8,1,.55,'d4c5a7',angle,(px,-d/2-.6))
    block(x,y,.2,4,.55,6.4,'695c4b',angle,(-2,-d/2-.35))
    block(x,y,h+.6,3.8,3.8,7.1,'a89b86',angle,(w*.32,d*.13))
    block(x,y,h+7,4.4,4.4,1.35,'805d49',angle,(w*.32,d*.13))


def tree(x,y,h,var=0):
    xx,yy,_=xyz(x,y)
    palettes=[['526e52','577455','617e57','65805a'],['6a7d52','697f51','75875b','6b8252'],['7c8953','819058','788652','849057']]
    pal=palettes[var%len(palettes)]
    beam((xx,yy,0),(xx-.7,yy+.3,h*.80),h*.065,'736a50',7)
    for j in range(4):
        a=j*math.tau/4+RNG.uniform(0,.4);dist=h*.17
        xj,yj=xx+math.cos(a)*dist,yy+math.sin(a)*dist
        beam((xx,yy,h*.25),(xj,yj,h*.65),h*.030,'685f49',5)
        ellipsoid(xj,yj,h*RNG.uniform(.58,.69),h*.24,h*.23,h*.26,pal,7)
    ellipsoid(xx,yy,h*.81,h*.25,h*.24,h*.24,pal,8)


def shrub(x,y,r):
    xx,yy,_=xyz(x,y)
    ellipsoid(xx,yy,r*.45,r,r*.78,r*.8,['738455','758c58','728251'],7)


def stone(x,y,r):
    xx,yy,_=xyz(x,y)
    ellipsoid(xx,yy,r*.12,r*1.4,r*.9,r*.65,['9f9e8c','999b8a','acaa95','939682'],6)


def fence(points,stone_wall=False):
    for p,q in zip(points,points[1:]):
        start,end=np.array(p),np.array(q)
        count=max(1,int(np.linalg.norm(end-start)/(5 if stone_wall else 12)))
        for i in range(count):
            a=start+(end-start)*i/count;b=start+(end-start)*(i+1)/count
            if stone_wall:
                m=(a+b)/2;x,y=m
                angle=math.atan2(-(b[1]-a[1])/SINE,b[0]-a[0])
                dx,dy=b-a
                length=math.hypot(dx,dy/SINE)
                block(x,y,0,length+.15,3.4,RNG.uniform(3.0,3.7),RNG.choice(['9f9d87','aaa58f','b6aa92']),angle)
            else:
                beam(xyz(*a),xyz(*a,4.5),.55,'786d53',5)
                for height in (1.7,3.5):
                    beam(xyz(*a,height),xyz(*b,height),.38,'9a8865',5)


def hay(x,y,r):
    xx,yy,_=xyz(x,y)
    ellipsoid(xx,yy,r*.41,r,r*.9,r*.80,['b78e42','cfa54e','bc9347'],9)
    beam((xx,yy,r*.9),(xx,yy,r*1.65),.45,'7c684f',5)


def bridge(x,y,length,angle):
    # Warm timber decking spans a cold stream; the lane stays legible through it.
    block(x,y,.22,length,38,1.7,'797b6a',angle)
    for i in range(int(length/3)):
        block(x,y,1.6,2.85,38,.8,RNG.choice(['ac986d','b5a078','a99771','b3a17b']),angle,(-length/2+1.5+i*3,0))
    for side in (-1,1):
        for p in np.linspace(-length/2,length/2,5):
            block(x,y,.5,1.6,1.75,4.5,'8c826a',angle,(p,side*19.5))
        beam(local(x,y,angle,-length/2,side*19.5,4.8),local(x,y,angle,length/2,side*19.5,4.8),.72,'a79b7c',6)
        for xx in (-length/2,length/2):
            block(x,y,0,3.2,5.5,4.0,'aaa48b',angle,(xx,side*19))



def escarpment(points, depth, height):
    # In the shallow cutting the pale broken face is visible below darker sod.
    # Stepped stone shelves on the north bank distinguish the exposed ridge.
    front=smooth(points,5)
    widths = np.sin(np.linspace(0,np.pi,len(front))) ** .57
    rings=[]
    for i,((x,y),f) in enumerate(zip(front,widths)):
        h=(.65+RNG.random()*.4)*height*f
        x+=RNG.uniform(-1.8,1.8);y+=RNG.uniform(-2,1.8)
        rings.append([(x,y+2,0),(x,y,h*.40),(x+RNG.uniform(-1.7,.2),y-1.65,h*.62),
                      (x,y-2.2,h),(x,y-6.3,h+.34),
                      (x,y-depth*f-5,h*.58),(x,y-depth*f-14,.3)])
    strata=[['8b876d','969278','aca287'],['9d987e','a69a80','a69f81'],
            ['ada389','b5ad95','9d9580'],['78905e','82935f'],['819661','7d945e'],['84975f','83965e']]
    for a,b in zip(rings,rings[1:]):
        for j,palette in enumerate(strata):
            verts_=[xyz(*a[j]),xyz(*b[j]),xyz(*b[j+1]),xyz(*a[j+1])]
            model(verts_,[(0,1,2),(0,2,3)],[RNG.choice(palette),RNG.choice(palette)])
    for x,y in front[1:-1:3]:
        stone(x+RNG.uniform(-2,3),y+RNG.uniform(2,8),RNG.uniform(2,5))


def supply_cart(x,y,angle):
    # Parked cargo truck at the deployment end; no fire, weapons or unit health.
    block(x,y,2.0,15,7.2,2.1,'4f5547',angle)
    block(x,y,4.0,4.9,6.9,3.5,'72805d',angle,(5.1,0))
    block(x,y,6.4,1.6,6.2,1.9,'586768',angle,(3.2,0))
    block(x,y,7.8,3.2,7.6,.7,'7d8b67',angle,(3.3,0))
    block(x,y,4.2,8.8,7.2,4.5,'928767',angle,(-2.4,0))
    block(x,y,8.4,9.2,7.5,.65,'a39776',angle,(-2.4,0))
    for axle in (-5,5):
        for side in (-1,1):
            beam(local(x,y,angle,axle,side*3,2.25),local(x,y,angle,axle,side*4.1,2.25),1.65,'414640',8)


def decorate():
    escarpment([(199,174),(224,153),(266,130),(305,115),(353,106)],19,10.5)
    escarpment([(470,96),(490,93),(512,94),(529,86)],10,6.5)
    escarpment([(680,84),(702,94),(740,111),(780,131),(821,157),(847,181)],20,12.5)
    escarpment([(1,446),(30,442),(66,448),(90,457)],11,6.2)
    supply_cart(61,226,-.10)
    block(47,218,0,7.5,6.5,4.3,'8c7958',.17)
    block(52,212,0,6.0,5,3.8,'a38c67',.12)
    rail_lo=np.asarray([960,180]);rail_hi=np.asarray([993,284])
    for pct in np.linspace(0,1,23):
        x,y=rail_lo*(1-pct)+rail_hi*pct
        beam(xyz(x-5,y+1.1,.4),xyz(x+5,y-1.1,.4),.82,'81775c',4)
    for shift in (-3.6,3.6):
        beam(xyz(rail_lo[0]+shift,rail_lo[1],1.0),xyz(rail_hi[0]+shift,rail_hi[1],1.0),.51,'737b75',5)
    for x,y,base,w,d in [(944,218,0,7.0,6.7),(952,218,0,7.0,6.7),(947,212,0,5.5,5.6),(944,218,4.9,6.6,6.5)]:
        block(x,y,base,w,d,5.0,'89795a',.18)
        for off in (-w*.26,w*.26):
            block(x,y,base+4.92,.48,d,.31,'b09b72',.18,(off,0))
    # Hamlets on the outskirts read as context rather than extra military targets.
    farmhouse(145,93,51,28,18,.21,'a06851')
    farmhouse(96,120,32,20,13,-.38,'56676e')
    farmhouse(177,103,16,11,7,.16,'887866')
    fence([(63,132),(85,152),(147,145)],True)
    fence([(151,144),(204,126),(209,100)],True)
    farmhouse(871,396,49,27,21,-.33,'546974')
    farmhouse(901,410,24,15,9,-.32,'967868')
    fence([(836,405),(846,433),(896,447)],True)
    fence([(915,438),(933,421),(936,399)],True)
    fence([(344,235),(419,194),(498,188)],False)
    fence([(366,272),(417,287),(525,279)],False)
    fence([(703,379),(736,368),(763,359)],False)
    for x,y,r in [(440,235,6.6),(455,233,5),(485,209,4.5),(118,59,4.3),(126,61,3.8),(759,398,5.6),(802,419,4.7),(420,474,5)]:
        hay(x,y,r)
    bridge(553,141,46,-.15)
    bridge(572,348,46,.18)
    # Apple trees in spaced rows near the lower route; rough hedgerows on the other side.
    for row in range(3):
        for j in range(6):
            x=64+j*24+row*6+RNG.uniform(-2,2);y=342+row*24+j*1.6
            tree(x,y,RNG.uniform(13,17),1)
    clusters=[(12,25,85,40,20),(261,-2,62,32,15),(366,23,30,15,7),(747,-4,85,22,16),
              (978,32,55,28,14),(1010,139,15,40,8),(35,161,28,24,7),(254,123,35,30,7),
              (44,480,100,24,12),(254,490,39,35,15),(493,499,51,28,11),(711,496,59,21,12),
              (980,449,59,55,15),(830,275,20,10,4),(650,254,38,14,5),(333,238,16,13,4),
              (482,306,25,10,4),(622,64,14,9,3),(266,416,10,6,3)]
    clusters.extend([(23,-110,70,41,23),(250,-67,36,27,12),(427,-154,83,31,21),
                     (535,-85,39,36,17),(704,-127,37,27,14),(851,-21,25,18,9),
                     (955,-122,38,27,8),(978,-191,71,28,18),(95,580,62,28,12),
                     (264,627,38,36,14),(418,699,71,31,19),(512,562,27,20,8),
                     (585,641,57,33,18),(771,585,29,28,13),(944,645,44,31,15)])
    escarpment([(22,-82),(65,-73),(110,-61),(158,-64),(188,-78)],15,11)
    escarpment([(708,-120),(738,-113),(772,-104),(793,-89)],13,8.6)
    escarpment([(323,590),(364,598),(416,593),(462,582),(500,570)],17,9.1)
    farmhouse(286,-112,43,23,13,-.25,'69757a')
    farmhouse(255,-102,24,16,9,-.28,'98725c')
    farmhouse(842,597,39,21,14,.28,'987056')
    fence([(251,-88),(279,-82),(316,-94),(325,-116)],True)
    fence([(799,606),(823,618),(864,622),(887,611)],False)
    for j in range(5):
        for k in range(3):
            tree(354+j*27+k*4,-20-k*21+j*1.1,RNG.uniform(13,16),1)
    for cx,cy,rx,ry,ct in clusters:
        for _ in range(ct):
            x=cx+RNG.uniform(-rx,rx);y=cy+RNG.uniform(-ry,ry)
            h=RNG.uniform(17,35)
            if clear(x,y,h*.35):tree(x,y,h,RNG.choices([0,1,2],[5,4,1])[0])
    # Creek banks have sparse rocks connected to the water, with small clumps of rushes.
    for i in range(0,len(RIVER),4):
        x,y=RIVER[i]
        x+=RNG.choice([-1,1])*RNG.uniform(11,17)
        if min((y-141)**2,(y-348)**2)<18**2: continue
        if RNG.random()<.65:stone(x,y,RNG.uniform(1.9,4.4))
        else:
            for j in range(4):
                xx=x+RNG.uniform(-2,2);yy=y+RNG.uniform(-2,2)
                beam(xyz(xx,yy),xyz(xx+RNG.uniform(-.7,.7),yy,RNG.uniform(2,4)),.20,'788951',4)
    for _ in range(235):
        x,y=RNG.uniform(-8,W+8),RNG.uniform(-MARGIN,H+MARGIN+8)
        if not clear(x,y,4):continue
        if (329<x<548 and 183<y<278) or (50<x<220 and 331<y<429):continue
        if RNG.random()<.51:shrub(x,y,RNG.uniform(1.7,4.6))
        else:stone(x,y,RNG.uniform(1.3,3.1))
    # Small flowers and grass tufts pick up the light without speckling the travel lanes.
    for _ in range(1900):
        x,y=RNG.uniform(0,W),RNG.uniform(-MARGIN,H+MARGIN)
        if not clear(x,y,0):continue
        xx,yy,z=xyz(x,y)
        height=RNG.uniform(.65,2.2)
        for i in (0,1):
            part=RNG.uniform(-.7,.7)
            model([(xx-.3+i*.5,yy,0),(xx+.34+i*.5,yy+.1,0),(xx+part,yy+.4,height)],[(0,1,2)],RNG.choice(['929e68','a7a96c','839661']))


def build(scene, tex):
    decorate()
    mesh=bpy.data.meshes.new('Miniature valley')
    mesh.from_pydata(verts,[],faces)
    mesh.materials.clear()
    for m in materials.values():mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index',indices)
    mesh.update()
    obj=bpy.data.objects.new('Farm, orchard and bridges',mesh);scene.collection.objects.link(obj)
    # A texture registered to the game board is lit by the same sun as the models.
    ground=bpy.data.meshes.new('Fields')
    pts=[(-4,-MARGIN-4),(W+4,-MARGIN-4),(W+4,H+MARGIN+4),(-4,H+MARGIN+4)]
    ground.from_pydata([xyz(x,y,-.15) for x,y in pts],[],[(3,2,1,0)])
    ground.update()
    uv=ground.uv_layers.new(name='Board')
    for loop in ground.loops:
        x,y=pts[loop.vertex_index]
        uv.data[loop.index].uv=(x/W,1-(y+MARGIN)/(H+2*MARGIN))
    mat=bpy.data.materials.new('Ground paint');mat.use_nodes=True
    texnode=mat.node_tree.nodes.new('ShaderNodeTexImage')
    texnode.image=bpy.data.images.load(str(tex));texnode.extension='EXTEND'
    bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Roughness'].default_value=.94
    mat.node_tree.links.new(texnode.outputs['Color'],bs.inputs['Base Color'])
    ground.materials.append(mat)
    plane=bpy.data.objects.new('Pasture and roads',ground);scene.collection.objects.link(plane)
    bpy.ops.object.camera_add()
    cam=bpy.context.object
    center=Vector((W/2,0,0))
    cam.location=center+Vector((0,-math.cos(ANGLE),SINE))*1200
    cam.rotation_euler=(center-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO';cam.data.ortho_scale=W;cam.data.clip_end=3000;scene.camera=cam
    bpy.ops.object.light_add(type='SUN')
    sun=bpy.context.object
    sun.data.energy=2.7;sun.data.angle=math.radians(12);sun.data.color=(1,.91,.755)
    sun.rotation_euler=Vector((.76,-.55,-1.10)).to_track_quat('-Z','Y').to_euler()
    world=bpy.data.worlds.new('Overcast fill');world.use_nodes=True
    world.node_tree.nodes['Background'].inputs[0].default_value=(.71,.81,1.,1)
    world.node_tree.nodes['Background'].inputs[1].default_value=.53
    scene.world=world
    scene.render.engine='CYCLES';scene.cycles.samples=20;scene.cycles.use_denoising=False
    scene.cycles.max_bounces=3
    scene.render.resolution_x=1400;scene.render.resolution_y=1218;scene.render.resolution_percentage=100
    scene.view_settings.view_transform='Standard'
    scene.render.image_settings.file_format='PNG'
    scene.render.image_settings.color_mode='RGB'


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene=bpy.context.scene
    with TemporaryDirectory() as folder:
        ground=Path(folder)/'ground.png';render=Path(folder)/'valley.png'
        paint_ground(ground);build(scene,ground)
        scene.render.filepath=str(render)
        bpy.ops.render.render(write_still=True)
        art=Image.open(render).convert('RGB')
        art=ImageEnhance.Contrast(art).enhance(1.10)
        art=ImageEnhance.Color(art).enhance(1.11)
        art.save(OUTPUT,quality=88,method=6)
    print(OUTPUT)


if __name__=='__main__':
    main()
