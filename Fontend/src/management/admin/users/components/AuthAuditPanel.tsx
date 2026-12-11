import React, { useState, useEffect, useCallback } from 'react';
import { ShieldCheck, ShieldX, RefreshCw, AlertCircle } from 'lucide-react';
import { adminUserService, type AuthAuditRecordItem } from '../services/user.service';

export interface AuthAuditPanelProps {
  userId?: string;
  title?: string;
  pageSize?: number;
}

export const AuthAuditPanel: React.FC<AuthAuditPanelProps> = ({
  userId,
  title = 'Nhật ký bảo mật & xác thực',
  pageSize = 15,
}) => {
  const [items, setItems] = useState<AuthAuditRecordItem[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [successFilter, setSuccessFilter] = useState<'ALL' | 'true' | 'false'>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAudit = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminUserService.fetchAuthAudit({
        userId,
        action: actionFilter.trim() || undefined,
        success: successFilter === 'ALL' ? undefined : successFilter === 'true',
        page,
        pageSize,
      });
      setItems(res.items);
      setTotalPages(Math.max(1, res.totalPages));
      setTotalItems(res.totalItems);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Không tải được nhật ký bảo mật.');
    } finally {
      setLoading(false);
    }
  }, [userId, actionFilter, successFilter, page, pageSize]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  return (
    <section
      className="a03-section"
      aria-label={title}
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid var(--border, #E8E2E4)',
        borderRadius: '14px',
        padding: '18px 20px',
        marginTop: '20px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '14px',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#292527' }}>{title}</h2>
          <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#777176' }}>
            {totalItems.toLocaleString('vi-VN')} sự kiện gần đây
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Lọc action (vd: LOGIN_SUCCESS)"
            aria-label="Lọc theo hành động"
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border, #E8E2E4)',
              fontSize: '12.5px',
              minWidth: '180px',
            }}
          />
          <select
            value={successFilter}
            onChange={(e) => {
              setSuccessFilter(e.target.value as 'ALL' | 'true' | 'false');
              setPage(1);
            }}
            aria-label="Lọc kết quả"
            style={{
              padding: '6px 10px',
              borderRadius: '8px',
              border: '1px solid var(--border, #E8E2E4)',
              fontSize: '12.5px',
              backgroundColor: '#ffffff',
            }}
          >
            <option value="ALL">Tất cả kết quả</option>
            <option value="true">Thành công</option>
            <option value="false">Thất bại</option>
          </select>
          <button
            type="button"
            onClick={() => void loadAudit()}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border, #E8E2E4)',
              backgroundColor: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={13} /> Làm mới
          </button>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '8px',
            backgroundColor: '#fef2f2',
            color: '#991b1b',
            fontSize: '13px',
          }}
        >
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <p style={{ margin: '8px 0', fontSize: '13px', color: '#777176' }}>Đang tải nhật ký xác thực...</p>
      ) : items.length === 0 ? (
        <p style={{ margin: '8px 0', fontSize: '13px', color: '#777176' }}>Chưa có bản ghi nhật ký phù hợp.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border, #E8E2E4)', textAlign: 'left', color: '#777176' }}>
                <th style={{ padding: '8px 10px' }}>Thời gian</th>
                <th style={{ padding: '8px 10px' }}>Hành động</th>
                {!userId && <th style={{ padding: '8px 10px' }}>Tài khoản</th>}
                <th style={{ padding: '8px 10px' }}>Kết quả</th>
                <th style={{ padding: '8px 10px' }}>IP</th>
                <th style={{ padding: '8px 10px' }}>Chi tiết</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} style={{ borderBottom: '1px solid #f3eff1' }}>
                  <td style={{ padding: '8px 10px', whiteSpace: 'nowrap', color: '#4b5563' }}>
                    {new Date(row.createdAt).toLocaleString('vi-VN')}
                  </td>
                  <td style={{ padding: '8px 10px', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
                    {row.action}
                  </td>
                  {!userId && (
                    <td style={{ padding: '8px 10px', color: '#292527' }}>
                      {row.username || row.userId || '—'}
                    </td>
                  )}
                  <td style={{ padding: '8px 10px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        backgroundColor: row.success ? '#ecfdf5' : '#fef2f2',
                        color: row.success ? '#047857' : '#b91c1c',
                      }}
                    >
                      {row.success ? <ShieldCheck size={12} /> : <ShieldX size={12} />}
                      {row.success ? 'Thành công' : 'Thất bại'}
                    </span>
                  </td>
                  <td style={{ padding: '8px 10px', fontFamily: 'var(--font-mono)', color: '#6b7280' }}>
                    {row.ipAddress || '—'}
                  </td>
                  <td style={{ padding: '8px 10px', color: '#4b5563' }}>{row.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px', marginTop: '12px' }}>
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border, #E8E2E4)',
              backgroundColor: '#ffffff',
              fontSize: '12px',
              cursor: page <= 1 ? 'not-allowed' : 'pointer',
            }}
          >
            Trước
          </button>
          <span style={{ fontSize: '12px', color: '#777176' }}>
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            style={{
              padding: '4px 10px',
              borderRadius: '6px',
              border: '1px solid var(--border, #E8E2E4)',
              backgroundColor: '#ffffff',
              fontSize: '12px',
              cursor: page >= totalPages ? 'not-allowed' : 'pointer',
            }}
          >
            Sau
          </button>
        </div>
      )}
    </section>
  );
};
