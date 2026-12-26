#!/usr/bin/env python3
"""Procedural pixel-art sprite generator for Ember Depths.

Every sprite in assets/sprites is produced by this script: ASCII pixel maps
for characters/items, algorithmic drawing for tiles and effects. No external
art assets are used. Run:  python3 tools/generate_sprites.py
"""
import json
import os
import random

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "sprites")
os.makedirs(OUT, exist_ok=True)

MANIFEST = []


def save(name, img):
    img.save(os.path.join(OUT, name + ".png"))
    MANIFEST.append(name)


def from_map(name, rows, legend):
    w = len(rows[0])
    for r in rows:
        assert len(r) == w, f"{name}: row width mismatch: {r!r}"
    img = Image.new("RGBA", (w, len(rows)), (0, 0, 0, 0))
    px = img.load()
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch == ".":
                continue
            assert ch in legend, f"{name}: unknown char {ch!r}"
            px[x, y] = legend[ch]
    save(name, img)
    return img


def flip(img, name):
    save(name, img.transpose(Image.FLIP_LEFT_RIGHT))


C = {
    "o": (26, 28, 44, 255),      # outline
    "k": (15, 16, 26, 255),      # deep black
    "w": (244, 244, 244, 255),   # white
    "g": (148, 176, 194, 255),   # steel
    "G": (215, 232, 242, 255),   # steel light
    "b": (51, 60, 87, 255),      # dark slate
    "a": (59, 93, 201, 255),     # armor blue
    "A": (65, 166, 246, 255),    # armor light
    "e": (115, 239, 247, 255),   # glow cyan
    "f": (255, 205, 117, 255),   # skin
    "t": (244, 180, 27, 255),    # gold
    "r": (177, 62, 83, 255),     # red
    "R": (239, 125, 87, 255),    # orange
    "y": (255, 205, 117, 255),   # yellow
    "n": (56, 183, 100, 255),    # green
    "N": (167, 240, 112, 255),   # light green
    "p": (93, 39, 93, 255),      # purple dark
    "P": (177, 62, 161, 255),    # purple
    "i": (65, 166, 246, 255),    # ice blue
    "I": (115, 239, 247, 255),   # ice light
    "s": (93, 104, 128, 255),    # stone
    "S": (148, 160, 180, 255),   # stone light
    "m": (120, 68, 46, 255),     # wood/bronze
    "M": (183, 119, 74, 255),    # wood light
    "l": (255, 122, 44, 255),    # lava
    "L": (255, 217, 87, 255),    # lava bright
}

# ---------------------------------------------------------------- player ---
PLAYER_DOWN = [
    "................",
    ".....oooooo.....",
    "....oggggggo....",
    "...ogGGgggggo...",
    "...oggggggggo...",
    "...obbbbbbbbo...",
    "...obebbeebbo...",
    "...obbbbbbbbo...",
    "....oaaaaaao....",
    "...oaAaaaaAao...",
    "..oaaaaaaaaaao..",
    "..oaoaaaaaaoao..",
    "..oo.oaaaao.oo..",
    ".....obbbbo.....",
    ".....obo.obo....",
    ".....oo...oo....",
]
PLAYER_UP = [
    "................",
    ".....oooooo.....",
    "....oggggggo....",
    "...oggggggggo...",
    "...oggggggggo...",
    "...oggggggggo...",
    "...oggggggggo...",
    "...obbbbbbbbo...",
    "....oaaaaaao....",
    "...oaaaaaaaaao..",
    "..oaaaaaaaaaao..",
    "..oaoaaaaaaoao..",
    "..oo.oaaaao.oo..",
    ".....obbbbo.....",
    ".....obo.obo....",
    ".....oo...oo....",
]
PLAYER_SIDE = [
    "................",
    ".....oooooo.....",
    "....oggggggo....",
    "...oggggggggo...",
    "...oggggggggo...",
    "...obbbbbbbbo...",
    "...obbbbbbeo....",
    "...obbbbbbbbo...",
    "....oaaaaaao....",
    "....oaAaaaao....",
    "....oaaaaaao.o..",
    "....oaaaaaaao...",
    ".....oaaaao.....",
    ".....obbbbo.....",
    ".....obo.obo....",
    ".....oo...oo....",
]
# walk frame: legs swapped
LEG_A = [".....obo.obo....", ".....oo...oo...."]
LEG_B = ["....obo...obo...", "....oo.....oo..."]


