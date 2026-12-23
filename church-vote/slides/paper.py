"""Makes the crumpled paper (public/paper.jpg) and the crease light that sits over the ink (public/creases.png).
Run: python3 slides/paper.py   Needs numpy, scipy, pillow."""
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur, zoom

W, H = 1920, 1080
rng = np.random.default_rng(12)
y, x = np.mgrid[0:H, 0:W].astype(np.float32)

def noise(scale, octaves=4):
    out, amp = np.zeros((H, W), np.float32), 1.0
    for _ in range(octaves):
        g = rng.standard_normal((int(H / scale) + 4, int(W / scale) + 4)).astype(np.float32)
        out += amp * zoom(g, (H / (g.shape[0] - 3), W / (g.shape[1] - 3)), order=3)[:H, :W]
        scale, amp = max(scale / 2, 2), amp / 2
    return out / out.std()

# Folds: each one tilts the sheet to either side of a slightly wandering line, and fades out along its length.
wx, wy = noise(260, 3) * 13, noise(260, 3) * 13
height = np.zeros((H, W), np.float32)
for count, reach, depth in ((16, 520, 1.0), (46, 230, .75), (110, 95, .5)):
    for _ in range(count):
        cx, cy, a = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(0, np.pi)
        dx, dy = x + wx - cx, y + wy - cy
        across, along = dx * np.sin(a) - dy * np.cos(a), dx * np.cos(a) + dy * np.sin(a)
        fade = np.exp(-(along / reach) ** 2 - (across / (reach * .62)) ** 2)
        height += rng.choice([-1, 1]) * depth * rng.uniform(.4, 1) * np.sqrt(across ** 2 + 3) * fade
height = blur(height, 1.1)
gy, gx = np.gradient(height)
light = -(gx * .75 + gy * .66)
light -= blur(light, 260)
light = np.tanh(light / (light.std() * 2.1))
ridge = np.abs(height - blur(height, 3))
ridge = np.clip(ridge / np.percentile(ridge, 99.6), 0, 1) ** 1.5

edge = np.minimum(np.minimum(x, W - x), np.minimum(y, H - y))
age = np.clip(1 - (edge + noise(170) * 38) / 210, 0, 1) ** 1.7
fox = np.clip(noise(120) - 1.25, 0, 1.5) * .16
fibre = blur(rng.standard_normal((H, W)), (.6, 1.3)) * 2.2 + noise(6, 2) * .8

rgb = np.array([226, 220, 210], np.float32) * np.ones((H, W, 1), np.float32)
rgb += (light * 21 + ridge * 15 + fibre * 1.7)[..., None]
stain = np.clip(age * .4 + fox * .5, 0, .8)[..., None]
rgb = rgb * (1 - stain) + rgb * np.array([.80, .71, .59]) * stain
pub = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8)).save(os.path.join(pub, 'paper.jpg'), quality=84)

# Over the ink: ridges rub the print away, and lit faces catch a little light.
white = np.clip(ridge * .62 + np.clip(light, 0, 1) * .13, 0, .7)
specks = (blur((rng.random((H, W)) > .99997).astype(np.float32), .9) * 5).clip(0, .75)
over = np.zeros((H, W, 4), np.uint8)
over[..., :3] = np.where((specks > white)[..., None], (70, 55, 40), (232, 225, 213))
over[..., 3] = (np.maximum(white, specks) * 63).round() / 63 * 255
Image.fromarray(over).save(os.path.join(pub, 'creases.png'), optimize=True)
