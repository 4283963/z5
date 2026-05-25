from __future__ import annotations

from flask import Flask
from flask_cors import CORS

from .api.routes import api_bp
from .config import MAX_CONTENT_LENGTH
from .services.alert_manager import alert_manager


def create_app() -> Flask:
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = MAX_CONTENT_LENGTH

    CORS(app, resources={r"/api/*": {"origins": "*"}})

    app.register_blueprint(api_bp)

    alert_manager.start(host="0.0.0.0", port=8765)

    return app
