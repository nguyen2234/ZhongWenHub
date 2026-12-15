import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Check, Clock3, Crown, History, Loader2, Sparkles, Wallet, X, Zap } from 'lucide-react';
import { useAuthContext } from '../../auth/context/AuthContext';
import { PaymentOrderDialog } from '../../payments/vietqr/PaymentOrderDialog';
import { vietQrPaymentService, type VietQrOrder } from '../../payments/vietqr/vietqr-payment.service';
import { Button } from '../../../design-system';
import { subscriptionService, type SubscriptionPlanDto, type UserSubscriptionSummaryDto } from '../services/subscription.service';
import '../../student-account.css';
import './subscription-page.css';

const periods = [1, 3, 6, 12];
const minimumTopup = 10000;
const formatVnd = (amount: number) => `${new Intl.NumberFormat('vi-VN').format(amount)} đ`;
const planIcon = (code: string) => code.toLowerCase() === 'free' ? <BookOpen size={20} /> : code.toLowerCase().includes('premium') ? <Crown size={20} /> : <Zap size={20} />;

type CheckoutModal =
  | { kind: 'shortfall'; plan: SubscriptionPlanDto; amount: number; balance: number; shortfall: number; months: number }
  | { kind: 'confirm'; plan: SubscriptionPlanDto; amount: number; balance: number; months: number }
  | { kind: 'success'; plan: SubscriptionPlanDto; amount: number; months: number }
  | null;

