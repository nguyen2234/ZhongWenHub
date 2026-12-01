import React, { useEffect, useState, useCallback } from 'react';
import { Crown, Save, Loader2, AlertCircle, CheckCircle2, Users, ShieldCheck } from 'lucide-react';
import {
  subscriptionService,
  type AdminSubscriberItemDto,
  type SubscriptionPlanDto,
} from '../../../../features/subscription/services/subscription.service';

const ENTITLEMENT_FEATURES: { key: string; label: string }[] = [
  { key: 'flashcard', label: 'Flashcard' },
  { key: 'saved_vocabulary', label: 'Từ vựng đã lưu' },
  { key: 'grammar', label: 'Ngữ pháp' },
  { key: 'video_learning', label: 'Học qua video' },
  { key: 'basic_exercises', label: 'Bài tập cơ bản' },
  { key: 'ai_personalized_exercises', label: 'Bài tập AI cá nhân hóa' },
  { key: 'ai_conversation', label: 'Hội thoại AI' },
  { key: 'ai_tutor', label: 'AI Tutor' },
  { key: 'ai_error_analysis', label: 'Phân tích lỗi sai' },
];

export const AdminVipPlansView: React.FC = () => {
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [subscribers, setSubscribers] = useState<AdminSubscriberItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plansData, subsData] = await Promise.all([
        subscriptionService.getAdminPlans(),
        subscriptionService.getAdminSubscribers().catch(() => [] as AdminSubscriberItemDto[]),
      ]);
      setPlans(plansData);
      setSubscribers(subsData);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải cấu hình 3 gói VIP.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlans();
  }, [loadPlans]);

  const updateLocalPlan = (code: string, patch: Partial<SubscriptionPlanDto>) => {
    setPlans((prev) => prev.map((p) => (p.code === code ? { ...p, ...patch } : p)));
  };

  const toggleFeatureEntitlement = (code: string, featureKey: string, enabled: boolean) => {
    setPlans((prev) =>
      prev.map((p) => {
        if (p.code !== code) return p;
        return {
          ...p,
          featureEntitlements: {
            ...(p.featureEntitlements || {}),
            [featureKey]: enabled,
          },
        };
      })
    );
  };

  const handleSave = async (plan: SubscriptionPlanDto) => {
    setSavingCode(plan.code);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await subscriptionService.updateAdminPlan(plan.code, {
        name: plan.name,
        description: plan.description,
        monthlyPriceVnd: plan.monthlyPriceVnd,
        defaultDurationMonths: plan.defaultDurationMonths ?? 1,
        isActive: plan.isActive ?? true,
        aiTutorDailyLimit: plan.aiTutorDailyLimit,
        mockExamMonthlyLimit: plan.mockExamMonthlyLimit,
        hasAdvancedAiPath: plan.hasAdvancedAiPath,
        hasPriorityAiGrading: plan.hasPriorityAiGrading,
        isAdFree: plan.isAdFree,
        features: plan.features,
        featureEntitlements: plan.featureEntitlements,
      });
      setPlans((prev) => prev.map((p) => (p.code === updated.code ? updated : p)));
      setSuccessMsg(`Đã lưu cấu hình gói ${updated.name} (${updated.code}).`);
    } catch (err: any) {
      setError(err?.message || `Không thể cập nhật gói ${plan.code}.`);
    } finally {
      setSavingCode(null);
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
        <Loader2 size={24} className="animate-spin" />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#FFF0F1', border: '1px solid #fed7da', color: '#c92a2a', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#065f46', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* 3 Plan Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '16px' }}>
        {plans.map((plan) => {
          const isFree = plan.code === 'Free';
          return (
            <div key={plan.code} style={{ padding: '20px', borderRadius: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Crown size={18} style={{ color: 'var(--primary)' }} />
                  <strong style={{ fontSize: '16px' }}>Gói {plan.code}</strong>
                </div>
                {!isFree && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={plan.isActive ?? true}
                      onChange={(e) => updateLocalPlan(plan.code, { isActive: e.target.checked })}
                    />
                    Mở bán
                  </label>
                )}
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                Tên hiển thị
                <input
                  type="text"
                  value={plan.name}
                  onChange={(e) => updateLocalPlan(plan.code, { name: e.target.value })}
                  style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                Mô tả
                <textarea
                  rows={2}
                  value={plan.description}
                  onChange={(e) => updateLocalPlan(plan.code, { description: e.target.value })}
                  style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                />
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Giá/tháng (VND)
                  <input
                    type="number"
                    min={0}
                    disabled={isFree}
                    value={plan.monthlyPriceVnd}
                    onChange={(e) => updateLocalPlan(plan.code, { monthlyPriceVnd: Number(e.target.value) || 0 })}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Thời hạn mặc định (tháng)
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={plan.defaultDurationMonths ?? 1}
                    onChange={(e) => updateLocalPlan(plan.code, { defaultDurationMonths: Number(e.target.value) || 1 })}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  AI Tutor/ngày (-1 = ∞)
                  <input
                    type="number"
                    min={-1}
                    value={plan.aiTutorDailyLimit}
                    onChange={(e) => updateLocalPlan(plan.code, { aiTutorDailyLimit: Number(e.target.value) })}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Đề thi/tháng (-1 = ∞)
                  <input
                    type="number"
                    min={-1}
                    value={plan.mockExamMonthlyLimit}
                    onChange={(e) => updateLocalPlan(plan.code, { mockExamMonthlyLimit: Number(e.target.value) })}
                    style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid var(--border)' }}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="checkbox"
                    checked={plan.hasAdvancedAiPath}
                    onChange={(e) => updateLocalPlan(plan.code, { hasAdvancedAiPath: e.target.checked })}
                  />
                  Lộ trình AI nâng cao
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="checkbox"
                    checked={plan.hasPriorityAiGrading}
                    onChange={(e) => updateLocalPlan(plan.code, { hasPriorityAiGrading: e.target.checked })}
                  />
                  Chấm bài AI ưu tiên
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <input
                    type="checkbox"
                    checked={plan.isAdFree}
                    onChange={(e) => updateLocalPlan(plan.code, { isAdFree: e.target.checked })}
                  />
                  Không quảng cáo
                </label>
              </div>

              <button
                type="button"
                disabled={savingCode === plan.code}
                onClick={() => void handleSave(plan)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: 'var(--primary)',
                  color: '#ffffff',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Save size={15} />
                <span>{savingCode === plan.code ? 'Đang lưu...' : `Lưu gói ${plan.code}`}</span>
              </button>
            </div>
          );
        })}
      </div>

      {/* Feature Entitlement Matrix */}
      <section
        aria-label="Ma trận quyền tính năng theo gói VIP"
        style={{ padding: '20px', borderRadius: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <ShieldCheck size={18} />
          <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700 }}>Ma trận quyền tính năng (Feature Entitlement Matrix)</h3>
        </div>
        <p style={{ margin: '0 0 12px', fontSize: '12.5px', color: 'var(--muted)' }}>
          Cấu hình quyền truy cập từng tính năng thực tế trên hệ thống. Bấm &quot;Lưu gói&quot; ở thẻ tương ứng để áp dụng xuống Backend.
        </p>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '8px 10px' }}>Tính năng</th>
                {plans.map((p) => (
                  <th key={p.code} style={{ padding: '8px 10px', textAlign: 'center' }}>{p.name} ({p.code})</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ENTITLEMENT_FEATURES.map((feat) => (
                <tr key={feat.key} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 10px', fontWeight: 600 }}>{feat.label}</td>
                  {plans.map((p) => {
                    const checked = p.featureEntitlements?.[feat.key] ?? true;
                    return (
                      <td key={p.code} style={{ padding: '8px 10px', textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          aria-label={`${feat.label} - ${p.code}`}
                          checked={checked}
                          onChange={(e) => toggleFeatureEntitlement(p.code, feat.key, e.target.checked)}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Subscribers & History */}
      <section
        aria-label="Danh sách người đăng ký VIP"
        style={{ padding: '20px', borderRadius: '14px', backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <Users size={18} />
          <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700 }}>Người dùng đang sử dụng / lịch sử gói VIP ({subscribers.length})</h3>
        </div>
        {subscribers.length === 0 ? (
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted)' }}>Chưa có dữ liệu đăng ký gói VIP.</p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', textAlign: 'left' }}>
                  <th style={{ padding: '8px 10px' }}>Người dùng</th>
                  <th style={{ padding: '8px 10px' }}>Email</th>
                  <th style={{ padding: '8px 10px' }}>Gói</th>
                  <th style={{ padding: '8px 10px' }}>Bắt đầu</th>
                  <th style={{ padding: '8px 10px' }}>Hết hạn</th>
                  <th style={{ padding: '8px 10px' }}>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {subscribers.map((s) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 10px', fontWeight: 600 }}>{s.userName}</td>
                    <td style={{ padding: '8px 10px', color: 'var(--muted)' }}>{s.userEmail}</td>
                    <td style={{ padding: '8px 10px', fontWeight: 700 }}>{s.plan}</td>
                    <td style={{ padding: '8px 10px' }}>{new Date(s.startDate).toLocaleDateString('vi-VN')}</td>
                    <td style={{ padding: '8px 10px' }}>{s.endDate ? new Date(s.endDate).toLocaleDateString('vi-VN') : 'Không giới hạn'}</td>
                    <td style={{ padding: '8px 10px' }}>{s.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
