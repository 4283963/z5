from __future__ import annotations

import asyncio
import json
import threading
import time
import uuid
from typing import Dict, Optional, Set

import websockets
from websockets.server import WebSocketServerProtocol


class EmergencyAlertManager:
    """
    管理 WebSocket 连接和紧急收药报警广播。

    支持两种客户端：
      - "dashboard"  Web 管理端（可触发报警）
      - "mobile"     手机端（接收报警，播放警报声）
    """

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._clients: Dict[str, WebSocketServerProtocol] = {}
        self._client_types: Dict[str, str] = {}
        self._alert_active: bool = False
        self._alert_triggered_at: Optional[float] = None
        self._alert_reason: str = ""
        self._server_thread: Optional[threading.Thread] = None
        self._loop: Optional[asyncio.AbstractEventLoop] = None

    @property
    def alert_active(self) -> bool:
        with self._lock:
            return self._alert_active

    @property
    def alert_info(self) -> dict:
        with self._lock:
            return {
                "active": self._alert_active,
                "reason": self._alert_reason,
                "triggered_at": self._alert_triggered_at,
                "mobile_count": sum(
                    1 for t in self._client_types.values() if t == "mobile"
                ),
                "dashboard_count": sum(
                    1 for t in self._client_types.values() if t == "dashboard"
                ),
            }

    async def _register_client(self, ws: WebSocketServerProtocol, client_type: str) -> str:
        client_id = uuid.uuid4().hex[:12]
        with self._lock:
            self._clients[client_id] = ws
            self._client_types[client_id] = client_type
        return client_id

    async def _unregister_client(self, client_id: str) -> None:
        with self._lock:
            self._clients.pop(client_id, None)
            self._client_types.pop(client_id, None)

    async def _broadcast(self, message: dict, target_type: Optional[str] = None) -> None:
        payload = json.dumps(message, ensure_ascii=False)
        with self._lock:
            targets: Set[WebSocketServerProtocol] = set()
            for cid, ws in self._clients.items():
                if target_type is None or self._client_types.get(cid) == target_type:
                    targets.add(ws)

        for ws in targets:
            try:
                await ws.send(payload)
            except Exception:
                pass

    def trigger_alert(self, reason: str = "天气预报将有雨") -> dict:
        """由 Web 管理端调用，触发紧急收药报警。"""
        with self._lock:
            self._alert_active = True
            self._alert_triggered_at = time.time()
            self._alert_reason = reason

        if self._loop and self._loop.is_running():
            asyncio.run_coroutine_threadsafe(
                self._broadcast(
                    {
                        "type": "emergency_alert",
                        "active": True,
                        "reason": reason,
                        "timestamp": self._alert_triggered_at,
                    },
                    target_type="mobile",
                ),
                self._loop,
            )

        return self.alert_info

    def cancel_alert(self) -> dict:
        """由 Web 管理端调用，取消报警。"""
        with self._lock:
            self._alert_active = False
            self._alert_reason = ""
            self._alert_triggered_at = None

        if self._loop and self._loop.is_running():
            asyncio.run_coroutine_threadsafe(
                self._broadcast(
                    {
                        "type": "emergency_alert",
                        "active": False,
                        "reason": "",
                    },
                    target_type="mobile",
                ),
                self._loop,
            )

        return self.alert_info

    async def _handle_client(self, ws: WebSocketServerProtocol) -> None:
        client_type = "mobile"
        client_id = ""

        try:
            async for raw in ws:
                try:
                    msg = json.loads(raw)
                except json.JSONDecodeError:
                    continue

                msg_type = msg.get("type")

                if msg_type == "register":
                    client_type = msg.get("client_type", "mobile")
                    client_id = await self._register_client(ws, client_type)
                    await ws.send(
                        json.dumps(
                            {
                                "type": "registered",
                                "client_id": client_id,
                                "client_type": client_type,
                                "alert_active": self._alert_active,
                                "alert_reason": self._alert_reason,
                            },
                            ensure_ascii=False,
                        )
                    )

                elif msg_type == "ping":
                    await ws.send(json.dumps({"type": "pong", "ts": time.time()}))

        except websockets.exceptions.ConnectionClosed:
            pass
        finally:
            if client_id:
                await self._unregister_client(client_id)

    async def _run_server(self, host: str, port: int) -> None:
        self._loop = asyncio.get_running_loop()
        async with websockets.serve(self._handle_client, host, port):
            await asyncio.Future()

    def start(self, host: str = "0.0.0.0", port: int = 8765) -> None:
        """在后台线程启动 WebSocket 服务器。"""
        if self._server_thread and self._server_thread.is_alive():
            return

        def _runner():
            asyncio.run(self._run_server(host, port))

        self._server_thread = threading.Thread(
            target=_runner, daemon=True, name="ws-alert-server"
        )
        self._server_thread.start()


alert_manager = EmergencyAlertManager()