export const SubscriptionPage: React.FC = () => {
  const navigate = useNavigate();
  const { isLoading: authLoading } = useAuthContext();
  const [plans, setPlans] = useState<SubscriptionPlanDto[]>([]);
  const [summary, setSummary] = useState<UserSubscriptionSummaryDto | null>(null);
  const [durationMonths, setDurationMonths] = useState(1);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [checkout, setCheckout] = useState<CheckoutModal>(null);
  const [paymentIdempotencyKey, setPaymentIdempotencyKey] = useState(() => crypto.randomUUID());
  const [paymentOrder, setPaymentOrder] = useState<VietQrOrder | null>(null);
  const [paymentOrders, setPaymentOrders] = useState<VietQrOrder[]>([]);
  const [paymentHistoryOpen, setPaymentHistoryOpen] = useState(false);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null);
  const [paymentOrdersReady, setPaymentOrdersReady] = useState(false);
  const submittingRef = useRef(false);
  const modalRef = useRef<HTMLElement | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plansData, mySub] = await Promise.all([subscriptionService.getPlans(), subscriptionService.getMySubscription()]);
      setPlans(plansData);
      setSummary(mySub);
      try { setPaymentOrders((await vietQrPaymentService.getMyOrders()).items); setPaymentOrdersReady(true); }
      catch { setPaymentOrders([]); setPaymentOrdersReady(false); }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể tải thông tin gói VIP. Vui lòng thử lại.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { if (!authLoading) void loadData(); }, [authLoading, loadData]);

  const closeCheckout = () => setCheckout(null);
  useEffect(() => {
    if (!checkout && !cancelDialogOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = modalRef.current;
    const focusable = () => dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? [];
    window.setTimeout(() => focusable()[0]?.focus(), 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submittingRef.current) { setCheckout(null); setCancelDialogOpen(false); }
      if (event.key === 'Tab' && dialog) {
        const items = Array.from(focusable());
        if (!items.length) return;
        if (event.shiftKey && document.activeElement === items[0]) { event.preventDefault(); items[items.length - 1].focus(); }
        else if (!event.shiftKey && document.activeElement === items[items.length - 1]) { event.preventDefault(); items[0].focus(); }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => { window.removeEventListener('keydown', onKeyDown); previous?.focus(); };
  }, [checkout, cancelDialogOpen]);

  const openCheckout = async (plan: SubscriptionPlanDto) => {
    if (plan.monthlyPriceVnd <= 0 || submittingRef.current) return;
    setError(null);
    const amount = plan.monthlyPriceVnd * durationMonths;
    try {
      const fresh = await subscriptionService.getMySubscription();
      setSummary(fresh);
      if (fresh.walletBalanceVnd < amount) setCheckout({ kind: 'shortfall', plan, amount, balance: fresh.walletBalanceVnd, shortfall: amount - fresh.walletBalanceVnd, months: durationMonths });
      else setCheckout({ kind: 'confirm', plan, amount, balance: fresh.walletBalanceVnd, months: durationMonths });
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể kiểm tra số dư ví. Vui lòng thử lại.'); }
  };

  const confirmPurchase = async () => {
    if (checkout?.kind !== 'confirm' || submittingRef.current) return;
    const { plan, months } = checkout;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const fresh = await subscriptionService.getMySubscription();
      setSummary(fresh);
      const amount = checkout.amount;
      if (fresh.walletBalanceVnd < amount) {
        setCheckout({ kind: 'shortfall', plan, amount, balance: fresh.walletBalanceVnd, shortfall: amount - fresh.walletBalanceVnd, months });
        return;
      }
      if (!paymentOrdersReady) throw new Error('Chưa kiểm tra được lịch sử thanh toán. Tải lại trang trước khi thanh toán.');
      const openOrder = paymentOrders.find(item => item.targetType === 'VIP_PLAN' && item.targetId.toLowerCase() === plan.code.toLowerCase() && ['PENDING', 'AWAITING_VERIFICATION'].includes(item.status));
      if (openOrder) throw new Error('Đã có yêu cầu thanh toán đang xử lý cho gói này. Hãy kiểm tra lịch sử thanh toán.');
      const order = await vietQrPaymentService.createOrder({ targetType: 'VIP_PLAN', targetId: plan.code, paymentMethod: 'WALLET', idempotencyKey: paymentIdempotencyKey, durationMonths: months });
      setPaymentOrders(previous => [order, ...previous.filter(item => item.id !== order.id)]);
      setPaymentIdempotencyKey(crypto.randomUUID());
      if (order.status === 'CONFIRMED') {
        setSummary(await subscriptionService.getMySubscription());
        setCheckout({ kind: 'success', plan, amount, months });
      } else {
        setCheckout(null);
        setPaymentOrder(order);
      }
    } catch (cause) {
      try {
        const fresh = await subscriptionService.getMySubscription();
        setSummary(fresh);
        const amount = checkout.amount;
        if (fresh.walletBalanceVnd < amount) {
          setCheckout({ kind: 'shortfall', plan, amount, balance: fresh.walletBalanceVnd, shortfall: amount - fresh.walletBalanceVnd, months });
          return;
        }
      } catch { /* Preserve the original checkout error when balance refresh is unavailable. */ }
      setCheckout(null);
      setError(cause instanceof Error ? cause.message : 'Không thể thanh toán gói VIP bằng ví.');
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  const goToTopup = () => {
    if (checkout?.kind !== 'shortfall') return;
    const shortfall = checkout.shortfall;
    const amount = Math.max(shortfall, minimumTopup);
    closeCheckout();
    navigate('/wallet', { state: { walletAction: 'deposit', topupAmount: String(amount), requestedShortfall: shortfall, vipPlanName: checkout.plan.name, minimumTopup } });
  };

  const handleCancel = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError(null);
    try {
      const updated = await subscriptionService.cancel();
      setSummary(updated);
      setSuccessMsg(`Đã hủy đăng ký gói. Bạn vẫn sử dụng quyền lợi VIP đến hết ${updated.endDate ? new Date(updated.endDate).toLocaleDateString('vi-VN') : 'chu kỳ hiện tại'}.`);
      setCancelDialogOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể hủy gói VIP.'); }
    finally { submittingRef.current = false; setSubmitting(false); }
  };

  const refreshPaymentOrder = useCallback(async (id: string) => {
    try {
      const updated = await vietQrPaymentService.getMyOrder(id);
      setPaymentOrder(updated);
      setPaymentOrders(previous => previous.map(item => item.id === id ? updated : item));
      if (updated.status === 'CONFIRMED') setSummary(await subscriptionService.getMySubscription());
    } catch { /* The order dialog keeps its current state and can be refreshed again. */ }
  }, []);
  const handleCancelOrder = async (id: string) => {
    const updated = await vietQrPaymentService.cancelOrder(id);
    setPaymentOrder(updated);
    setPaymentOrders(previous => previous.map(item => item.id === updated.id ? updated : item));
  };
  const openPaymentHistory = async () => {
    setPaymentHistoryOpen(true);
    setPaymentHistoryLoading(true);
    setPaymentHistoryError(null);
    try { setPaymentOrders((await vietQrPaymentService.getMyOrders()).items); setPaymentOrdersReady(true); }
    catch (cause) { setPaymentHistoryError(cause instanceof Error ? cause.message : 'Không thể tải lịch sử thanh toán.'); }
    finally { setPaymentHistoryLoading(false); }
  };

  if (loading) return <div className="student-content-container subscription-loading"><Loader2 size={28} className="animate-spin" /></div>;

  return <main className="student-content-container subscription-page">
    <section className="subscription-shell">
      <header className="subscription-hero">
        <div className="subscription-hero-title"><span className="subscription-hero-crown"><Crown size={25} /></span><div><h1>Gói học VIP &amp; Quyền lợi</h1><p>Nâng tầm trải nghiệm học tiếng Trung</p></div></div>
        <div className="subscription-hero-stats">
          <div><span>Gói hiện tại</span><strong>{summary?.effectivePlan || 'Free'}</strong>{summary?.endDate && summary.effectivePlan !== 'Free' && <small>{summary.cancelAtPeriodEnd ? 'Dừng gia hạn · ' : 'Hết hạn · '}{new Date(summary.endDate).toLocaleDateString('vi-VN')}</small>}</div>
          <div><span>Số dư ví khả dụng</span><strong>{formatVnd(summary?.walletBalanceVnd ?? 0)}</strong></div>
        </div>
      </header>

      {summary?.entitlements && <section className="subscription-usage" aria-label="Hạn mức AI hôm nay">
        <div><Sparkles size={17} /><span><strong>Lượt AI hôm nay</strong><small>Hạn mức được tính theo tài khoản và đặt lại mỗi ngày.</small></span></div>
        <strong>{summary.entitlements.aiTutorDailyLimit < 0
          ? `${summary.entitlements.aiTutorRequestsUsedToday ?? 0} lượt · Không giới hạn`
          : `${summary.entitlements.aiTutorRequestsUsedToday ?? 0} / ${summary.entitlements.aiTutorDailyLimit} lượt`}</strong>
        <div className="subscription-usage-features">{[
          ['ai_personalized_exercises', 'Bài tập AI cá nhân hóa'],
          ['ai_conversation', 'Hội thoại AI'],
          ['ai_error_analysis', 'Phân tích lỗi sai'],
        ].map(([key, label]) => {
          const enabled = summary.entitlements.featureEntitlements?.[key] ?? false;
          const quota = summary.entitlements.featureDailyLimits?.[key] ?? -1;
          const used = summary.entitlements.featureRequestsUsedToday?.[key] ?? 0;
          return <div key={key}><span>{label}</span><strong>{!enabled ? 'Chưa mở khóa' : quota < 0 ? `${used} lượt · Không giới hạn` : `${used} / ${quota} lượt`}</strong></div>;
        })}
          <div><span>Đề thi thử tháng này</span><strong>{summary.entitlements.mockExamMonthlyLimit < 0
            ? `${summary.entitlements.mockExamAttemptsUsedThisMonth ?? 0} lượt · Không giới hạn`
            : `${summary.entitlements.mockExamAttemptsUsedThisMonth ?? 0} / ${summary.entitlements.mockExamMonthlyLimit} lượt`}</strong></div>
        </div>
      </section>}

      <section className="subscription-plans-section" aria-labelledby="subscription-plans-title">
        <div className="subscription-section-heading"><div><h2 id="subscription-plans-title">Lựa chọn gói học</h2><p>Chọn thời hạn phù hợp với lộ trình của bạn.</p></div><button className="subscription-history-link" type="button" onClick={() => void openPaymentHistory()}><History size={16} />Lịch sử thanh toán</button></div>
        <div className="subscription-periods" role="group" aria-label="Thời hạn gói học">{periods.map(month => <button key={month} type="button" aria-pressed={durationMonths === month} className={durationMonths === month ? 'is-selected' : ''} onClick={() => setDurationMonths(month)}>{month} tháng</button>)}</div>
        {error && <div className="subscription-message subscription-message--error" role="alert">{error}</div>}
        {successMsg && <div className="subscription-message subscription-message--success" role="status"><Sparkles size={17} />{successMsg}</div>}
        <div className="subscription-plan-grid">{plans.map(plan => {
          const code = plan.code.toLowerCase();
          const isCurrent = summary?.effectivePlan.toLowerCase() === code;
          const isFree = plan.monthlyPriceVnd === 0;
          const amount = plan.monthlyPriceVnd * durationMonths;
          const isPremium = code.includes('premium');
          const cta = isFree ? 'Gói cơ bản' : isCurrent ? (summary?.cancelAtPeriodEnd ? 'Đăng ký lại' : 'Gia hạn') : 'Thanh toán';
          return <article key={plan.code} className={`subscription-plan-card${isCurrent ? ' is-current' : ''}${isPremium ? ' is-premium' : ''}`}>
            <div className="subscription-plan-top"><span className="subscription-plan-icon">{planIcon(plan.code)}</span>{isCurrent && <span className="subscription-current-badge">Đang sử dụng</span>}</div>
            <h3>{plan.name}</h3><p className="subscription-plan-description">{plan.description}</p>
            <div className="subscription-plan-price">{isFree ? 'Miễn phí' : formatVnd(amount)}</div><p className="subscription-plan-period">{isFree ? 'Cơ bản' : `${durationMonths} tháng`}</p>
            <div className="subscription-plan-divider" />
            <ul>{plan.features.map((feature, index) => <li key={`${plan.code}-${index}`}><Check size={15} />{feature}</li>)}</ul>
            <div className="subscription-plan-actions">
              <Button variant={isCurrent && !isFree ? 'primary' : 'secondary'} className={`subscription-plan-cta${isCurrent && !isFree ? ' is-primary' : ''}`} disabled={submitting || (isFree && isCurrent)} onClick={() => { if (!isFree) void openCheckout(plan); }}>{cta}</Button>
              {isCurrent && !isFree && !summary?.cancelAtPeriodEnd && <button className="subscription-plan-cancel" type="button" disabled={submitting} onClick={() => { setError(null); setCancelDialogOpen(true); }}>Hủy đăng ký</button>}
            </div>
          </article>;
        })}</div>
      </section>
    </section>

    {checkout && <div className="subscription-modal-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && checkout.kind !== 'shortfall' && !submitting) closeCheckout(); }}><section ref={modalRef} className={`subscription-modal subscription-modal--${checkout.kind}`} role="dialog" aria-modal="true" aria-labelledby="subscription-modal-title">
      <button className="subscription-modal-close" type="button" aria-label="Đóng popup" onClick={closeCheckout} disabled={submitting}><X size={20} /></button>
      {checkout.kind === 'shortfall' ? <>
        <span className="subscription-modal-icon"><Wallet size={27} /></span><h2 id="subscription-modal-title">Số dư ví không đủ</h2><p className="subscription-modal-subtitle">Nạp thêm tiền để tiếp tục {summary?.effectivePlan === checkout.plan.code ? 'gia hạn' : 'đăng ký'} {checkout.plan.name}.</p>
        <dl className="subscription-checkout-breakdown"><div><dt>Tổng thanh toán · {checkout.months} tháng</dt><dd>{formatVnd(checkout.amount)}</dd></div><div><dt>Số dư hiện tại</dt><dd>{formatVnd(checkout.balance)}</dd></div><div className="subscription-checkout-shortfall"><dt>Cần nạp thêm</dt><dd>{formatVnd(checkout.shortfall)}</dd></div></dl>
        <Button variant="primary" className="subscription-modal-primary" onClick={goToTopup}><Wallet size={17} />Nạp tiền ngay <span aria-hidden="true">→</span></Button>
      </> : checkout.kind === 'confirm' ? <>
        <span className="subscription-modal-icon"><Wallet size={27} /></span><h2 id="subscription-modal-title">Xác nhận thanh toán</h2><p className="subscription-modal-subtitle">Thanh toán bằng số dư ví ZhongWenHub.</p>
        <dl className="subscription-checkout-breakdown"><div><dt>Gói học</dt><dd>{checkout.plan.name}</dd></div><div><dt>Thời hạn</dt><dd>{checkout.months} tháng</dd></div><div><dt>Số dư ví</dt><dd>{formatVnd(checkout.balance)}</dd></div><div className="subscription-checkout-shortfall"><dt>Tổng thanh toán</dt><dd>{formatVnd(checkout.amount)}</dd></div></dl>
        <Button variant="primary" className="subscription-modal-primary" onClick={() => void confirmPurchase()} disabled={submitting}>{submitting ? <><Loader2 size={17} className="animate-spin" />Đang thanh toán…</> : 'Xác nhận thanh toán'}</Button>
      </> : <>
        <span className="subscription-modal-icon subscription-modal-icon--success"><Check size={27} /></span><h2 id="subscription-modal-title">Thanh toán thành công</h2><p className="subscription-modal-subtitle">{checkout.plan.name} đã được kích hoạt thêm {checkout.months} tháng.</p>
        <div className="subscription-success-amount"><span>Đã thanh toán</span><strong>{formatVnd(checkout.amount)}</strong></div>
        <Button variant="primary" className="subscription-modal-primary" onClick={() => { closeCheckout(); setSuccessMsg(`Đã kích hoạt ${checkout.plan.name} thành công.`); }}>Tiếp tục</Button>
      </>}
    </section></div>}

    {cancelDialogOpen && summary && <div className="subscription-modal-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !submitting) setCancelDialogOpen(false); }}><section ref={modalRef} className="subscription-cancel-dialog" role="dialog" aria-modal="true" aria-labelledby="subscription-cancel-title"><button className="subscription-modal-close" type="button" aria-label="Đóng popup" onClick={() => setCancelDialogOpen(false)} disabled={submitting}><X size={20}/></button><span className="subscription-modal-icon"><Clock3 size={24}/></span><h2 id="subscription-cancel-title">Hủy đăng ký gói {summary.effectivePlan}?</h2><p>Bạn vẫn sử dụng đầy đủ quyền lợi VIP đến hết ngày <strong>{summary.endDate ? new Date(summary.endDate).toLocaleDateString('vi-VN') : 'chu kỳ hiện tại'}</strong>.</p>{error && <p className="subscription-message subscription-message--error" role="alert">{error}</p>}<footer><Button variant="secondary" onClick={() => setCancelDialogOpen(false)} disabled={submitting}>Tiếp tục sử dụng</Button><Button variant="primary" onClick={() => void handleCancel()} disabled={submitting}>{submitting ? 'Đang hủy…' : 'Hủy đăng ký'}</Button></footer></section></div>}
    <PaymentOrderDialog order={paymentOrder} orders={paymentHistoryOpen ? paymentOrders : []} showHistory={paymentHistoryOpen} loading={paymentHistoryLoading} error={paymentHistoryError} onClose={() => { setPaymentOrder(null); setPaymentHistoryOpen(false); }} onRefreshOrder={refreshPaymentOrder} onCancelOrder={handleCancelOrder} onSelectOrder={order => { setPaymentHistoryOpen(false); setPaymentOrder(order); }} />
  </main>;
};

export default SubscriptionPage;
