"""Generates the static textures in public/textures (run once; output is committed).

grain.png - tiling film grain, shifted every frame for a living, filmic surface.
haze.png  - soft cloudy noise for slow-drifting stage haze that catches the light.
"""
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), "..", "public", "textures")
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(11)

# Grain: grey noise, mid-grey centred, used with an overlay blend.
g = rng.normal(128, 38, (512, 512)).clip(0, 255).astype(np.uint8)
Image.fromarray(g, "L").save(os.path.join(OUT, "grain.png"))


def smooth_noise(size, scale):
    """Seamlessly tiling cloud noise: white noise shaped by a 1/f^2 spectrum (FFT is periodic)."""
    f = np.fft.fftfreq(size)
    fx, fy = np.meshgrid(f, f)
    r = np.sqrt(fx**2 + fy**2)
    spectrum = 1.0 / np.maximum(r * scale, 1.0) ** 3.2
    noise = np.fft.ifft2(np.fft.fft2(rng.standard_normal((size, size))) * spectrum).real
    return (noise - noise.min()) / (noise.max() - noise.min())


h = smooth_noise(1024, 24)
h = np.clip((h - 0.35) / 0.65, 0, 1) ** 1.6  # wisps rather than fog
rgba = np.zeros((1024, 1024, 4), np.uint8)
rgba[..., :3] = 255
rgba[..., 3] = (h * 255).astype(np.uint8)
Image.fromarray(rgba, "RGBA").save(os.path.join(OUT, "haze.png"))
print("ok")
