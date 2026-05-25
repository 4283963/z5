import React, { useEffect, useState, useCallback, useRef } from 'react';
import HerbList from './components/HerbList.jsx';
import { fetchHerbs, getAlertStatus, triggerAlert, cancelAlert } from './services/api.js';

export default function App() {
  const [herbs, setHerbs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [lastRefresh, setLastRefresh] = useState(null);
  const [alertActive, setAlertActive] = useState(false);
  const [alertReason, setAlertReason] = useState('');
  const [alertMobileCount, setAlertMobileCount] = useState(0);
  const [alertLoading, setAlertLoading] = useState(false);
  const [showAlertReasonInput, setShowAlertReasonInput] = useState(false);
  const [customReason, setCustomReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchHerbs();
      setHerbs(res.data || []);
      setLastRefresh(new Date());
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAlertStatus = useCallback(async () => {
    try {
      const res = await getAlertStatus();
      const info = res.data || {};
      setAlertActive(!!info.active);
      setAlertReason(info.reason || '');
      setAlertMobileCount(info.mobile_count || 0);
    } catch {
    }
  }, []);

  useEffect(() => {
    loadData();
    loadAlertStatus();
    const timer = setInterval(loadData, 15000);
    const alertTimer = setInterval(loadAlertStatus, 5000);
    return () => {
      clearInterval(timer);
      clearInterval(alertTimer);
    };
  }, [loadData, loadAlertStatus]);

  const handleTriggerAlert = async () => {
    setAlertLoading(true);
    try {
      const reason = customReason.trim() || '天气预报将有雨';
      const res = await triggerAlert(reason);
      const info = res.data || {};
      setAlertActive(true);
      setAlertReason(info.reason || reason);
      setAlertMobileCount(info.mobile_count || 0);
      setShowAlertReasonInput(false);
      setCustomReason('');
    } catch (err) {
      alert('触发报警失败：' + err.message);
    } finally {
      setAlertLoading(false);
    }
  };

  const handleCancelAlert = async () => {
    setAlertLoading(true);
    try {
      await cancelAlert();
      setAlertActive(false);
      setAlertReason('');
    } catch (err) {
      alert('取消报警失败：' + err.message);
    } finally {
      setAlertLoading(false);
    }
  };

  const stats = {
    total: herbs.length,
    drying: herbs.filter((h) => h.drying?.status === 'drying').length,
    done: herbs.filter((h) => h.drying?.status === 'done').length,
    over: herbs.filter((h) => h.drying?.status === 'overexposed').length,
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-left">
          <h1>🌿 药材晾晒管理系统</h1>
          <p className="subtitle">实时监控药材晾晒进度 · 智能分析干燥状态</p>
        </div>
        <div className="header-right">
          <button className="refresh-btn" onClick={loadData} disabled={loading}>
            {loading ? '刷新中…' : '🔄 手动刷新'}
          </button>
          {lastRefresh && (
            <span className="last-refresh">
              {lastRefresh.toLocaleTimeString('zh-CN', { hour12: false })}
            </span>
          )}
        </div>
      </header>

      <section className={`alert-panel ${alertActive ? 'alert-active' : ''}`}>
        <div className="alert-left">
          <div className="alert-icon">{alertActive ? '🚨' : '🌦️'}</div>
          <div className="alert-info">
            <div className="alert-title">
              {alertActive ? '紧急收药报警已启动' : '紧急收药报警（一键通知）'}
            </div>
            <div className="alert-desc">
              {alertActive
                ? `当前报警原因：${alertReason || '天气预报将有雨'}`
                : '天气突变时，一键通知所有晾晒场伙计立即收药'}
            </div>
            {alertActive && (
              <div className="alert-mobile-info">
                已通知 <strong>{alertMobileCount}</strong> 台手机
              </div>
            )}
          </div>
        </div>
        <div className="alert-right">
          {!alertActive ? (
            <>
              <button
                className="alert-trigger-btn"
                onClick={() => setShowAlertReasonInput(!showAlertReasonInput)}
                disabled={alertLoading}
              >
                🚨 触发紧急收药
              </button>
            </>
          ) : (
            <button
              className="alert-cancel-btn"
              onClick={handleCancelAlert}
              disabled={alertLoading}
            >
              ✅ 解除报警
            </button>
          )}
        </div>
      </section>

      {showAlertReasonInput && !alertActive && (
        <div className="alert-reason-panel">
          <div className="alert-reason-row">
            <button
              className="alert-reason-chip"
              onClick={() => {
                setCustomReason('天气预报将有雨');
                handleTriggerAlert();
              }}
            >
              🌧️ 天气预报将有雨
            </button>
            <button
              className="alert-reason-chip"
              onClick={() => {
                setCustomReason('突然下雨');
                handleTriggerAlert();
              }}
            >
              ⛈️ 突然下雨
            </button>
            <button
              className="alert-reason-chip"
              onClick={() => {
                setCustomReason('暴雨预警');
                handleTriggerAlert();
              }}
            >
              🌊 暴雨预警
            </button>
            <button
              className="alert-reason-chip"
              onClick={() => {
                setCustomReason('其他紧急情况');
                handleTriggerAlert();
              }}
            >
              ⚠️ 其他紧急情况
            </button>
          </div>
        </div>
      )}

      {alertActive && (
        <div className="alert-banner-flashing">
          <span className="alert-banner-icon">🚨</span>
          <span className="alert-banner-text">
            紧急收药报警进行中 — {alertReason || '天气预报将有雨'} — 所有伙计立即收药！
          </span>
          <span className="alert-banner-icon">🚨</span>
        </div>
      )}

      <section className="stats">
        <div className="stat-card stat-total">
          <div className="stat-num">{stats.total}</div>
          <div className="stat-label">总记录</div>
        </div>
        <div className="stat-card stat-drying">
          <div className="stat-num">{stats.drying}</div>
          <div className="stat-label">晾晒中</div>
        </div>
        <div className="stat-card stat-done">
          <div className="stat-num">{stats.done}</div>
          <div className="stat-label">已完成</div>
        </div>
        <div className="stat-card stat-over">
          <div className="stat-num">{stats.over}</div>
          <div className="stat-label">过度暴晒</div>
        </div>
      </section>

      <main className="main">
        {error && <div className="error-banner">⚠️ {error}</div>}
        {loading && herbs.length === 0 ? (
          <div className="loading">加载中…</div>
        ) : (
          <HerbList herbs={herbs} />
        )}
      </main>

      <footer className="footer">
        <p>自动每 15 秒刷新 · herb-ai 后端服务</p>
      </footer>
    </div>
  );
}
