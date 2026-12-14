"""sheet.py OUT.jpg COLS WIDTH img1 img2 ...: a labelled contact sheet of images (for checking stills)."""
import sys, os
from PIL import Image, ImageDraw
out, cols, w, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]; h = round(ims[0].height * w / ims[0].width)
rows = (len(ims) + cols - 1) // cols; sheet = Image.new('RGB', (cols * w, rows * h), 'black'); d = ImageDraw.Draw(sheet)
for i, (f, im) in enumerate(zip(files, ims)):
    x, y = i % cols * w, i // cols * h; sheet.paste(im.resize((w, h)), (x, y)); d.rectangle([x, y, x + 70, y + 18], fill='black'); d.text((x + 3, y + 3), os.path.basename(f).replace('still_', '').replace('.jpg', ''), fill='yellow')
sheet.save(out, quality=88)
