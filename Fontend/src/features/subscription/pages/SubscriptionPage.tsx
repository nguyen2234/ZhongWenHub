import React, { useEffect, useState, useCallback } from 'react';
import '../../student-account.css';
import { Crown, Check, Wallet, AlertCircle, Loader2, Sparkles, RefreshCw, XCircle } from 'lucide-react';
import {
  subscriptionService,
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
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [confirmPlan, setConfirmPlan] = useState<SubscriptionPlanDto | null>(null);
  const [purchaseMethod,setPurchaseMethod]=useState<'WALLET'|'QR'>('QR');
  const [paymentIdempotencyKey,setPaymentIdempotencyKey]=useState(()=>crypto.randomUUID());
  const [paymentOrder, setPaymentOrder] = useState<VietQrOrder | null>(null);
  const [paymentOrders, setPaymentOrders] = useState<VietQrOrder[]>([]);
  const [paymentHistoryOpen, setPaymentHistoryOpen] = useState(false);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null);
  const [paymentOrdersReady, setPaymentOrdersReady] = useState(false);
  const [topupAmount, setTopupAmount] = useState('100000');
  const [topupRequestId, setTopupRequestId] = useState(() => crypto.randomUUID());
  const submittingRef = React.useRef(false);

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
      setPaymentOrder(order);
      setPaymentOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
      setTopupRequestId(crypto.randomUUID());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được lệnh nạp ví.');
    } finally {
      setSubmitting(false);
    }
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
      try { setPaymentOrders((await vietQrPaymentService.getMyOrders()).items); setPaymentOrdersReady(true); } catch { setPaymentOrders([]); setPaymentOrdersReady(false); }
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
    if (!confirmPlan || submitting || submittingRef.current) return;
    if (!paymentOrdersReady) { setError('Chưa kiểm tra được các lệnh thanh toán hiện có. Tải lại trang trước khi tạo đơn mới.'); return; }
    const openOrder = paymentOrders.find((item) => item.targetType === 'VIP_PLAN' && item.targetId.toLowerCase() === confirmPlan.code.toLowerCase() && ['PENDING', 'AWAITING_VERIFICATION'].includes(item.status));
    if (openOrder) { setPaymentOrder(openOrder); setConfirmPlan(null); return; }
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const order = await vietQrPaymentService.createOrder({ targetType: 'VIP_PLAN', targetId: confirmPlan.code, paymentMethod: purchaseMethod, idempotencyKey:paymentIdempotencyKey, durationMonths });
      setPaymentOrder(order);
      setPaymentOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
      setConfirmPlan(null); setPaymentIdempotencyKey(crypto.randomUUID()); if(order.status==='CONFIRMED'){const fresh=await subscriptionService.getMySubscription();setSummary(fresh);setSuccessMsg('Thanh toán thành công; quyền lợi VIP đã được kích hoạt.');}
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo lệnh thanh toán VietQR.');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleRenew = async () => {
    if (submitting || !summary || !paymentOrdersReady) return;
    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const order = await vietQrPaymentService.createOrder({ targetType: 'VIP_PLAN', targetId: summary.effectivePlan, paymentMethod: purchaseMethod, idempotencyKey: paymentIdempotencyKey, durationMonths });
      setPaymentOrder(order);
      setPaymentOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
      setPaymentIdempotencyKey(crypto.randomUUID());
      if (order.status === 'CONFIRMED') {
        setSummary(await subscriptionService.getMySubscription());
        setSuccessMsg(`Đã gia hạn gói ${summary.effectivePlan} thêm ${durationMonths} tháng.`);
      }
    } catch (err: any) {
      setError(err?.message || 'Không thể tạo yêu cầu gia hạn.');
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
      setSuccessMsg(`Đã hủy đăng ký gói. Bạn vẫn sử dụng quyền lợi VIP đến hết ${updated.endDate ? new Date(updated.endDate).toLocaleDateString('vi-VN') : 'chu kỳ hiện tại'}.`);
      setCancelDialogOpen(false);
    } catch (err: any) {
      setError(err?.message || 'Không thể hủy gói VIP.');
    } finally {
      setSubmitting(false);
    }
  };


  const refreshPaymentOrder = useCallback(async(id:string)=>{try{const updated=await vietQrPaymentService.getMyOrder(id);setPaymentOrder(updated);setPaymentOrders(previous=>previous.map(item=>item.id===id?updated:item));if(updated.status==='CONFIRMED'){const current=await subscriptionService.getMySubscription();setSummary(current);}}catch{}},[]);

  const handleCancelOrder = async (id: string) => {
    const updated = await vietQrPaymentService.cancelOrder(id);
    setPaymentOrder(updated);
    setPaymentOrders((previous) => previous.map((item) => item.id === updated.id ? updated : item));
  };

  const openPaymentHistory = async () => {
    setPaymentHistoryOpen(true);
    setPaymentHistoryLoading(true); setPaymentHistoryError(null);
    try { setPaymentOrders((await vietQrPaymentService.getMyOrders()).items); setPaymentOrdersReady(true); } catch (err) { setPaymentHistoryError(err instanceof Error ? err.message : 'Không thể tải lịch sử thanh toán.'); }
    finally { setPaymentHistoryLoading(false); }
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
              {summary?.cancelAtPeriodEnd ? ' (Đã hủy đăng ký, giữ quyền lợi đến cuối kỳ)' : ''}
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

          {summary && summary.effectivePlan !== 'Free' && (
            <>
              <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={handleRenew} disabled={submitting}>
                Gia hạn
              </Button>
              {!summary.cancelAtPeriodEnd && (
              <Button variant="ghost" icon={<XCircle size={15} />} onClick={() => { setError(null); setCancelDialogOpen(true); }} disabled={submitting}>
                  Hủy đăng ký gói
                </Button>
              )}
            </>
          )}
        </div>
      </section>

      <div style={{ display: 'flex', justifyContent: 'flex-end' }}><Button variant="secondary" onClick={() => void openPaymentHistory()}>Lịch sử thanh toán</Button></div>

      {error && !cancelDialogOpen && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: 'var(--primary-light)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger)',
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
        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--muted)' }}>Thời hạn mua hoặc gia hạn:</span>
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
      <label>Thanh toán khi mua hoặc gia hạn<select value={purchaseMethod} onChange={event => setPurchaseMethod(event.target.value as 'WALLET' | 'QR')}><option value="WALLET">Ví ZhongWenHub</option><option value="QR">QR chuyển khoản SePay</option></select></label>

      {/* Plan Comparison Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '18px' }}>
        {plans.map((plan) => {
          const isCurrent = summary?.effectivePlan === plan.code;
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
                <Button
                  variant={isCurrent ? 'secondary' : 'primary'}
                  disabled={submitting}
                  onClick={() => setConfirmPlan(plan)}
                >
                  Thanh toán VietQR ({formatVnd(plan.monthlyPriceVnd)})
                </Button>
              )}
            </div>
          );
        })}
      </div>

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
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700 }}>Thanh toán gói VIP</h3>
            <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted)' }}>
              Chọn ví hoặc QR SePay cho gói <strong>{confirmPlan.name}</strong>. Quyền lợi được kích hoạt sau khi thanh toán thành công.
            </p>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: 'var(--background)', fontSize: '13px' }}>
              <div>Số tiền: <strong>{formatVnd(confirmPlan.monthlyPriceVnd * durationMonths)}</strong></div><div>Thời hạn: {durationMonths} tháng</div><label>Hình thức thanh toán<select value={purchaseMethod} onChange={e=>setPurchaseMethod(e.target.value as 'WALLET'|'QR')}><option value="WALLET">Ví ZhongWenHub</option><option value="QR">QR chuyển khoản SePay</option></select></label>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <Button variant="ghost" onClick={() => setConfirmPlan(null)} disabled={submitting}>
                Hủy
              </Button>
              <Button variant="primary" onClick={handleConfirmUpgrade} disabled={submitting}>
                {submitting ? 'Đang xử lý…' : purchaseMethod==='WALLET' ? 'Thanh toán bằng ví' : 'Tạo QR thanh toán'}
              </Button>
            </div>
          </div>
        </div>
      )}
      {cancelDialogOpen && summary && (
        <div className="subscription-cancel-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !submitting) setCancelDialogOpen(false); }}>
          <section className="subscription-cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="subscription-cancel-title">
            <span className="subscription-cancel-icon"><XCircle size={22}/></span>
            <h2 id="subscription-cancel-title">Hủy đăng ký gói {summary.effectivePlan}?</h2>
            <p>Gói sẽ không tự gia hạn kỳ tiếp theo. Bạn vẫn dùng đầy đủ quyền lợi đến hết ngày <strong>{summary.endDate ? new Date(summary.endDate).toLocaleDateString('vi-VN') : 'kỳ hiện tại'}</strong>.</p>
            {error && <p className="subscription-cancel-error" role="alert">{error}</p>}
            <footer><Button variant="ghost" onClick={() => setCancelDialogOpen(false)} disabled={submitting}>Tiếp tục sử dụng</Button><Button variant="primary" onClick={handleCancel} disabled={submitting}>{submitting ? 'Đang hủy…' : 'Xác nhận hủy đăng ký'}</Button></footer>
          </section>
        </div>
      )}
      <PaymentOrderDialog order={paymentOrder} orders={paymentHistoryOpen ? paymentOrders : []} showHistory={paymentHistoryOpen} loading={paymentHistoryLoading} error={paymentHistoryError} onClose={() => { setPaymentOrder(null); setPaymentHistoryOpen(false); }} onRefreshOrder={refreshPaymentOrder} onCancelOrder={handleCancelOrder} onSelectOrder={(order) => { setPaymentHistoryOpen(false); setPaymentOrder(order); }} />
    </div>
  );
};

export default SubscriptionPage;
