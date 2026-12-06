"""Paint the two camera views of the supply company's issued sidearm."""
from pathlib import Path
from PIL import Image, ImageDraw
from paint_triad import art_tile, rest_in_hands
from paint_view_pieces import soldier

def build():
    src = Path(__file__).resolve().parent
    people = Image.open(src/'loadout-people.webp').convert('RGBA')
    sheet = Image.new('RGBA', (192, 576))
    # Barrel ends of the pistol, aligned with each pose's open forward palm.
    muzzles = [(91,25),(88,28),(90,27),(89,28),(88,30),(89,28)]
    for row,(x,y) in enumerate(muzzles):
        body = art_tile(people, row, 0)
        overlay = Image.new('RGBA', body.size)
        ink = ImageDraw.Draw(overlay)
        ink.polygon([(x-16,y+1),(x-11,y+2),(x-14,y+9),(x-18,y+8)], fill='#453b30')
        ink.line([(x-11,y+2),(x-11,y+5),(x-8,y+4),(x-7,y+2)],fill='#39423c')
        ink.rectangle((x-18,y-2,x,y+1),fill='#303833')
        ink.line((x-17,y-2,x-1,y-2),fill='#9d9e8d')
        ink.line((x-15,y-1,x-15,y),fill='#777e72')
        ink.point((x-1,y-3), fill='#383e35')
        tile = rest_in_hands(body, overlay, (x-18,y+2,x-10,y+10))
        sheet.paste(tile,(0,row*96))
        sheet.paste(soldier(row,'pistol'),(96,row*96))
    sheet.save(src/'supply-pistols.webp',lossless=True,method=6)

if __name__=='__main__':
    build()
