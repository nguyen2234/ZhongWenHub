import React, { useState, useEffect, useCallback } from 'react';
import { BarChart3 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../shared/components';
import { supportTicketService } from '../services/support-ticket.service';
import type { SupportAnalytics } from '../types/support-ticket.types';

export const SupportAnalyticsPage: React.FC = () => {
  const navigate = useNavigate();
  const [scope, setScope] = useState<'all' | 'me'>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [data, setData] = useState<SupportAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    try {
      const res = await supportTicketService.getAnalyticsAsync(scope, fromDate || undefined, toDate || undefined);
      setData(res);
      setError(null);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải thống kê hỗ trợ.');
    }
  }, [scope, fromDate, toDate]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadAnalytics();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadAnalytics]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <PageHeader title="Thống kê hỗ trợ & SLA" subtitle="Số liệu thời gian thực từ cơ sở dữ liệu SupportTicket" />

      {error && <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#b91c1c', fontSize: '13px' }}>{error}</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center' }}>
        <select value={scope} onChange={(e) => setScope(e.target.value as 'all' | 'me')} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}>
          <option value="all">Toàn bộ đội Support</option>
          <option value="me">Chỉ thống kê của tôi</option>
        </select>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }} />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }} />
      </div>

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
            {[
              { label: 'Tổng yêu cầu', value: String(data.totalTickets) },
              { label: 'Thời gian phản hồi TB', value: `${data.avgFirstResponseHours} giờ` },
              { label: 'Thời gian giải quyết TB', value: `${data.avgResolutionHours} giờ` },
              { label: 'Tỷ lệ mở lại', value: `${data.reopenRatePercent}%` },
              { label: 'Mức độ hài lòng', value: data.ratedCount > 0 ? `${data.satisfactionRatePercent}% (${data.ratedCount})` : 'Chưa có đánh giá' },
              { label: 'Sắp / Quá hạn SLA', value: `${data.dueSoonCount} / ${data.overdueCount}` },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => navigate('/management/support/tickets')}
                style={{
                  textAlign: 'left',
                  padding: '14px',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#ffffff',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>{item.label}</div>
                <div style={{ fontSize: '18px', fontWeight: 800, marginTop: '4px' }}>{item.value}</div>
              </button>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
            {[
              { title: 'Theo danh mục', items: data.byCategory },
              { title: 'Theo trạng thái', items: data.byStatus },
              { title: 'Theo mức ưu tiên', items: data.byPriority },
            ].map((group) => (
              <div key={group.title} style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
                <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <BarChart3 size={14} color="#0284c7" /> {group.title}
                </div>
                {group.items.length === 0 ? (
                  <div style={{ fontSize: '12px', color: '#64748b' }}>Chưa có dữ liệu.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {group.items.map((row) => (
                      <div key={row.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                        <span>{row.key}</span>
                        <strong>{row.count}</strong>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px' }}>
            <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '10px' }}>Xu hướng theo ngày</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
              {data.dailyTrend.map((d) => (
                <div key={d.date} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '4px' }}>
                  <span>{d.date}</span>
                  <span>Tạo mới: <strong>{d.createdCount}</strong> · Giải quyết: <strong>{d.resolvedCount}</strong></span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
