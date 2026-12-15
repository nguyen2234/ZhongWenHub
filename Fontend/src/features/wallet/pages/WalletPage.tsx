import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Clock3, CreditCard, RefreshCw, Wallet as WalletIcon, X } from 'lucide-react';
import { walletService, type WalletSummary, type WalletTransaction, type WalletTransactionDetail, type WalletVipHistory, type WalletWithdrawal } from '../services/wallet.service';
import { useAuthContext } from '../../auth/context/AuthContext';
import { vietQrPaymentService, type VietQrOrder } from '../../payments/vietqr/vietqr-payment.service';
import './wallet-page.css';

export function formatWalletCurrency(amount: number, currency = 'VND'): string {
  try {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency, maximumFractionDigits: currency === 'VND' ? 0 : 2 }).format(amount);
  } catch {
    return `${new Intl.NumberFormat('vi-VN').format(amount)} ${currency}`;
  }
}

const dateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
};

const typeLabel = (type: string) => ({ DEPOSIT: 'Nạp tiền', TOP_UP: 'Nạp tiền', ADMIN_ADJUST: 'Điều chỉnh ví', SUBSCRIPTION_PURCHASE: 'Thanh toán gói VIP', VIP_UPGRADE: 'Nâng cấp VIP', SUBSCRIPTION: 'Đăng ký', WITHDRAWAL_HOLD: 'Giữ tiền rút', WITHDRAWAL_RELEASE: 'Hoàn tiền rút', WITHDRAWAL_PAID: 'Rút tiền hoàn tất', VIETQR_TOPUP: 'Nạp ví qua QR', VIETQR_VIP_PAYMENT: 'Mua VIP', VIETQR_PACKAGE_PAYMENT: 'Mua khóa học' }[type] || type);
const statusLabel = (status: string) => ({ PENDING: 'Đang chờ', AWAITING_VERIFICATION: 'Đang xác minh', APPROVED: 'Đã duyệt · đang chuyển', REJECTED: 'Bị từ chối', COMPLETED: 'Hoàn tất', CONFIRMED: 'Đã xác nhận', REFUND_REQUIRED: 'Chờ đối soát', FAILED: 'Thất bại', EXPIRED: 'Hết hạn', CANCELLED: 'Đã hủy' }[status.toUpperCase()] || status);
const statusClass = (status: string) => `wallet-status wallet-status--${status.toLowerCase().replace(/[^a-z0-9-]/g, '-')}`;
const dateFilter = (value: string, end = false) => {
  const parsed = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}+07:00`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
};

export function WalletPage() {
  const { user } = useAuthContext();
  const location = useLocation();
  const navigate = useNavigate();
  const summaryRequest = useRef(0);
  const historyRequest = useRef(0);
  const detailRequest = useRef(0);
  const withdrawalIdempotencyKey = useRef(crypto.randomUUID());
  const topupIdempotency = useRef({ key: crypto.randomUUID(), targetId: crypto.randomUUID() });
  const [summary, setSummary] = useState<WalletSummary | null>(null);
  const [walletAction, setWalletAction] = useState<'deposit' | 'withdraw' | null>(null);
  const [vipTopupContext, setVipTopupContext] = useState<{ shortfall: number; planName: string } | null>(null);
  const [rows, setRows] = useState<WalletTransaction[]>([]);
  const [vipHistory, setVipHistory] = useState<WalletVipHistory | null>(null);
  const [topupAmount,setTopupAmount]=useState(''); const [topupBusy,setTopupBusy]=useState(false); const [topupError,setTopupError]=useState(''); const [bankReady,setBankReady]=useState(false); const [activeTopup,setActiveTopup]=useState<VietQrOrder|null>(null);
  const [withdrawals,setWithdrawals]=useState<WalletWithdrawal[]>([]); const [withdrawAmount,setWithdrawAmount]=useState(''); const [withdrawBank,setWithdrawBank]=useState(''); const [withdrawBankName,setWithdrawBankName]=useState(''); const [withdrawAccount,setWithdrawAccount]=useState(''); const [withdrawHolder,setWithdrawHolder]=useState(''); const [withdrawOwn,setWithdrawOwn]=useState(false); const [withdrawBusy,setWithdrawBusy]=useState(false); const [withdrawError,setWithdrawError]=useState('');
  const [detail, setDetail] = useState<WalletTransactionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  useEffect(() => {
    const state = location.state as { walletAction?: string; topupAmount?: string; requestedShortfall?: number; vipPlanName?: string } | null;
    if (state?.walletAction !== 'deposit') return;
    setWalletAction('deposit');
    setTopupAmount(state.topupAmount || '');
    setTopupError('');
    setActiveTopup(null);
    setVipTopupContext(typeof state.requestedShortfall === 'number' ? { shortfall: state.requestedShortfall, planName: state.vipPlanName || 'gói VIP' } : null);
    navigate(location.pathname, { replace: true, state: null });
  }, [location.pathname, location.state, navigate]);

  const loadSummary = useCallback(async () => {
    const requestId = ++summaryRequest.current;
    setLoading(true); setError(null);
    if (!user?.id) { setLoading(false); return; }
    try { const result = await walletService.getMyWallet(); if (requestId === summaryRequest.current) setSummary(result); }
    catch (cause) { if (requestId === summaryRequest.current) setError(cause instanceof Error ? cause.message : 'Không thể tải số dư ví.'); }
    finally { if (requestId === summaryRequest.current) setLoading(false); }
  }, [user?.id]);

  const loadHistory = useCallback(async () => {
    const requestId = ++historyRequest.current;
    setHistoryLoading(true); setHistoryError(null); setRows([]); setTotal(0); setVipHistory(null);
    if (!user?.id) { setHistoryLoading(false); return; }
    try {
      const [transactions, vip] = await Promise.all([
        walletService.getMyTransactions({ page, pageSize: 10, transactionType: type || undefined, status: status || undefined, from: from ? dateFilter(from) : undefined, to: to ? dateFilter(to, true) : undefined }),
        walletService.getMyVipHistory(),
      ]);
      if (requestId === historyRequest.current) { setRows(transactions.items); setTotal(transactions.totalItems); setVipHistory(vip); }
    } catch (cause) { if (requestId === historyRequest.current) setHistoryError(cause instanceof Error ? cause.message : 'Không thể tải lịch sử ví.'); }
    finally { if (requestId === historyRequest.current) setHistoryLoading(false); }
  }, [from, page, status, to, type, user?.id]);

  useEffect(() => { void loadSummary(); }, [loadSummary]);
  useEffect(() => { void loadHistory(); }, [loadHistory]);
  const loadWithdrawals=useCallback(async()=>{try{setWithdrawals(await walletService.getMyWithdrawals());}catch{}},[]);
  useEffect(()=>{void loadWithdrawals();},[loadWithdrawals]);

  const openDetail = async (row: WalletTransaction) => {
    const requestId = ++detailRequest.current;
    const userId = user?.id;
    try { const result = await walletService.getMyTransaction(row.id); if (requestId === detailRequest.current && userId === user?.id) setDetail(result); }
    catch (cause) { if (requestId === detailRequest.current) setHistoryError(cause instanceof Error ? cause.message : 'Không thể tải chi tiết giao dịch.'); }
  };

  useEffect(() => { setDetail(null); detailRequest.current++; void vietQrPaymentService.getPublicBankConfig().then(c=>setBankReady(c.isConfigured)).catch(()=>setBankReady(false)); }, [user?.id]);
  useEffect(()=>{ if(!activeTopup || !['PENDING','AWAITING_VERIFICATION','REFUND_REQUIRED'].includes(activeTopup.status))return; const timer=window.setInterval(async()=>{try{const order=await vietQrPaymentService.getMyOrder(activeTopup.id);setActiveTopup(order);if(order.status==='CONFIRMED'){await Promise.all([loadSummary(),loadHistory()]);}}catch{}},5000);return()=>window.clearInterval(timer);},[activeTopup?.id,activeTopup?.status]);
  const createTopup=async()=>{const amount=Number(topupAmount);if(!Number.isInteger(amount)||amount<10000||amount>100000000){setTopupError('Nhập số tiền nguyên từ 10.000 đến 100.000.000 VND.');return;}setTopupBusy(true);setTopupError('');try{const order=await vietQrPaymentService.createOrder({targetType:'WALLET_TOPUP',targetId:topupIdempotency.current.targetId,amountVnd:amount,idempotencyKey:topupIdempotency.current.key});setActiveTopup(order);topupIdempotency.current={key:crypto.randomUUID(),targetId:crypto.randomUUID()};}catch(e){setTopupError(e instanceof Error?e.message:'Không thể tạo yêu cầu nạp.');}finally{setTopupBusy(false);}};
  const createWithdrawal=async()=>{const amount=Number(withdrawAmount);if(!Number.isInteger(amount)||amount<50000){setWithdrawError('Số tiền rút tối thiểu 50.000 VND.');return;}setWithdrawBusy(true);setWithdrawError('');try{await walletService.createWithdrawal({amountVnd:amount,bankCode:withdrawBank,bankName:withdrawBankName,accountNumber:withdrawAccount,accountHolder:withdrawHolder,isOwnAccount:withdrawOwn,idempotencyKey:`withdraw-${withdrawalIdempotencyKey.current}`});withdrawalIdempotencyKey.current=crypto.randomUUID();setWithdrawAmount('');await Promise.all([loadWithdrawals(),loadSummary(),loadHistory()]);}catch(e){setWithdrawError(e instanceof Error?e.message:'Không tạo được yêu cầu rút.');}finally{setWithdrawBusy(false);}};
  const closeWalletAction = () => { setWalletAction(null); setVipTopupContext(null); };
  useEffect(() => {
    if (!walletAction) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !withdrawBusy && !topupBusy) closeWalletAction(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [walletAction, withdrawBusy, topupBusy]);
  const money = (amount: number) => formatWalletCurrency(amount, summary?.currency || 'VND');
  const withdrawalAmountValue = Number(withdrawAmount);
  const canRequestWithdrawal = Number.isInteger(withdrawalAmountValue) && withdrawalAmountValue >= 50000 && withdrawalAmountValue <= 50000000 && withdrawalAmountValue <= (summary?.balanceVnd ?? 0) && Boolean(withdrawBank.trim() && withdrawBankName.trim() && withdrawAccount.trim() && withdrawHolder.trim() && withdrawOwn);
  const pageCount = Math.max(1, Math.ceil(total / 10));
  const vipTransactions = vipHistory?.paymentTransactions.filter(item => ['VIP_UPGRADE', 'SUBSCRIPTION', 'SUBSCRIPTION_PURCHASE'].includes(item.transactionType)) ?? [];

  if (loading && !summary) return <main className="student-content-container wallet-page"><div className="wallet-state" role="status"><span className="wallet-spinner" />Đang tải thông tin ví…</div></main>;
  if (error && !summary) return <main className="student-content-container wallet-page"><section className="wallet-state wallet-state--error" role="alert"><WalletIcon size={24} /><h1>Chưa tải được ví</h1><p>{error}</p><button type="button" onClick={() => void loadSummary()}><RefreshCw size={15} />Thử lại</button></section></main>;
  if (!summary) return null;

  return <main className="student-content-container wallet-page">
    <header className="wallet-heading"><div><p className="wallet-kicker">TÀI KHOẢN</p><h1>Ví của tôi</h1><p>Số liệu được tải từ sổ giao dịch của tài khoản đang đăng nhập.</p></div><Link className="wallet-account-link" to="/profile">Quản lý tài khoản <ArrowRight size={16} /></Link></header>
    <section className="wallet-overview" aria-label="Tổng quan ví">
      <div className="wallet-balance-panel"><div className="wallet-balance-top"><span className="wallet-icon-tile"><WalletIcon size={19} /></span><span>SỐ DƯ KHẢ DỤNG</span></div><strong>{money(summary.balanceVnd)}</strong><p>Đang giữ: {money(summary.reservedBalanceVnd || 0)} · {summary.currency}</p><div className="wallet-balance-actions"><button className="wallet-action-primary" type="button" onClick={()=>{setTopupError('');setWalletAction('deposit');}}><ArrowDownLeft size={16} />Nạp tiền</button><button type="button" disabled={summary.balanceVnd < 50000} title={summary.balanceVnd < 50000?'Cần tối thiểu 50.000 ₫ số dư khả dụng':''} onClick={()=>{setWithdrawError('');setWalletAction('withdraw');}}><ArrowUpRight size={16} />Rút tiền</button><Link to="/subscription"><CreditCard size={16} />Gói VIP</Link></div></div>
      <div className="wallet-summary-column">
        <article className="wallet-summary-row"><span className="wallet-summary-icon"><ArrowDownLeft size={17} /></span><div><span>Tổng tiền đã nạp</span><strong>{summary.totalDepositedVnd != null ? money(summary.totalDepositedVnd) : '—'}</strong><small>Hoàn tiền: {summary.totalRefundedVnd != null ? money(summary.totalRefundedVnd) : '—'} · Điều chỉnh tăng: {summary.totalAdjustedUpVnd != null ? money(summary.totalAdjustedUpVnd) : '—'}</small></div></article>
        <article className="wallet-summary-row"><span className="wallet-summary-icon wallet-summary-icon--out"><ArrowUpRight size={17} /></span><div><span>Chi tiêu và rút tiền</span><strong>{summary.totalSpentVnd != null ? money(summary.totalSpentVnd) : '—'}</strong><small>Điều chỉnh giảm: {summary.totalAdjustedDownVnd != null ? money(summary.totalAdjustedDownVnd) : '—'}</small></div></article>
        <article className="wallet-summary-row"><span className="wallet-summary-icon"><Clock3 size={17} /></span><div><span>Yêu cầu nạp đang chờ</span><strong>{summary.pendingDepositsCount ?? '—'}</strong><small>Thất bại: {summary.failedDepositsCount ?? '—'} · Hết hạn: {summary.expiredDepositsCount ?? '—'} · Cổng nạp: {summary.hasConfiguredPaymentProvider ? (summary.configuredPaymentProvider || 'Sẵn sàng') : 'Chưa cấu hình'}</small></div></article>
      </div>
    </section>
    <section className="wallet-content-grid">
      <article className="wallet-panel wallet-ledger-panel">
        <div className="wallet-panel-heading"><div><p className="wallet-kicker">SỔ TÀI KHOẢN</p><h2>Lịch sử giao dịch</h2></div><span className="wallet-unavailable-tag">{total} giao dịch</span></div>
        <div className="wallet-filters" aria-label="Lọc giao dịch">
          <label>Loại<select value={type} onChange={e => { setType(e.target.value); setPage(1); }}><option value="">Tất cả</option><option value="DEPOSIT">Nạp tiền</option><option value="VIETQR_TOPUP">Nạp tiền QR</option><option value="WITHDRAWAL_HOLD">Giữ tiền rút</option><option value="WITHDRAWAL_RELEASE">Hoàn tiền rút</option><option value="WITHDRAWAL_PAID">Rút tiền</option><option value="ADMIN_ADJUST">Điều chỉnh ví</option><option value="SUBSCRIPTION_PURCHASE">Gói VIP</option></select></label>
          <label>Trạng thái<select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả</option><option value="PENDING">Đang chờ</option><option value="COMPLETED">Hoàn tất</option><option value="FAILED">Thất bại</option><option value="EXPIRED">Hết hạn</option><option value="CANCELLED">Đã hủy</option></select></label>
          <label>Từ ngày<input type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setPage(1); }} /></label>
          <label>Đến ngày<input type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(1); }} /></label>
        </div>
        {historyError && <div className="wallet-inline-error" role="alert">{historyError}<button type="button" onClick={() => void loadHistory()}>Thử lại</button></div>}
        {historyLoading ? <div className="wallet-state wallet-state--compact" role="status"><span className="wallet-spinner" />Đang tải giao dịch…</div> : rows.length === 0 ? <div className="wallet-empty-ledger"><span><WalletIcon size={19} /></span><div><strong>{total === 0 && (type || status || from || to) ? 'Không có giao dịch khớp bộ lọc' : 'Chưa có giao dịch'}</strong><p>{total === 0 && (type || status || from || to) ? 'Hãy đổi điều kiện lọc để xem các giao dịch khác.' : 'Sổ giao dịch của tài khoản hiện chưa có mục nào.'}</p></div></div> : <>
          <div className="wallet-transactions">{rows.map(row => <button type="button" className="wallet-transaction" key={row.id} onClick={() => void openDetail(row)}><span className="wallet-transaction-sign">{row.amount >= 0 ? <ArrowDownLeft size={17} /> : <ArrowUpRight size={17} />}</span><span className="wallet-transaction-copy"><strong>{typeLabel(row.transactionType)}</strong><small>{row.reason || row.referenceCode || row.id}</small><small>{dateTime(row.createdAt)}</small></span><span className="wallet-transaction-value"><b>{row.amount >= 0 ? '+' : '−'}{money(Math.abs(row.amount))}</b><span className={statusClass(row.status)}>{statusLabel(row.status)}</span></span></button>)}</div>
          <div className="wallet-pagination"><span>Trang {page} / {pageCount}</span><button type="button" disabled={page <= 1 || historyLoading} onClick={() => setPage(p => p - 1)}>Trước</button><button type="button" disabled={page >= pageCount || historyLoading} onClick={() => setPage(p => p + 1)}>Tiếp</button></div>
        </>}
      </article>
      <aside className="wallet-side-panels">
        <article className="wallet-panel wallet-vip-panel"><div className="wallet-panel-heading"><div><p className="wallet-kicker">GÓI DỊCH VỤ</p><h2>Lịch sử VIP</h2></div><Link to="/subscription" aria-label="Quản lý gói VIP"><ArrowRight size={16} /></Link></div>{vipHistory ? <><div className="wallet-current-plan"><span>Gói hiện tại</span><strong>{vipHistory.currentPlan}</strong><small>{vipHistory.currentStatus}{vipHistory.endDate ? ` · đến ${dateTime(vipHistory.endDate)}` : ''}</small></div>{vipTransactions.length ? <div className="wallet-vip-list">{vipTransactions.slice(0, 5).map(item => <div key={item.id}><span><strong>{typeLabel(item.transactionType)}</strong><small>{dateTime(item.createdAt)}</small></span><span className={statusClass(item.status)}>{statusLabel(item.status)}</span></div>)}</div> : <p className="wallet-vip-empty">Chưa có giao dịch VIP được ghi trong lịch sử.</p>}</> : <p className="wallet-vip-empty">{historyError || 'Chưa tải được lịch sử gói.'}</p>}</article>
        <article className="wallet-panel wallet-links-panel"><p className="wallet-kicker">SỬ DỤNG VÍ</p><Link to="/subscription"><span><strong>Gói học VIP</strong><small>Nâng cấp hoặc gia hạn bằng ví hoặc QR</small></span><ArrowRight size={16} /></Link><Link to="/packages"><span><strong>Gói học cùng giáo viên</strong><small>Xem các gói và thanh toán bằng ví hoặc QR</small></span><ArrowRight size={16} /></Link></article>
      </aside>
    </section>
    {walletAction && <div className="wallet-action-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !withdrawBusy && !topupBusy) closeWalletAction(); }}><section className="wallet-action-dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-action-title"><header className="wallet-action-heading"><span className="wallet-action-heading-icon">{walletAction === 'deposit' ? <ArrowDownLeft size={20}/> : <ArrowUpRight size={20}/>}</span><div><p className="wallet-kicker">VÍ ZHONGWENHUB</p><h2 id="wallet-action-title">{walletAction === 'deposit' ? 'Nạp tiền vào ví' : 'Rút tiền về ngân hàng'}</h2><p>{walletAction === 'deposit' ? 'Tạo mã QR và chuyển khoản. Số dư sẽ tự cập nhật khi SePay xác nhận.' : 'Số dư được giữ trong lúc yêu cầu chờ duyệt.'}</p></div><button className="wallet-action-close" type="button" aria-label="Đóng" onClick={closeWalletAction} disabled={withdrawBusy || topupBusy}><X size={19}/></button></header>
      {walletAction === 'deposit' ? <div className="wallet-action-body">
        {!activeTopup ? <><div className="wallet-action-balance"><span>Số dư khả dụng</span><strong>{money(summary.balanceVnd)}</strong></div>{vipTopupContext && <div className="wallet-action-vip-shortfall" role="status">Bạn cần nạp thêm <strong>{money(vipTopupContext.shortfall)}</strong> để thanh toán {vipTopupContext.planName}.{vipTopupContext.shortfall < 10000 && <span>Số tiền nạp tối thiểu là 10.000 ₫; số tiền này đã được điền sẵn.</span>}</div>}{!bankReady && <div className="wallet-action-alert"><strong>SePay chưa được cấu hình</strong><span>Quản trị viên cần cấu hình tài khoản nhận và bật polling trước khi tạo QR.</span></div>}<label className="wallet-form-field">Số tiền muốn nạp<input autoFocus={Boolean(vipTopupContext)} inputMode="numeric" type="number" min={10000} max={100000000} step={1} value={topupAmount} onChange={event=>{setTopupAmount(event.target.value);setTopupError('');}} placeholder="Tối thiểu 10.000 ₫"/><small>10.000 – 100.000.000 ₫</small></label><div className="wallet-quick-amounts">{[50000,100000,200000,500000].map(amount=><button key={amount} type="button" onClick={()=>setTopupAmount(String(amount))}>{money(amount)}</button>)}</div>{topupError && <p className="wallet-action-error" role="alert">{topupError}</p>}<footer className="wallet-action-footer"><button className="wallet-button-secondary" type="button" onClick={closeWalletAction}>Để sau</button><button className="wallet-button-primary" type="button" disabled={!bankReady||topupBusy} onClick={()=>void createTopup()}>{topupBusy?'Đang tạo QR…':'Tạo mã QR nạp tiền'}</button></footer></> : <div className="wallet-qr-checkout"><div className="wallet-qr-summary"><span className={`wallet-status wallet-status--${activeTopup.status.toLowerCase()}`}>{statusLabel(activeTopup.status)}</span><strong>{money(activeTopup.amountVnd)}</strong><small>Mã đơn {activeTopup.orderCode}</small></div>{activeTopup.status === 'PENDING' ? <><div className="wallet-qr-code">{activeTopup.qrImageUrl && <img src={activeTopup.qrImageUrl} alt="Mã QR chuyển khoản nạp ví"/>}</div><div className="wallet-qr-instructions"><strong>Quét mã bằng ứng dụng ngân hàng</strong><span>Chuyển đúng số tiền và giữ nguyên nội dung để hệ thống tự nhận diện.</span><div><small>Ngân hàng nhận</small><b>{activeTopup.bankName} ({activeTopup.bankCode})</b></div><div><small>Số tài khoản</small><b>{activeTopup.accountNumber}</b></div><div><small>Chủ tài khoản</small><b>{activeTopup.accountHolder}</b></div><div><small>Nội dung chuyển khoản</small><b>{activeTopup.transferContent}</b></div><div><small>Hết hạn</small><b>{dateTime(activeTopup.expiresAt)}</b></div></div><p className="wallet-qr-auto-note"><Clock3 size={15}/> Đang tự kiểm tra thanh toán. Bạn không cần báo đã chuyển khoản.</p><footer className="wallet-action-footer"><button className="wallet-button-secondary" type="button" onClick={()=>void vietQrPaymentService.cancelOrder(activeTopup.id).then(setActiveTopup)}>Hủy mã QR</button><button className="wallet-button-primary" type="button" onClick={closeWalletAction}>Đóng, tiếp tục chờ</button></footer></> : <><div className="wallet-qr-result">{activeTopup.status==='CONFIRMED' ? 'Đã nhận thanh toán. Số dư và lịch sử ví đã được cập nhật.' : activeTopup.status==='AWAITING_VERIFICATION' ? 'Đã phát hiện giao dịch. Hệ thống đang cập nhật kết quả.' : activeTopup.adminNote || 'Đơn thanh toán đã kết thúc.'}</div><footer className="wallet-action-footer"><button className="wallet-button-secondary" type="button" onClick={closeWalletAction}>Đóng</button><button className="wallet-button-primary" type="button" onClick={()=>{setActiveTopup(null);setTopupError('');}}>Nạp khoản khác</button></footer></>}</div>}
      </div> : <div className="wallet-action-body">
        <div className="wallet-action-balance"><span>Số dư khả dụng</span><strong>{money(summary.balanceVnd)}</strong></div><div className="wallet-withdrawal-hold-note"><WalletIcon size={17}/><span>Khoản rút sẽ được giữ ngay. Nếu bị từ chối, tiền được hoàn lại số dư khả dụng.</span></div><div className="wallet-withdrawal-form"><label className="wallet-form-field">Số tiền muốn rút<input inputMode="numeric" type="number" min={50000} max={50000000} step={1} value={withdrawAmount} onChange={event=>{setWithdrawAmount(event.target.value);setWithdrawError('');}} placeholder="Tối thiểu 50.000 ₫"/><small>Tối đa 50.000.000 ₫ mỗi yêu cầu</small></label><div className="wallet-form-row"><label className="wallet-form-field">Mã ngân hàng<input autoComplete="off" value={withdrawBank} onChange={event=>{setWithdrawBank(event.target.value);setWithdrawError('');}} placeholder="Ví dụ: VCB"/></label><label className="wallet-form-field">Tên ngân hàng<input autoComplete="off" value={withdrawBankName} onChange={event=>{setWithdrawBankName(event.target.value);setWithdrawError('');}} placeholder="Ví dụ: Vietcombank"/></label></div><label className="wallet-form-field">Số tài khoản chính chủ<input autoComplete="off" value={withdrawAccount} onChange={event=>{setWithdrawAccount(event.target.value);setWithdrawError('');}} placeholder="Nhập số tài khoản nhận tiền"/></label><label className="wallet-form-field">Tên chủ tài khoản<input autoComplete="name" value={withdrawHolder} onChange={event=>{setWithdrawHolder(event.target.value);setWithdrawError('');}} placeholder="Như đăng ký tại ngân hàng"/></label><label className="wallet-own-account"><input type="checkbox" checked={withdrawOwn} onChange={event=>{setWithdrawOwn(event.target.checked);setWithdrawError('');}}/><span>Tôi xác nhận đây là tài khoản ngân hàng chính chủ của mình.</span></label></div>{withdrawError && <p className="wallet-action-error" role="alert">{withdrawError}</p>}<footer className="wallet-action-footer"><button className="wallet-button-secondary" type="button" onClick={closeWalletAction} disabled={withdrawBusy}>Hủy</button><button className="wallet-button-primary" type="button" disabled={withdrawBusy||!canRequestWithdrawal} onClick={()=>void createWithdrawal()}>{withdrawBusy?'Đang gửi yêu cầu…':'Gửi yêu cầu rút'}</button></footer>{withdrawals.length > 0 && <div className="wallet-modal-history"><h3>Lịch sử rút tiền</h3>{withdrawals.slice(0,6).map(item=><article key={item.id}><div><strong>{money(item.amountVnd)}</strong><small>{item.bankName} · {item.accountNumber}</small><small>Tạo {dateTime(item.createdAt)}{item.reviewedAt?` · Duyệt ${dateTime(item.reviewedAt)}`:''}{item.paidAt?` · Hoàn tất ${dateTime(item.paidAt)}`:''}</small>{item.adminNote && <small className={item.status==='REJECTED'?'wallet-withdrawal-reason':''}>{item.adminNote}</small>}{item.payoutTransactionReference && <small>Mã chuyển khoản: {item.payoutTransactionReference}</small>}</div><span className={`wallet-status wallet-status--${item.status.toLowerCase()}`}>{statusLabel(item.status)}</span></article>)}</div>}
      </div>}
    </section></div>}
    {detail && <div className="wallet-detail-overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setDetail(null); }}><section className="wallet-detail-dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-detail-title"><header><div><p className="wallet-kicker">CHI TIẾT GIAO DỊCH</p><h2 id="wallet-detail-title">{typeLabel(detail.transactionType)}</h2></div><button type="button" aria-label="Đóng chi tiết" onClick={() => setDetail(null)}><X size={19} /></button></header><dl><div><dt>Mã giao dịch</dt><dd>{detail.id}</dd></div><div><dt>Mã tham chiếu</dt><dd>{detail.referenceCode || '—'}</dd></div><div><dt>Trạng thái</dt><dd><span className={statusClass(detail.status)}>{statusLabel(detail.status)}</span></dd></div><div><dt>Số tiền</dt><dd>{money(detail.amount)}</dd></div><div><dt>Số dư trước</dt><dd>{money(detail.balanceBefore)}</dd></div><div><dt>Số dư sau</dt><dd>{money(detail.balanceAfter)}</dd></div><div><dt>Thời gian tạo</dt><dd>{dateTime(detail.createdAt)}</dd></div><div><dt>Hoàn tất</dt><dd>{dateTime(detail.completedAt)}</dd></div><div><dt>Hết hạn</dt><dd>{dateTime(detail.expiresAt)}</dd></div><div><dt>Lý do</dt><dd>{detail.reason || '—'}</dd></div></dl><footer><button type="button" onClick={() => setDetail(null)}>Đóng</button></footer></section></div>}
  </main>;
}

export default WalletPage;
