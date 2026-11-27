#!/usr/bin/env python3
"""Offline screenshot composition. Run preview before encoding. See README.md."""
import argparse
from bisect import bisect_right
from functools import lru_cache
import hashlib
import io
import json
import math
import os
from pathlib import Path
import platform
import struct
import subprocess
import tempfile

import numpy as np
import PIL
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageOps

HERE = Path(__file__).resolve().parent
VIDEOS = HERE.parent / 'videos'
BOARD = json.loads((HERE / 'storyboard.json').read_text())
W, H = BOARD['size']
FPS = BOARD['fps']
FRAMES = BOARD['frames']
CHAPTERS = BOARD['chapters']
SHOTS = BOARD['shots']
STARTS = [shot['frame'] for shot in SHOTS]
PAPER = '#f7f6f1'
INK = '#202039'
MUTED = '#53546a'
VIOLET = '#5440bd'
DARK = '#171621'
WHITE = '#f6f5fd'
FONT_DIR = Path('/System/Library/Fonts')
FACES = {
    'serif': ('Supplemental/Georgia.ttf', 0), 'sans': ('Supplemental/Arial.ttf', 0),
    'bold': ('Supplemental/Arial Bold.ttf', 0), 'mono': ('Supplemental/Courier New Bold.ttf', 0),
    'zh-title': ('Supplemental/Songti.ttc', 1), 'zh-sans': ('Hiragino Sans GB.ttc', 0),
    'zh-bold': ('Hiragino Sans GB.ttc', 2),
}


@lru_cache(maxsize=None)
def font(face, size):
    path, index = FACES[face]
    return ImageFont.truetype(str(FONT_DIR / path), size, index=index)


def text(draw, x, y, value, face, size, color, anchor='lt', max_width=None):
    f = font(face, size)
    if max_width and f.getlength(value) > max_width:
        raise ValueError(f'Text exceeds {max_width} px: {value}')
    draw.text((x, y), value, font=f, fill=color, anchor=anchor, stroke_width=0)


@lru_cache(maxsize=None)
def field(width, height):
    # Smooth, deterministic color field with contour lines in the margins.
    y, x = np.mgrid[0:height, 0:width]
    u, v = x / width, y / height
    glow = np.exp(-((u - .62)**2 * 3 + (v - .30)**2 * 3))
    peach = np.exp(-((u - .98)**2 * 4 + (v - .97)**2 * 6))
    field_rgb = np.array([49, 46, 107]) + glow[:, :, None] * [65, 65, 76] + peach[:, :, None] * [52, 36, 16]
    img = Image.fromarray(np.uint8(np.clip(field_rgb, 0, 255)))
    lines = Image.new('RGBA', img.size)
    d = ImageDraw.Draw(lines)
    for i in range(16):
        pts = []
        for xx in range(-8, width + 9, 3):
            xxn = xx / width
            yy = height * (.99 - .58 * xxn + .19 * math.sin(6.0 * xxn + 1.0 + i * .065)) + i * 9
            pts.append((xx, round(yy)))
        d.line(pts, fill=(234, 225, 255, 30), width=1)
    for i in range(12):
        d.arc((-width * .40 - i*13, -height*1.29-i*8, width*.76+i*10, height*.22+i*11), 0, 160, fill=(235, 230, 255, 20), width=1)
    return Image.alpha_composite(img.convert('RGBA'), lines).convert('RGB')


def rounded_mask(size, radius):
    mask = Image.new('L', size)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size[0]-1, size[1]-1), radius, fill=255)
    return mask


def place_shot(canvas, shot, center, max_size):
    with Image.open(HERE / 'assets' / (shot['asset']+'.png')) as source:
        source = source.convert('RGB')
        if 'crop' in shot:
            source = source.crop(shot['crop'])
        image = ImageOps.contain(source, max_size, Image.Resampling.LANCZOS)
    w, h = image.size
    x, y = center[0]-w//2, center[1]-h//2
    radius = 13 if shot['asset'] != 'settings' else 10
    shadow = Image.new('L', canvas.size)
    ImageDraw.Draw(shadow).rounded_rectangle((x, y+11, x+w, y+h+11), radius+3, fill=100)
    canvas.paste('#17132f', (0, 0, W, H), shadow.filter(ImageFilter.GaussianBlur(13)))
    canvas.paste(image, (x,y), rounded_mask(image.size, radius))


