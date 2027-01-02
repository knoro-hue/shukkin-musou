# python3 soften.py <つないだ動画> <出力.mp4> <1枚目.webp>  背景に敷くため、縮めて強めにぼかす
import subprocess, sys

import cv2
import numpy as np
from PIL import Image

SRC, OUT, COVER = sys.argv[1:4]
W, H, BLUR = 360, 780, 7
v = cv2.VideoCapture(SRC)
p = subprocess.Popen(
    f"ffmpeg -loglevel error -y -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r 30 -i - -an -c:v libx264 -preset slow -crf 20 "
    f"-pix_fmt yuv420p -profile:v high -level 4.0 -movflags +faststart -x264-params aq-mode=3:aq-strength=1.3:keyint=60 {OUT}".split(),
    stdin=subprocess.PIPE,
)
i = 0
while True:
    ok, x = v.read()
    if not ok:
        break
    a = (cv2.resize(x, (W, H), interpolation=cv2.INTER_AREA).astype(np.float32) / 255) ** 2.2
    a = cv2.GaussianBlur(a, (0, 0), BLUR, borderType=cv2.BORDER_REPLICATE) ** (1 / 2.2) * 255
    # 暗い所の縞を目立たなくする、ごく薄いざらつき
    o = np.clip(a + np.random.default_rng(i % 4).uniform(-0.5, 0.5, (H, W, 1)) + 0.5, 0, 255).astype(np.uint8)
    p.stdin.write(o.tobytes())
    if i == 0:
        Image.fromarray(o[..., ::-1]).save(COVER, quality=85)
    i += 1
p.stdin.close()
p.wait()