def player_frames(base, tag):
    a = base[:-2] + LEG_A
    b = base[:-2] + LEG_B
    from_map(f"player_{tag}_0", a, C)
    from_map(f"player_{tag}_1", b, C)


player_frames(PLAYER_DOWN, "down")
player_frames(PLAYER_UP, "up")
img = player_frames(PLAYER_SIDE, "side")
# left frames = mirrored right
for f in (0, 1):
    src = Image.open(os.path.join(OUT, f"player_side_{f}.png"))
    flip(src, f"player_left_{f}")

# ---------------------------------------------------------------- enemies ---
GHOUL = [
    "................",
    ".....oooooo.....",
    "....onnnnnno....",
    "...onNnnnnnno...",
    "...onrnnnnrno...",
    "...onnnnnnnno...",
    "....onnkknno....",
    "....onnnnnno....",
    "...onnnnnnnno...",
    "..onnonnnnonno..",
    "..ono.onno.ooo..",
    "..oo.onnnno.....",
    ".....onnnno.....",
    ".....ono.ono....",
    ".....oo...oo....",
    "................",
]
MAGE = [
    "................",
    "......oooo......",
    ".....oppppo.....",
    "....oppppppo....",
    "...opwwwwwwpo...",
    "...owkwwwwkwo...",
    "...owwwwwwwwo...",
    "....owkwwkwo....",
    "....oppppppo....",
    "...opPppppPpo...",
    "..oppppppppppo..",
    "..opo.pppp.oPo..",
    "..oo.oppppo.oo..",
    ".....oppppo.....",
    "....oppppppo....",
    "....oooooooo....",
]
BAT = [
    "................",
    "................",
    "..oo........oo..",
    ".oppo......oppo.",
    ".opPpo....opPpo.",
    "opppppo..opppppo",
    "opppppoooooppppo",
    ".opppobbbbpppo..",
    "..ooobebbebbo...",
    ".....obbbbbo....",
    "......obbbo.....",
    ".......obo......",
    "........o.......",
    "................",
    "................",
    "................",
]
IMP = [
    "................",
    "...o........o...",
    "..oro......oro..",
    "..orroooooorro..",
    "...orrrrrrrro...",
    "...orLrrrrLro...",
    "...orrrrrrrro...",
    "....orrkkrro....",
    "....orrrrrro....",
    "...orrrrrrrro...",
    "..orrorrrrorro..",
    "..oo.orrrro.oo..",
    ".....orrrro.....",
    ".....oro.oro....",
    ".....oo...oo....",
    "................",
]
GOLEM_SHARD = [
    "................",
    "......oooo......",
    ".....osssso.....",
    "....osSssssо....".replace("о", "o"),
    "...osssllssso...",
    "...oslLlllsso...",
    "...oslllllsso...",
    "...osslllssso...",
    "....osslsso.....",
    "...osssssssso...",
    "..osSsssssSsso..",
    "..oso.osso.oso..",
    "..oo.osssso.oo..",
    ".....oss.so.....",
    ".....oo...oo....",
    "................",
]
BEETLE = [
    "................",
    "................",
    "....oooooooo....",
    "...orrRRRRrro...",
    "..orrRLLLLRrro..",
    "..orRLLllLLRro..",
    ".orrRLllllLRrro.",
    ".orrRLLllLLRrro.",
    ".orrRRLLLLRRrro.",
    "..orrRRRRRRrro..",
    "..oorrrrrrrroo..",
    "...oo.oooo.oo...",
    "..oro..oo..oro..",
    "..oo........oo..",
    "................",
    "................",
]
ICE_SLIME = [
    "................",
    "................",
    "......oooo......",
    "....ooIIIIoo....",
    "...oIIiiiiIIo...",
    "..oIiiiiiiiiIo..",
    "..oiiikiiikii o..".replace(" ", ""),
    ".oiiiiiiiiiiiio.",
    ".oiiiiikkiiiiio.",
    ".oiiiiiiiiiiiio.",
    ".oIiiiiiiiiiIIo.",
    "..oIIiiiiiIIo...",
    "...ooIIIIIoo....",
    ".....ooooo......",
    "................",
    "................",
]
WISP = [
    "................",
    ".......oo.......",
    "......oIIo......",
    ".....oIwwIo.....",
    "....oIwwwwIo....",
    "...oIwwkwwkIo...",
    "...oIwwwwwwIo...",
    "...oIwwkkwwIo...",
    "....oIwwwwIo....",
    ".....oIwwIo.....",
    "....oIoIIoIo....",
    "...oIo.oO.oIo...".replace("O", "o"),
    "...oo...o..oo...",
    "........o.......",
    "................",
    "................",
]
WOLF = [
    "................",
    "..oo......oo....",
    ".osso....osso...",
    ".oSssoooossSo...",
    "..osssssssso....",
    "..osksssskso....",
    "..ossssssssoo...",
    "...osskkssosso..",
    "...osssssssssso.",
    "..osSssssssSsso.",
    "..osssssssssso..",
    "..oso.osso.oso..",
    "..oo..oso..oo...",
    "......oo........",
    "................",
    "................",
]

