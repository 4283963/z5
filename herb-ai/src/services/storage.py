from __future__ import annotations

import threading
import uuid
from datetime import datetime, timezone
from typing import Dict, List, Optional


class HerbStore:
    """线程安全的内存存储，用于保存药材晾晒记录。"""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._records: Dict[str, dict] = {}

    def create(self, data: dict) -> dict:
        record_id = uuid.uuid4().hex[:12]
        now = datetime.now(timezone.utc).isoformat()
        record = {
            "id": record_id,
            "created_at": now,
            "updated_at": now,
            **data,
        }
        with self._lock:
            self._records[record_id] = record
        return record

    def update(self, record_id: str, patch: dict) -> Optional[dict]:
        with self._lock:
            rec = self._records.get(record_id)
            if rec is None:
                return None
            rec.update(patch)
            rec["updated_at"] = datetime.now(timezone.utc).isoformat()
            return rec

    def get(self, record_id: str) -> Optional[dict]:
        with self._lock:
            return self._records.get(record_id)

    def list_all(self) -> List[dict]:
        with self._lock:
            return sorted(
                self._records.values(),
                key=lambda r: r.get("created_at", ""),
                reverse=True,
            )

    def delete(self, record_id: str) -> bool:
        with self._lock:
            return self._records.pop(record_id, None) is not None


store = HerbStore()
