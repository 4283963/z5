import os

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UPLOAD_FOLDER = os.path.join(BASE_DIR, "data", "uploads")
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

ALLOWED_EXTENSIONS = {"png", "jpg", "jpeg", "webp"}
MAX_CONTENT_LENGTH = 10 * 1024 * 1024  # 10MB

# 每种药材的目标干燥含水率参考 (%) 以及建议总暴晒时长（小时）
HERB_PROFILES = {
    "danggui": {"name": "当归", "target_moisture": 0.12, "suggested_hours": 48},
    "renshen": {"name": "人参", "target_moisture": 0.10, "suggested_hours": 36},
    "huangqi": {"name": "黄芪", "target_moisture": 0.13, "suggested_hours": 42},
    "gouqi": {"name": "枸杞", "target_moisture": 0.15, "suggested_hours": 60},
    "default": {"name": "其他", "target_moisture": 0.12, "suggested_hours": 48},
}


def get_herb_profile(code: str) -> dict:
    key = code.lower() if code else "default"
    return HERB_PROFILES.get(key, HERB_PROFILES["default"])
