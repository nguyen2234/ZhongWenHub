import React, { useEffect, useState, useCallback } from 'react';
import '../../student-account.css';
import { Crown, Check, Wallet, AlertCircle, Loader2, Sparkles, RefreshCw, XCircle } from 'lucide-react';
import {
  subscriptionService,
  createSubscriptionIdempotencyKey,
  type SubscriptionPlanDto,
  type UserSubscriptionSummaryDto,
} from '../services/subscription.service';
import { Button } from '../../../design-system';
import { useAuthContext } from '../../auth/context/AuthContext';
import { PaymentOrderDialog } from '../../payments/vietqr/PaymentOrderDialog';
import { vietQrPaymentService, type VietQrOrder } from '../../payments/vietqr/vietqr-payment.service';

function formatVnd(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
}

export const SubscriptionPage: React.FC = () => {
  const { isLoading: authLoading } = useAuthContext();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [summary, setSummary] = useState<UserSubscriptionSummaryDto | null>(null);
  const [durationMonths, setDurationMonths] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [confirmPlan, setConfirmPlan] = useState<SubscriptionPlanDto | null>(null);
  const [qrOrder, setQrOrder] = useState<VietQrOrder | null>(null);
  const [qrHistory, setQrHistory] = useState<VietQrOrder[]>([]);
  const [qrOpen, setQrOpen] = useState(false);
  const [topupAmount, setTopupAmount] = useState('100000');
  const [topupRequestId, setTopupRequestId] = useState(() => crypto.randomUUID());

  const createTopupOrder = async () => {
    const amount = Number(topupAmount);
    if (!Number.isInteger(amount) || amount < 10000 || amount > 100000000) {
      setError('Số tiền nạp phải từ 10.000 đến 100.000.000 đồng.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const order = await vietQrPaymentService.createOrder({ targetType: 'WALLET_TOPUP', targetId: topupRequestId, amountVnd: amount });
      setQrOrder(order);
      setQrOpen(true);
      setTopupRequestId(crypto.randomUUID());
    } catch (err) { setError(err instanceof Error ? err.message : 'Không tạo được lệnh nạp ví.'); }
    finally { setSubmitting(false); }
  };

  const showQrHistory = async () => {
    try {
      const result = await vietQrPaymentService.getMyOrders();
      setQrHistory(result.items);
      setQrOrder(null);
      setQrOpen(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không tải được lịch sử thanh toán.'); }
  };
  const createQrOrder = async (plan: SubscriptionPlanDto) => {
    setSubmitting(true);
    setError(null);
    try {
      const order = await vietQrPaymentService.createOrder({ targetType: 'VIP_PLAN', targetId: plan.code });
      setQrOrder(order);
      setQrOpen(true);
    } catch (err) { setError(err instanceof Error ? err.message : 'Không tạo được lệnh thanh toán.'); }
    finally { setSubmitting(false); }
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plansData, mySub] = await Promise.all([
        subscriptionService.getPlans(),
        subscriptionService.getMySubscription(),
      ]);
      setPlans(plansData);
      setSummary(mySub);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải thông tin gói VIP. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    void loadData();
  }, [authLoading, loadData]);

  const handleConfirmUpgrade = async () => {
    if (!confirmPlan || submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const idemKey = createSubscriptionIdempotencyKey('upgrade');
      const updated = await subscriptionService.upgrade(confirmPlan.code, durationMonths, idemKey);
      setSummary(updated);
      setSuccessMsg(`Đã kích hoạt gói ${confirmPlan.name} (${durationMonths} tháng) thành công bằng số dư ví.`);
      setConfirmPlan(null);
    } catch (err: any) {
      setError(err?.message || 'Thanh toán nâng cấp thất bại. Vui lòng kiểm tra số dư ví.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRenew = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const idemKey = createSubscriptionIdempotencyKey('renew');
      const updated = await subscriptionService.renew(durationMonths, idemKey);
      setSummary(updated);
      setSuccessMsg(`Đã gia hạn gói ${updated.effectivePlan} thêm ${durationMonths} tháng thành công.`);
    } catch (err: any) {
      setError(err?.message || 'Gia hạn gói thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const updated = await subscriptionService.cancel();
      setSummary(updated);
      setSuccessMsg('Đã tắt tự động gia hạn. Quyền lợi VIP vẫn được giữ đến hết chu kỳ hiện tại.');
    } catch (err: any) {
      setError(err?.message || 'Không thể hủy gói VIP.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="student-content-container" style={{ display: 'flex', justifyContent: 'center', padding: '64px 0' }}>
        <Loader2 size={28} className="animate-spin" style={{ color: 'var(--primary)' }} />
      </div>
    );
  }

  return (
    <div className="student-content-container" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* Header Banner */}
      <section
        style={{
          padding: '24px',
          borderRadius: '16px',
          backgroundColor: 'var(--surface)',
          border: '1.5px solid var(--border)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div
            style={{
              width: '48px',
              height: '48px',
              borderRadius: '14px',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Crown size={24} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '20px', fontWeight: 700, color: 'var(--foreground)' }}>
              Gói học VIP &amp; Quyền lợi
            </h1>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: 'var(--muted)' }}>
              Gói hiện tại: <strong>{summary?.effectivePlan || 'Free'}</strong>
              {summary?.endDate && summary.effectivePlan !== 'Free'
                ? ` · Hết hạn ${new Date(summary.endDate).toLocaleDateString('vi-VN')}`
                : ''}
              {summary?.cancelAtPeriodEnd ? ' (Đã hủy gia hạn, giữ quyền lợi đến cuối kỳ)' : ''}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 14px',
              borderRadius: '10px',
              backgroundColor: 'var(--background)',
              border: '1px solid var(--border)',
              fontSize: '13px',
              fontWeight: 600,
            }}
          >
            <Wallet size={16} style={{ color: 'var(--primary)' }} />
            <span>Số dư ví: {formatVnd(summary?.walletBalanceVnd ?? 0)}</span>
          </div>
          <label>Số tiền nạp (đ) <input type="number" min="10000" max="100000000" step="1000" value={topupAmount} onChange={event => setTopupAmount(event.target.value)} /></label>
          <Button variant="secondary" disabled={submitting} onClick={() => void createTopupOrder()}>Nạp ví VietQR</Button>
          <Button variant="secondary" onClick={() => void showQrHistory()}>Lịch sử VietQR</Button>

          {summary && summary.effectivePlan !== 'Free' && (
            <>
              <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={handleRenew} disabled={submitting}>
                Gia hạn
              </Button>
              {!summary.cancelAtPeriodEnd && (
                <Button variant="ghost" icon={<XCircle size={15} />} onClick={handleCancel} disabled={submitting}>
                  Hủy gia hạn
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      {error && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#FFF0F1',
            border: '1px solid #fed7da',
            color: '#c92a2a',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
          }}
        >
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '14px',
          }}
        >
          <Sparkles size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Duration selector */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>Chọn thời hạn thanh toán bằng ví:</span>
        {[1, 3, 6, 12].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setDurationMonths(m)}
            style={{
              padding: '6px 14px',
              borderRadius: '8px',
              border: durationMonths === m ? '1.5px solid var(--primary)' : '1px solid var(--border)',
              backgroundColor: durationMonths === m ? 'var(--primary-light)' : 'var(--surface)',
              color: durationMonths === m ? 'var(--primary)' : 'var(--foreground)',
              fontWeight: 600,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            {m} tháng
          </button>
        ))}
      </div>

      {/* Plan Comparison Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px' }}>
        {plans.map((plan) => {
          const isCurrent = summary?.effectivePlan === plan.code;
          const totalCost = plan.monthlyPriceVnd * durationMonths;
          return (
            <div
              key={plan.code}
              style={{
                padding: '22px',
                borderRadius: '16px',
                backgroundColor: 'var(--surface)',
                border: isCurrent ? '2px solid var(--primary)' : '1.5px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>{plan.name}</h3>
                  {isCurrent && (
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 8px',
                        borderRadius: '999px',
                        backgroundColor: 'var(--primary-light)',
                        color: 'var(--primary)',
                      }}
                    >
                      Đang sử dụng
                    </span>
                  )}
                </div>
                <p style={{ margin: '8px 0 14px 0', fontSize: '13px', color: 'var(--muted)' }}>{plan.description}</p>
                <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--foreground)' }}>
                  {plan.monthlyPriceVnd === 0 ? 'Miễn phí' : `${formatVnd(plan.monthlyPriceVnd)}/tháng`}
                </div>

                <ul style={{ listStyle: 'none', padding: 0, margin: '16px 0 0 0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  {plan.features.map((feat, idx) => (
                    <li key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', fontSize: '13px' }}>
                      <Check size={16} style={{ color: '#10b981', flexShrink: 0, marginTop: '2px' }} />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {plan.code !== 'Free' && (
                <>
                <Button
                  variant={isCurrent ? 'secondary' : 'primary'}
                  disabled={submitting}
                  onClick={() => setConfirmPlan(plan)}
                >
                  {isCurrent ? `Mua thêm (${formatVnd(totalCost)})` : `Nâng cấp (${formatVnd(totalCost)})`}
                </Button>
                <Button variant="secondary" disabled={submitting} onClick={() => void createQrOrder(plan)}>
                  Thanh toán VietQR · 1 tháng ({formatVnd(plan.monthlyPriceVnd)})
                </Button>
                </>
              )}
            </div>
          );
        })}
      </div>

      {qrOpen && <PaymentOrderDialog order={qrOrder} orders={qrHistory} showHistory={!qrOrder} onClose={() => setQrOpen(false)} onSelectOrder={setQrOrder} onMarkTransferred={async (id) => setQrOrder(await vietQrPaymentService.markTransferred(id))} onCancelOrder={async (id) => setQrOrder(await vietQrPaymentService.cancelOrder(id))} />}
      {/* Confirmation Modal */}
      {confirmPlan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1200,
            padding: '16px',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '440px',
              backgroundColor: 'var(--surface)',
              borderRadius: '16px',
              padding: '24px',
              border: '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '14px',
            }}
          >
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Xác nhận thanh toán bằng ví</h3>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>
              Bạn đang đăng ký gói <strong>{confirmPlan.name}</strong> thời hạn <strong>{durationMonths} tháng</strong>.
            </p>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--background)', fontSize: '13px' }}>
              <div>Chi phí: <strong>{formatVnd(confirmPlan.monthlyPriceVnd * durationMonths)}</strong></div>
              <div>Số dư ví hiện tại: <strong>{formatVnd(summary?.walletBalanceVnd ?? 0)}</strong></div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="ghost" onClick={() => setConfirmPlan(null)} disabled={submitting}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleConfirmUpgrade} disabled={submitting}>
                {submitting ? 'Đang xử lý...' : 'Xác nhận trừ ví'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SubscriptionPage;
