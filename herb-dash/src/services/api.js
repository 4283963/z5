const API_BASE = import.meta.env.VITE_API_BASE || '';

export async function fetchHerbs() {
  const res = await fetch(`${API_BASE}/api/herbs`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`获取药材列表失败 (${res.status})`);
  }
  return res.json();
}

export async function fetchHerb(id) {
  const res = await fetch(`${API_BASE}/api/herbs/${id}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`获取药材详情失败 (${res.status})`);
  }
  return res.json();
}

export async function getAlertStatus() {
  const res = await fetch(`${API_BASE}/api/alert/status`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`获取报警状态失败 (${res.status})`);
  }
  return res.json();
}

export async function triggerAlert(reason = '天气预报将有雨') {
  const res = await fetch(`${API_BASE}/api/alert/trigger`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    throw new Error(`触发报警失败 (${res.status})`);
  }
  return res.json();
}

export async function cancelAlert() {
  const res = await fetch(`${API_BASE}/api/alert/cancel`, {
    method: 'POST',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`取消报警失败 (${res.status})`);
  }
  return res.json();
}