for name, rows in [
    ("enemy_ghoul", GHOUL), ("enemy_mage", MAGE), ("enemy_bat", BAT),
    ("enemy_imp", IMP), ("enemy_shard", GOLEM_SHARD), ("enemy_beetle", BEETLE),
    ("enemy_slime", ICE_SLIME), ("enemy_wisp", WISP), ("enemy_wolf", WOLF),
]:
    from_map(name, rows, C)

# ---------------------------------------------------------------- bosses ---
CRYPT_KING = [
    "........................",
    "....t....t....t.........",
    "....tt..ttt..tt.........",
    "....ttttttttttt.........",
    ".....ttttttttt..........",
    ".....owwwwwwwwo.........",
    "....owwwwwwwwwwo........",
    "...owwwwwwwwwwwwo.......",
    "...owwkkwwwwkkwwo.......",
    "...owkPkkwwkPkPwo.......",
    "...owkPkkwwkPkPwo.......",
    "...owwkkwwwwkkwwo.......",
    "...owwwwkkkkwwwwo.......",
    "....owwwwwwwwwwo........",
    "....owkwkwkwkwwo........",
    ".....oowwwwwwoo.........",
    "...ooppppppppppoo.......",
    "..opPpppppppppPppo......",
    ".oppppppppppppppppo.....",
    ".oppo.pppppppp.oppo.....",
    ".owo..oppppppo..owo.....",
    ".owo..oppppppo..owo.....",
    "..o...oppppppo...o......",
    "......oppppppo..........",
    ".....oppppppppo.........",
    ".....oooooooooo.........",
    "........................",
    "........................",
]
# center the 24-wide art: pad rows to 24 already; fix crown alignment below in code
MAGMA_GOLEM = [
    "........................",
    ".......oooooooo.........",
    "......osssssssso........",
    ".....osSssssssSso.......",
    ".....osslLssLlsso.......",
    ".....osllssssllso.......",
    ".....osslsssslss o......".replace(" ", ""),
    "......osssssssso........",
    "....ooossssssssooo......",
    "...osssossssssossso.....",
    "..osSssoslLLsso ssSo....".replace(" ", ""),
    "..osssso llLLossssso....".replace(" ", ""),
    "..oslsso lLLLoss ls o...".replace(" ", ""),
    "..osllso sLLs osllso....".replace(" ", ""),
    "..oslsso ssss osslsо....".replace("о", "o").replace(" ", ""),
    "...osso.osssso.osso.....",
    "...ooo.oslLlsso.ooo.....",
    ".......oslLlsso.........",
    "......osssllssso........",
    "......osssssssso........",
    ".....ossso.ossso........",
    ".....ossso.ossso........",
    "....osssso.osssso.......",
    "....oooooo.oooooo.......",
    "........................",
    "........................",
]
FROST_WYRM = [
    "........................",
    "..oo..............oo....",
    ".oIIo............oIIo...",
    ".oIIIo..........oIIIo...",
    "..oIIIo........oIIIo....",
    "...oIIIoooooooooIIIo....",
    "....oIwwwwwwwwwwIo......",
    "...oIwwwwwwwwwwwwIo.....",
    "...oIwkkwwwwwwkkwIo.....",
    "...oIwkIkkwwkIkIwIo.....",
    "...oIwkIkkwwkIkIwIo.....",
    "...oIwkkwwwwwwkkwIo.....",
    "...oIwwwwkkkkwwwwIo.....",
    "....oIwwwwwwwwwwIo......",
    "....oIwkwkwkwkwIo.......",
    ".....ooIwwwwwwIoo.......",
    ".......oIIwwIIo.........",
    "......oIIoiioIIo........",
    ".....oIIo.oo.oIIo.......",
    ".....oIo......oIo.......",
    "......o........o........",
    "........................",
    "........................",
    "........................",
]


