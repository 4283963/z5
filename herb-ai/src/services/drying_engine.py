from __future__ import annotations

from datetime import datetime, timezone
from typing import Dict

from ..config import get_herb_profile


def _color_to_drying_ratio(hsv: Dict[str, float], rgb: Dict[str, float]) -> float:
    """
    根据颜色特征估算干燥进度比率 (0~1)。
    经验模型：药材越干燥，颜色越深（V 越低）、饱和度越高。
    """
    v = hsv.get("v", 0.8)
    s = hsv.get("s", 0.4)
    score = (1.0 - v) * 0.6 + s * 0.4
    return max(0.0, min(1.0, score))


def calculate_drying_status(
    herb_code: str,
    color_info: Dict,
    uv_index: float,
    elapsed_hours: float,
) -> Dict:
    """
    根据颜色分析结果、紫外线指数和已晾晒时长，计算晾晒状态。

    返回字段：
        progress:        0~1 的整体干燥进度
        moisture:        估算的当前含水率 (0~1)
        remaining_hours: 预计还需晾晒小时数
        status:          "drying" / "done" / "overexposed"
        suggestion:      文字建议
    """
    profile = get_herb_profile(herb_code)
    target_moisture = profile["target_moisture"]
    suggested = profile["suggested_hours"]

    color_ratio = _color_to_drying_ratio(color_info["hsv"], color_info["rgb"])

    effective_uv = max(0.0, min(uv_index, 12.0)) / 12.0

    time_ratio = min(elapsed_hours / max(suggested, 1), 1.5)

    progress = 0.5 * color_ratio + 0.3 * effective_uv + 0.2 * min(time_ratio, 1.0)
    progress = max(0.0, min(progress, 1.0))

    moisture = max(0.05, min(0.6, 0.6 * (1.0 - progress)))

    if progress >= 0.95 and moisture <= target_moisture:
        status = "done"
        suggestion = "已达到目标含水率，建议收药入库。"
        remaining_hours = 0.0
    elif progress >= 1.0 and time_ratio > 1.2:
        status = "overexposed"
        suggestion = "晾晒过度，颜色过深，请立即收回。"
        remaining_hours = 0.0
    else:
        status = "drying"
        remaining_hours = max(
            0.0,
            (target_moisture - moisture) / max(target_moisture, 1e-6) * suggested * 0.8,
        )
        if effective_uv < 0.3:
            suggestion = f"紫外线较弱，建议继续晾晒约 {remaining_hours:.1f} 小时。"
        else:
            suggestion = f"晾晒进度良好，预计还需 {remaining_hours:.1f} 小时。"

    return {
        "progress": round(progress, 4),
        "moisture": round(moisture, 4),
        "remaining_hours": round(remaining_hours, 1),
        "status": status,
        "suggestion": suggestion,
        "profile": profile,
    }