def masthead(canvas, dark):
    d = ImageDraw.Draw(canvas)
    color = WHITE if dark else INK
    accent = '#bbacff' if dark else VIOLET
    # Small usage-meter motif echoes the three account rows in the product.
    for i, length in enumerate((24, 16, 21)):
        d.rounded_rectangle((52, 32+8*i, 52+length, 36+8*i), 2, fill=accent)
    text(d, 89, 29, BOARD['product'], 'bold', 25, color)
    text(d, W-53, 34, 'macOS  /  '+BOARD['version'], 'mono', 16, accent, anchor='rt')
    d.line((52,73,W-52,73), fill='#454354' if dark else '#cbc9d2', width=1)


@lru_cache(maxsize=None)
def composition(language, index):
    shot = SHOTS[index]
    chapter = shot['chapter']
    copy = CHAPTERS[chapter][language]
    zh = language == 'zh-CN'
    special = chapter == 3
    canvas = Image.new('RGB', (W,H), DARK if special else PAPER)
    d = ImageDraw.Draw(canvas)
    masthead(canvas, special)
    regular, bold, headline = ('zh-sans','zh-bold','zh-title') if zh else ('sans','bold','serif')
    if special:
        text(d, 54, 99, copy['kicker'], 'mono', 18, '#bcaff5')
        text(d, 50, 134, copy['title'][0], headline, 54, WHITE, max_width=1150)
        text(d, 54, 207, copy['caption'][0], regular, 24, '#dedbe9', max_width=1170)
        # The terminal graphic contains explanatory labels around authentic stdout.
        # Retain all three modes. The clip leaves an editorial margin around them.
        with Image.open(HERE/'assets/statusline.png') as source:
            terminal = source.convert('RGB').crop((24,154,1860,660))
        terminal = terminal.resize((1132,312), Image.Resampling.LANCZOS)
        d.rounded_rectangle((52,265,1228,612),14,fill='#15161d',outline='#555166',width=1)
        canvas.paste(terminal,(71,282))
        text(d, 54, 629, '示例数据 · 状态栏命令实际输出' if zh else 'Example data · actual status-line output', regular, 16, '#bdb7cc')
        return canvas
    stage = (529,97,1228,642)
    sw, sh = stage[2]-stage[0], stage[3]-stage[1]
    canvas.paste(field(sw,sh),stage[:2],rounded_mask((sw,sh),19))
    text(d, stage[0]+24, stage[1]+20, '示例数据' if zh else 'EXAMPLE DATA', bold if zh else 'mono', 15, '#f4efff')
    text(d, 53, 156, copy['kicker'] if zh else copy['kicker'].upper(), bold if zh else 'mono', 18, VIOLET)
    for line, value in enumerate(copy['title']):
        text(d, 48, 216+line*81, value, headline, 65 if zh else 68, INK, max_width=461)
    caption = shot.get(language, copy.get('caption'))
    for line,value in enumerate(caption):
        text(d, 53, 416+line*36, value, regular, 23 if zh else 25, MUTED, max_width=465)
    if chapter == 0:
        d.line((54,533,100,533), fill=VIOLET, width=3)
        text(d, 53, 552, copy['detail'], regular, 17, MUTED)
        text(d, 53, 584, copy['value'], bold, 27, INK)
    if chapter == 1:
        x = 53
        for j,label in enumerate(copy['layouts']):
            active = j == shot['selected']
            width = math.ceil(font(bold,17).getlength(label))
            text(d, x, 555, label, bold, 17, VIOLET if active else MUTED)
            if active:
                d.rounded_rectangle((x,583,x+width,586),2,fill=VIOLET)
            x += width+23
    if chapter == 2:
        text(d, 53, 555, ('悬浮窗' if index == 4 else 'Claude Code') if zh else ('Floating window' if index == 4 else 'Claude Code'), bold, 19, VIOLET)
    bounds = {'card':(540,447),'glass':(535,447),'compact':(596,405),'list':(596,405),'settings':(555,457)}[shot['asset']]
    place_shot(canvas,shot,(878,379),bounds)
    return canvas