def norm24(rows):
    out = []
    for r in rows:
        r = r.replace(" ", "")
        assert len(r) <= 24, f"boss row too wide ({len(r)}): {r}"
        out.append(r.ljust(24, "."))
    return out


from_map("boss_king", norm24(CRYPT_KING), C)
from_map("boss_golem", norm24(MAGMA_GOLEM), C)
from_map("boss_wyrm", norm24(FROST_WYRM), C)

# ---------------------------------------------------------------- weapons ---
PISTOL = [
    "................",
    "................",
    "................",
    "................",
    "....oooooooo....",
    "...oggggggggo...",
    "...ogGgggggggoo.",
    "...oooooooooggo.",
    ".....obbo..oooo.",
    ".....obbo.......",
    "....obbo........",
    "....obbo........",
    "....oooo........",
    "................",
    "................",
    "................",
]
SMG = [
    "................",
    "................",
    "................",
    "..oooooooooooo..",
    "..obbbbbbbbbbo..",
    "..obsSsssssssoo.",
    "..ooooooooobbo..",
    "....obbo..oooo..",
    "....obbo........",
    "...obbbo........",
    "...obbo.........",
    "...oooo.........",
    "................",
    "................",
    "................",
    "................",
]
SHOTGUN = [
    "................",
    "................",
    "................",
    ".ooooooooooooo..",
    ".ommmmmmmmmmbo..",
    ".oMMMMMMMMMMboo.",
    ".oooooooooooobo.",
    "...ommbo...oooo.",
    "..ommmbo........",
    "..ommbo.........",
    "..oooo..........",
    "................",
    "................",
    "................",
    "................",
    "................",
]
LASER = [
    "................",
    "................",
    "...ooo..........",
    "..oIeIo.oooooo..",
    "..oIeIooobbbbo..",
    "...ooosSsssssoo.",
    "....ooooooooeIo.",
    ".....obbo..oooo.",
    ".....obbo.......",
    "....obbo........",
    "....oooo........",
    "................",
    "................",
    "................",
    "................",
    "................",
]
ROCKET = [
    "................",
    "................",
    "..oooooooooooo..",
    ".onnnnnnnnnnnno.",
    ".onNnnnnnnnnnnoo",
    ".onnnnnnnnnnnnno",
    ".ooooooooooooooo",
    "....obbo........",
    "....obbo........",
    "....oooo........",
    "................",
    "................",
    "................",
    "................",
    "................",
    "................",
]
BLADE = [
    "................",
    "...........oo...",
    "..........oGGo..",
    ".........oGGo...",
    "........oGGo....",
    ".......oGGo.....",
    "......oGGo......",
    ".....oGGo.......",
    "..o.oGGo........",
    "..otoGGo........",
    "...otoo.........",
    "..omoto.........",
    ".ommo.o.........",
    ".ooo............",
    "................",
    "................",
]
for name, rows in [
    ("weapon_pistol", PISTOL), ("weapon_smg", SMG), ("weapon_shotgun", SHOTGUN),
    ("weapon_laser", LASER), ("weapon_rocket", ROCKET), ("weapon_blade", BLADE),
]:
    from_map(name, rows, C)

# ---------------------------------------------------------------- pickups ---
HEART = [
    "............",
    "..oo....oo..",
    ".orro..orro.",
    "orRrroorRrro",
    "orRRrrrrrrro",
    "orrrrrrrrrro",
    ".orrrrrrrro.",
    "..orrrrrro..",
    "...orrrro...",
    "....orro....",
    ".....oo.....",
    "............",
]
ENERGY = [
    "............",
    ".....ooo....",
    "....oIIo....",
    "...oIIo.....",
    "..oIIoooo...",
    ".oIIIIIIo...",
    ".ooooIIo....",
    "....oIIo....",
    "...oIIo.....",
    "...oIo......",
    "...oo.......",
    "............",
]
COIN = [
    "............",
    "....oooo....",
    "..oottttoo..",
    ".otyyttttto.",
    ".otytttytto.",
    "otytttytttto",
    "otytttytttto",
    ".otytttytto.",
    ".otyyttttto.",
    "..oottttoo..",
    "....oooo....",
    "............",
]
from_map("pickup_heart", HEART, C)
from_map("pickup_energy", ENERGY, C)
from_map("pickup_coin", COIN, C)

