import React from 'react';

const STATUS_LABEL = {
  drying: { text: '晾晒中', cls: 'status-drying' },
  done: { text: '已完成', cls: 'status-done' },
  overexposed: { text: '过度暴晒', cls: 'status-over' },
};

function formatTime(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return d.toLocaleString('zh-CN', { hour12: false });
  } catch {
    return iso;
  }
}

export default function HerbList({ herbs }) {
  if (!herbs || herbs.length === 0) {
    return (
      <div className="empty">
        <p>暂无晾晒记录，请先通过手机端上传药材照片。</p>
      </div>
    );
  }

  return (
    <div className="table-wrap">
      <table className="herb-table">
        <thead>
          <tr>
            <th>药材</th>
            <th>照片</th>
            <th>紫外线</th>
            <th>已晒时长</th>
            <th>干燥进度</th>
            <th>含水率</th>
            <th>状态</th>
            <th>建议</th>
            <th>更新时间</th>
          </tr>
        </thead>
        <tbody>
          {herbs.map((h) => {
            const st = STATUS_LABEL[h.drying?.status] || STATUS_LABEL.drying;
            const progress = ((h.drying?.progress || 0) * 100).toFixed(1);
            const moisture = ((h.drying?.moisture || 0) * 100).toFixed(1);
            return (
              <tr key={h.id}>
                <td className="herb-name">
                  <strong>{h.herb_name}</strong>
                  <span className="herb-code">{h.herb_code}</span>
                </td>
                <td>
                  {h.photo ? (
                    <img
                      src={`/api/uploads/${h.photo}`}
                      alt={h.herb_name}
                      className="thumb"
                      onError={(e) => (e.currentTarget.style.display = 'none')}
                    />
                  ) : (
                    <span className="no-photo">无</span>
                  )}
                </td>
                <td>{h.uv_index}</td>
                <td>{h.elapsed_hours} h</td>
                <td>
                  <div className="progress-cell">
                    <div className="progress-bar">
                      <div
                        className="progress-fill"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                    <span className="progress-text">{progress}%</span>
                  </div>
                </td>
                <td>{moisture}%</td>
                <td>
                  <span className={`status-badge ${st.cls}`}>{st.text}</span>
                </td>
                <td className="suggestion-cell">{h.drying?.suggestion || '-'}</td>
                <td className="time-cell">{formatTime(h.updated_at)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