def frame(language, number):
    idx = bisect_right(STARTS,number)-1
    shot = SHOTS[idx]
    elapsed = number-shot['frame']
    img = composition(language,idx).copy()
    # A short horizontal reveal keeps outgoing and incoming letters fully opaque.
    if idx and elapsed < 12:
        t=(elapsed+1)/12
        edge=round(W*(t*t*(3-2*t)))
        previous=composition(language,idx-1)
        if edge < W:
            img.paste(previous.crop((edge,0,W,H)),(edge,0))
    d = ImageDraw.Draw(img)
    special = shot['chapter']==3
    if special and elapsed >= 12:
        # Read along with the three output pairs without changing their text.
        targets = (298, 401, 504)
        section = min(2, elapsed // 75)
        step = min(1, (elapsed % 75) / 12)
        eased = step * step * (3 - 2 * step)
        y = round(targets[max(0, section-1)] * (1-eased) + targets[section]*eased)
        d.rounded_rectangle((68,y,71,y+63),2,fill='#bca8ff')
    regular = 'zh-bold' if language=='zh-CN' else 'bold'
    for i,ch in enumerate(CHAPTERS):
        x=52+i*298
        start=ch['frame']
        end=CHAPTERS[i+1]['frame'] if i+1<len(CHAPTERS) else FRAMES
        amount=min(1,max(0,(number-start+1)/(end-start)))
        d.rectangle((x,667,x+278,669),fill='#585165' if special else '#d3d0db')
        if amount:
            d.rectangle((x,667,x+round(amount*278),669),fill='#b9a7ff' if special else VIOLET)
        text(d,x,683,ch[language]['nav'],regular,16,('#e8e5f3' if special else INK) if i==shot['chapter'] else ('#bdb7ca' if special else MUTED))
    return img


def ffmpeg(*args, **kwargs):
    return subprocess.run([os.environ.get('FFMPEG','ffmpeg'),'-hide_banner','-loglevel','error','-nostdin',*map(str,args)],check=True,**kwargs)


def encode(language, target):
    cmd=[os.environ.get('FFMPEG','ffmpeg'),'-hide_banner','-loglevel','error','-n','-f','rawvideo','-pixel_format','rgb24','-video_size',f'{W}x{H}','-framerate',str(FPS),'-i','pipe:0','-an','-vf','scale=out_color_matrix=bt709:out_range=tv,setsar=1','-c:v','libx264','-preset','medium','-crf','17','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',str(target)]
    with subprocess.Popen(cmd,stdin=subprocess.PIPE) as proc:
        for n in range(FRAMES):
            proc.stdin.write(frame(language,n).tobytes())
        proc.stdin.close()
        if proc.wait():
            raise RuntimeError('FFmpeg encode failed')


def sheet(language, imgs, numbers):
    width, height = 480,270
    rows = (len(numbers)+1)//2
    out=Image.new('RGB',(width*2,rows*(height+26)),'#ebeaf0')
    d=ImageDraw.Draw(out)
    for i,(im,n) in enumerate(zip(imgs,numbers,strict=True)):
        x,y=i%2*width,i//2*(height+26)
        out.paste(im.resize((width,height),Image.Resampling.LANCZOS),(x,y))
        text(d,x+9,y+height+5,f'{language}   {n/FPS:05.2f}s   frame {n:03d}','mono',14,INK)
    return out


def decoded_frame(path, n):
    data=ffmpeg('-i',path,'-vf',f'select=eq(n\\,{n})','-frames:v','1','-f','image2pipe','-c:v','png','pipe:1',capture_output=True).stdout
    with Image.open(io.BytesIO(data)) as im:
        return im.convert('RGB')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def boxes(path):
    atoms=[]
    with path.open('rb') as f:
        while header:=f.read(8):
            size,name=struct.unpack('>I4s',header)
            if size<8:
                raise ValueError('Unexpected MP4 atom length')
            atoms.append(name.decode('ascii'))
            f.seek(size-8,1)
    return atoms


def verify(results):
    report={'version':BOARD['version'],'tools':{'python':platform.python_version(),'pillow':PIL.__version__,'numpy':np.__version__},'inputs':{},'media':{}}
    for tool in ('ffmpeg','ffprobe'):
        report['tools'][tool]=subprocess.check_output([os.environ.get(tool.upper(),tool),'-version'],text=True).splitlines()[0]
    for path in [HERE/'storyboard.json',HERE/'render.py',HERE/'capture.mjs',HERE/'assets/capture-evidence.json',*sorted((HERE/'assets').glob('*.png'))]:
        entry={'sha256':digest(path)}
        if path.suffix=='.png':
            with Image.open(path) as im: entry['size']=im.size
        report['inputs'][str(path.relative_to(HERE))]=entry
    report['typefaces']={face:{'font_file':name,'index':index,'sha256':digest(FONT_DIR / name)} for face,(name,index) in FACES.items()}
    for language in ('en','zh-CN'):
        vid=results/f'magpie-quota-hud-{language}.mp4'
        cover=vid.with_suffix('.jpg')
        out=subprocess.check_output([os.environ.get('FFPROBE','ffprobe'),'-v','error','-count_frames','-show_entries','format=duration,size,start_time,format_name:stream=index,codec_type,codec_name,start_time,duration,width,height,pix_fmt,sample_aspect_ratio,display_aspect_ratio,avg_frame_rate,nb_frames,nb_read_frames,color_space','-of','json',str(vid)])
        result=json.loads(out)
        stream,=result['streams']
        for key,value in {'codec_type':'video','codec_name':'h264','pix_fmt':'yuv420p','width':W,'height':H,'avg_frame_rate':f'{FPS}/1','sample_aspect_ratio':'1:1','display_aspect_ratio':'16:9','nb_frames':str(FRAMES),'nb_read_frames':str(FRAMES)}.items():
            if stream[key]!=value: raise ValueError(f'{language} {key}: {stream[key]}')
        for item in (result['format'],stream):
            if float(item['duration'])!=FRAMES/FPS or float(item['start_time'])!=0: raise ValueError('Timing mismatch')
        atoms=boxes(vid)
        if atoms.index('moov')>=atoms.index('mdat'): raise ValueError('Missing faststart')
        # Strict full decode in addition to the FFprobe frame count.
        ffmpeg('-xerror','-i',vid,'-f','null','-')
        frames=BOARD['review_frames']
        imgs=[decoded_frame(vid,n) for n in frames]
        poster=imgs[frames.index(BOARD['poster_frame'])]
        poster.save(cover,quality=95,subsampling=0)
        contact=HERE/f'contact-{language}.jpg'
        sheet(language,imgs,frames).save(contact,quality=94,subsampling=0)
        result.update({'mp4_sha256':digest(vid),'top_level_atoms':atoms,'cover':{'file':cover.name,'sha256':digest(cover),'source_frame':BOARD['poster_frame']},'contact_sheet':{'file':contact.name,'sha256':digest(contact),'frames':frames},'strict_decode':'passed'})
        report['media'][vid.name]=result
    (HERE/'verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('action',choices=['preview','render','verify'])
    ap.add_argument('--replace',action='store_true',help='replace the two existing MP4s after successful encoding')
    ap.add_argument('--preview-dir',type=Path,help='where to save the preview sheets')
    args=ap.parse_args()
    langs=('en','zh-CN')
    if args.action=='preview':
        if not args.preview_dir: ap.error('preview requires --preview-dir')
        args.preview_dir.mkdir(parents=True,exist_ok=True)
        points=[90,240,334,420,525,620,780]
        for lang in langs: sheet(lang,[frame(lang,n) for n in points],points).save(args.preview_dir/f'preview-{lang}.jpg',quality=94)
    elif args.action=='render':
        VIDEOS.mkdir(parents=True,exist_ok=True)
        targets=[VIDEOS/f'magpie-quota-hud-{lang}.mp4' for lang in langs]
        if not args.replace and any(p.exists() for p in targets): ap.error('outputs exist; use --replace to re-encode both')
        with tempfile.TemporaryDirectory(dir=VIDEOS) as tmp:
            for lang,target in zip(langs,targets): encode(lang,Path(tmp)/target.name)
            for target in targets: (Path(tmp)/target.name).replace(target)
    else: verify(VIDEOS)


if __name__=='__main__': main()