CHEST_CLOSED = [
    "................",
    "................",
    "...oooooooooo...",
    "..ommmmmmmmmmo..",
    ".omMMMMMMMMMMmo.",
    ".ommmmmmmmmmmmo.",
    ".otttttttttttto.",
    ".ommmmmttmmmmmo.",
    ".ommmmmTTmmmmmo.".replace("T", "t"),
    ".ommmmmttmmmmmo.",
    ".ommmmmmmmmmmmo.",
    ".oooooooooooooo.",
    "................",
    "................",
    "................",
    "................",
]
CHEST_OPEN = [
    "................",
    "...oooooooooo...",
    "..omMMMMMMMMmo..",
    "..ommmmmmmmmmo..",
    "..oooooooooooo..",
    ".okkkkkkkkkkkko.",
    ".okkkyykkyykkko.",
    ".okkyyyykyyyyko.".replace("yyyyy", "yyyy"),
    ".okkkkkkkkkkkko.",
    ".ommmmmmmmmmmmo.",
    ".ommmmmmmmmmmmo.",
    ".oooooooooooooo.",
    "................",
    "................",
    "................",
    "................",
]
from_map("chest_closed", CHEST_CLOSED, C)
from_map("chest_open", CHEST_OPEN, C)

# ---------------------------------------------------------------- bullets ---
def orb(name, size, core, glow):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = size / 2 - 0.5
    d.ellipse([0, 0, size - 1, size - 1], fill=glow)
    d.ellipse([2, 2, size - 3, size - 3], fill=core)
    save(name, img)


orb("bullet_player", 8, (255, 236, 153, 255), (255, 170, 60, 255))
orb("bullet_enemy", 8, (255, 120, 160, 255), (170, 40, 90, 255))
orb("bullet_magic", 8, (220, 140, 255, 255), (120, 40, 160, 255))
orb("bullet_ice", 8, (200, 250, 255, 255), (60, 150, 220, 255))
orb("bullet_fire", 10, (255, 220, 100, 255), (230, 80, 30, 255))

ROCKET_SPR = [
    "............",
    "....oooo....",
    "...oggggoo..",
    "..ogGGgggro.",
    "..ogGGgggrro",
    "..oggggggro.",
    "...oggggoo..",
    "....oooo....",
    "............",
    "............",
    "............",
    "............",
]
from_map("bullet_rocket", ROCKET_SPR, C)

SHARD = [
    "........",
    "...oo...",
    "..oIo...",
    ".oIwIo..",
    ".oIwIo..",
    "..oIo...",
    "...oo...",
    "........",
]
from_map("bullet_shard", SHARD, C)

# ---------------------------------------------------------------- tiles -----
BIOME_PALETTES = {
    "crypt": {
        "floor": [(43, 47, 68), (48, 53, 76), (39, 43, 62)],
        "floor_line": (33, 36, 54),
        "wall": (78, 86, 118),
        "wall_dark": (56, 62, 90),
        "wall_light": (104, 114, 150),
        "accent": (93, 39, 93),
    },
    "forge": {
        "floor": [(70, 42, 38), (78, 47, 41), (63, 38, 35)],
        "floor_line": (50, 30, 28),
        "wall": (118, 66, 50),
        "wall_dark": (86, 47, 38),
        "wall_light": (152, 90, 62),
        "accent": (255, 122, 44),
    },
    "frost": {
        "floor": [(52, 74, 102), (58, 82, 112), (47, 67, 94)],
        "floor_line": (38, 55, 80),
        "wall": (108, 148, 186),
        "wall_dark": (78, 110, 148),
        "wall_light": (156, 200, 230),
        "accent": (115, 239, 247),
    },
}


def tile(name, draw_fn, size=16, seed=0):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw_fn(img, random.Random(seed))
    save(name, img)


