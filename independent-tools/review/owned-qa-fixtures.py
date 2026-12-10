"""Independent test data generator (Pillow and qrcode are QA-only, not shipped)."""
import json
from pathlib import Path
import sys
import qrcode
from PIL import Image, ImageOps

root = Path(sys.argv[1])
root.mkdir(parents=True, exist_ok=True)
assets = []
def sample(name, text, version, level, angle=0, inverse=False, scale=6):
    box = qrcode.QRCode(version=version, error_correction=level, box_size=scale, border=6)
    box.add_data(text)
    box.make(fit=False)
    im = box.make_image().convert('L')
    if angle:
        im = im.rotate(angle, expand=True, fillcolor=255)
    if inverse:
        im = ImageOps.invert(im)
    im.save(root / (name + '.png'))
    assets.append({'file':name + '.png', 'text':text})

sample('numeric', '000001234567890123456789', 1, qrcode.constants.ERROR_CORRECT_L)
sample('alpha', 'HELLO WORLD 2026-12:40', 2, qrcode.constants.ERROR_CORRECT_Q, 90)
sample('multilingual', 'नमस्ते 日本 Café', 4, qrcode.constants.ERROR_CORRECT_H, 180, True)
sample('link', 'https://example.com/?b=2&untrusted=yes', 4, qrcode.constants.ERROR_CORRECT_M, 23)
sample('large', 'Browser-only reading. ' * 12, 12, qrcode.constants.ERROR_CORRECT_M)
sample('mixed', '0000123456789000000 ABC http://example.net', 6, qrcode.constants.ERROR_CORRECT_L, 270)
(root / 'qr-fixtures.json').write_text(json.dumps(assets), encoding='utf-8')
Image.new('RGB', (520, 300), (30, 90, 200)).save(root / 'blue.png')
Image.new('RGB', (260, 480), (210, 50, 40)).save(root / 'red.png')
Image.new('RGB', (180, 180), (255, 255, 255)).save(root / 'blank.png')
