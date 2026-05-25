from __future__ import annotations

import gc
from typing import Dict

import numpy as np
from PIL import Image


def _ensure_rgb(image: Image.Image) -> Image.Image:
    """将图像统一转换为 RGB（释放原对象引用）。"""
    if image.mode == "RGBA":
        bg = Image.new("RGB", image.size, (255, 255, 255))
        bg.paste(image, mask=image.split()[-1])
        return bg
    if image.mode != "RGB":
        converted = image.convert("RGB")
        return converted
    return image


def _sample_center(image: Image.Image, ratio: float = 0.6) -> np.ndarray:
    """裁剪中心区域并归一化到 [0,1]，返回后自动释放裁剪中间图。"""
    w, h = image.size
    box_w = int(w * ratio)
    box_h = int(h * ratio)
    left = (w - box_w) // 2
    top = (h - box_h) // 2
    crop = image.crop((left, top, left + box_w, top + box_h))
    try:
        arr = np.asarray(crop, dtype=np.float32) / 255.0
        return arr
    finally:
        crop.close()


def _rgb_to_hsv(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx = np.max(rgb, axis=-1)
    mn = np.min(rgb, axis=-1)
    delta = mx - mn

    h = np.zeros_like(mx)
    mask = delta != 0
    r_greatest = (mx == r) & mask
    g_greatest = (mx == g) & mask & ~r_greatest
    b_greatest = (mx == b) & mask & ~r_greatest & ~g_greatest
    h[r_greatest] = (60 * ((g[r_greatest] - b[r_greatest]) / delta[r_greatest]) + 360) % 360
    h[g_greatest] = 60 * ((b[g_greatest] - r[g_greatest]) / delta[g_greatest]) + 120
    h[b_greatest] = 60 * ((r[b_greatest] - g[b_greatest]) / delta[b_greatest]) + 240

    s = np.where(mx == 0, 0.0, delta / np.maximum(mx, 1e-9))
    v = mx
    return np.stack([h, s, v], axis=-1)


def analyze_image_color(image_path: str) -> Dict:
    """分析图片颜色特征，确保所有 PIL 资源和 numpy 临时数组被释放。"""
    img = None
    rgb_img = None
    pixels = None
    hsv = None

    try:
        img = Image.open(image_path)
        img.load()

        rgb_img = _ensure_rgb(img)
        if rgb_img is not img:
            img.close()
            img = None

        pixels = _sample_center(rgb_img, ratio=0.6)
        hsv = _rgb_to_hsv(pixels)

        h_mean = float(np.mean(hsv[..., 0]))
        s_mean = float(np.mean(hsv[..., 1]))
        v_mean = float(np.mean(hsv[..., 2]))

        rgb_mean = pixels.reshape(-1, 3).mean(axis=0)
        r, g, b = [float(x) for x in rgb_mean]

        total_pixels = int(pixels.shape[0] * pixels.shape[1])

        return {
            "rgb": {"r": r, "g": g, "b": b},
            "hsv": {"h": h_mean, "s": s_mean, "v": v_mean},
            "total_pixels": total_pixels,
        }

    finally:
        if img is not None:
            img.close()
        if rgb_img is not None:
            rgb_img.close()
        del pixels, hsv
        gc.collect()