def make_floor(pal, variant):
    def draw(img, rnd):
        px = img.load()
        for y in range(16):
            for x in range(16):
                px[x, y] = pal["floor"][rnd.randrange(len(pal["floor"]))] + (255,)
        # subtle cracks / pebbles
        for _ in range(4 + variant * 2):
            x, y = rnd.randrange(16), rnd.randrange(16)
            px[x, y] = pal["floor_line"] + (255,)
        if variant == 1:
            for x in range(2, 8):
                px[x, 10] = pal["floor_line"] + (255,)
            px[8, 11] = pal["floor_line"] + (255,)
        if variant == 2:
            for i in range(4):
                px[4 + i, 4 + i] = pal["accent"] + (70,)
    return draw


def make_wall(pal):
    def draw(img, rnd):
        d = ImageDraw.Draw(img)
        d.rectangle([0, 0, 15, 15], fill=pal["wall_dark"])
        d.rectangle([0, 0, 15, 11], fill=pal["wall"])
        d.rectangle([0, 0, 15, 2], fill=pal["wall_light"])
        # brick seams
        d.line([0, 6, 15, 6], fill=pal["wall_dark"])
        d.line([5, 0, 5, 6], fill=pal["wall_dark"])
        d.line([11, 6, 11, 11], fill=pal["wall_dark"])
        d.line([3, 6, 3, 11], fill=pal["wall_dark"])
        for _ in range(5):
            x, y = rnd.randrange(16), rnd.randrange(12)
            d.point([x, y], fill=pal["wall_light"])
    return draw


def make_pillar(pal):
    def draw(img, rnd):
        d = ImageDraw.Draw(img)
        d.rectangle([2, 0, 13, 15], fill=pal["wall_dark"])
        d.rectangle([3, 0, 12, 13], fill=pal["wall"])
        d.rectangle([3, 0, 5, 13], fill=pal["wall_light"])
        d.rectangle([2, 13, 13, 15], fill=(20, 22, 34))
        d.rectangle([4, 3, 11, 5], fill=pal["accent"])
    return draw


for biome, pal in BIOME_PALETTES.items():
    for v in range(3):
        tile(f"tile_{biome}_floor{v}", make_floor(pal, v), seed=hash((biome, v)) % 9999)
    tile(f"tile_{biome}_wall", make_wall(pal), seed=7)
    tile(f"tile_{biome}_pillar", make_pillar(pal), seed=9)


def make_portal(frame):
    def draw(img, rnd):
        d = ImageDraw.Draw(img)
        cols = [(93, 39, 160), (150, 60, 220), (200, 120, 255), (240, 200, 255)]
        for i, col in enumerate(cols):
            r = 7 - i * 1.6
            off = frame * 0.7
            d.ellipse([8 - r - 0.5 + off * (i % 2), 8 - r - 0.5,
                       8 + r - 0.5 - off * (i % 2), 8 + r - 0.5], fill=col + (255,))
        d.point([8, 8], fill=(255, 255, 255, 255))
    return draw


for f in range(2):
    tile(f"portal_{f}", make_portal(f), seed=f)


def make_hazard(kind, frame):
    def draw(img, rnd):
        px = img.load()
        if kind == "lava":
            base, hot = (200, 60, 20), (255, 190, 60)
        else:
            base, hot = (90, 160, 220), (210, 245, 255)
        for y in range(16):
            for x in range(16):
                n = rnd.random()
                px[x, y] = (hot if n > 0.82 else base) + (235,)
        for _ in range(3):
            x, y = rnd.randrange(2, 14), rnd.randrange(2, 14)
            px[x, y] = hot + (255,)
            px[x + 1, y] = hot + (255,)
    return draw


for f in range(2):
    tile(f"hazard_lava_{f}", make_hazard("lava", f), seed=100 + f)
    tile(f"hazard_ice_{f}", make_hazard("ice", f), seed=200 + f)


def make_shadow():
    def draw(img, rnd):
        d = ImageDraw.Draw(img)
        d.ellipse([1, 3, 14, 12], fill=(10, 10, 20, 90))
    return draw


tile("shadow", make_shadow())

with open(os.path.join(OUT, "manifest.json"), "w") as fh:
    json.dump(sorted(set(MANIFEST)), fh, indent=1)
print(f"generated {len(set(MANIFEST))} sprites -> {OUT}")
