from __future__ import annotations

import os
import uuid
from typing import Tuple

from flask import Blueprint, current_app, jsonify, request, send_from_directory

from ..config import ALLOWED_EXTENSIONS, UPLOAD_FOLDER, get_herb_profile
from ..services.alert_manager import alert_manager
from ..services.color_analyzer import analyze_image_color
from ..services.drying_engine import calculate_drying_status
from ..services.storage import store

api_bp = Blueprint("api", __name__, url_prefix="/api")


def _allowed_file(filename: str) -> bool:
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def _save_upload(file_storage) -> Tuple[str, str]:
    filename = file_storage.filename or "upload.jpg"
    ext = filename.rsplit(".", 1)[1].lower() if "." in filename else "jpg"
    safe_name = f"{uuid.uuid4().hex}.{ext}"
    path = os.path.join(UPLOAD_FOLDER, safe_name)
    file_storage.save(path)
    return path, safe_name


@api_bp.route("/herbs", methods=["GET"])
def list_herbs():
    return jsonify({"data": store.list_all()})


@api_bp.route("/herbs/<record_id>", methods=["GET"])
def get_herb(record_id: str):
    rec = store.get(record_id)
    if rec is None:
        return jsonify({"error": "not_found"}), 404
    return jsonify({"data": rec})


@api_bp.route("/analyze", methods=["POST"])
def analyze():
    if "photo" not in request.files:
        return jsonify({"error": "missing_photo"}), 400

    file = request.files["photo"]
    if not file or file.filename == "":
        return jsonify({"error": "empty_file"}), 400

    if not _allowed_file(file.filename):
        return jsonify({"error": "unsupported_format"}), 400

    herb_code = request.form.get("herb_code", "default")
    uv_index = float(request.form.get("uv_index", 5.0))
    elapsed_hours = float(request.form.get("elapsed_hours", 0.0))
    note = request.form.get("note", "")

    image_path, stored_name = _save_upload(file)

    try:
        color_info = analyze_image_color(image_path)
    except Exception as exc:
        current_app.logger.exception("color_analysis_failed")
        return jsonify({"error": "analysis_failed", "detail": str(exc)}), 500

    drying = calculate_drying_status(
        herb_code=herb_code,
        color_info=color_info,
        uv_index=uv_index,
        elapsed_hours=elapsed_hours,
    )

    profile = get_herb_profile(herb_code)
    record = store.create(
        {
            "herb_code": herb_code,
            "herb_name": profile["name"],
            "photo": stored_name,
            "uv_index": uv_index,
            "elapsed_hours": elapsed_hours,
            "note": note,
            "color": color_info,
            "drying": drying,
        }
    )

    return jsonify({"data": record}), 201


@api_bp.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


@api_bp.route("/uploads/<path:filename>", methods=["GET"])
def serve_upload(filename: str):
    safe_name = os.path.basename(filename)
    return send_from_directory(UPLOAD_FOLDER, safe_name)


@api_bp.route("/alert/status", methods=["GET"])
def alert_status():
    return jsonify({"data": alert_manager.alert_info})


@api_bp.route("/alert/trigger", methods=["POST"])
def trigger_alert():
    payload = request.get_json(silent=True) or {}
    reason = payload.get("reason", "天气预报将有雨")
    info = alert_manager.trigger_alert(reason=reason)
    return jsonify({"data": info}), 200


@api_bp.route("/alert/cancel", methods=["POST"])
def cancel_alert():
    info = alert_manager.cancel_alert()
    return jsonify({"data": info}), 200
