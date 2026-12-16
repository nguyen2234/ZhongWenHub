import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, ArrowRight, Banknote, BadgeCheck, Check, ChevronDown, Clock3, CreditCard, EyeOff, Filter, History, KeyRound, Landmark, LoaderCircle, Search, Settings2, ShieldCheck, Wallet, X } from 'lucide-react';
import { ApiClientError } from '../../../core/api/client/api-error';
import { Button } from '../../../design-system';
import { adminWalletService, type AdminWalletWithdrawal } from '../../admin/users/services/admin-wallet.service';
import { formatVnd, vietQrPaymentService, vietQrStatusLabel, type VietQrOrder, type VietQrRevenue } from '../../../features/payments/vietqr/vietqr-payment.service';
import { sePayAdminService, type SePayAdminConfig, type SePayBankAccountOption, type SePayTransaction } from '../../../features/payments/vietqr/sepay-admin.service';
import './vietqr-payments.css';

type PaymentTab = 'transactions' | 'reconciliation' | 'withdrawals';
type OrderAction = 'reconcile-cancel' | 'reconcile-refund' | 'refund';
type WithdrawalAction = 'approve' | 'reject' | 'complete';

const pageSize = 20;
const accountKey = (account: SePayBankAccountOption) => `${account.bankCode}:${account.accountNumber}`;
const dateTime = (value?: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date);
};
const withdrawalStatusLabel = (status: string) => ({ PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt · chờ chuyển', REJECTED: 'Từ chối', COMPLETED: 'Hoàn tất' }[status.toUpperCase()] || status);
const withdrawalStatusClass = (status: string) => `vpa-status vpa-status--${status.toLowerCase()}`;
const requestError = (_route: string, error: unknown) => {
  if (error instanceof ApiClientError) {
    if (error.isNetworkError) return 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra đường truyền mạng.';
    if (error.status === 401) return 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.';
    if (error.status === 403) return 'Bạn không có quyền thực hiện thao tác này.';
    if (error.status >= 500 && error.status !== 502) return 'Dịch vụ tạm thời không khả dụng. Vui lòng thử lại sau.';
  }
  const message = error instanceof Error ? error.message : '';
  return message && !/https?:\/\/|\/api\/|\bat\s+\S+\s*\(/i.test(message)
    ? message : 'Không thể xử lý yêu cầu. Vui lòng thử lại sau.';
};

export function AdminVietQrPaymentsPage() {
  const [tab, setTab] = useState<PaymentTab>('transactions');
  const [sepay, setSepay] = useState<SePayAdminConfig | null>(null);
  const [revenue, setRevenue] = useState<VietQrRevenue | null>(null);
  const [orders, setOrders] = useState<VietQrOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersTotal, setOrdersTotal] = useState(0);
  const [ordersPage, setOrdersPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [target, setTarget] = useState('');
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [orderDetail, setOrderDetail] = useState<VietQrOrder | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [orderAction, setOrderAction] = useState<{ order: VietQrOrder; action: OrderAction } | null>(null);
  const [anomalyNote, setAnomalyNote] = useState('');
  const [bankReference, setBankReference] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const [bankTransactions, setBankTransactions] = useState<SePayTransaction[]>([]);
  const [bankTransactionsLoading, setBankTransactionsLoading] = useState(false);
  const [bankTransactionsTotal, setBankTransactionsTotal] = useState(0);
  const [bankTransactionsPage, setBankTransactionsPage] = useState(1);
  const [matchStatus, setMatchStatus] = useState('');
  const [reconciliationSearch, setReconciliationSearch] = useState('');

  const [withdrawals, setWithdrawals] = useState<AdminWalletWithdrawal[]>([]);
  const [withdrawalsLoading, setWithdrawalsLoading] = useState(false);
  const [withdrawalsTotal, setWithdrawalsTotal] = useState(0);
  const [withdrawalsPage, setWithdrawalsPage] = useState(1);
  const [withdrawalStatus, setWithdrawalStatus] = useState('');
  const [selectedWithdrawal, setSelectedWithdrawal] = useState<AdminWalletWithdrawal | null>(null);
  const [withdrawalAction, setWithdrawalAction] = useState<{ item: AdminWalletWithdrawal; action: WithdrawalAction } | null>(null);
  const [withdrawalReason, setWithdrawalReason] = useState('');
  const [payoutReference, setPayoutReference] = useState('');

  const [configOpen, setConfigOpen] = useState(false);
  const [configMode, setConfigMode] = useState<'view' | 'token' | 'account'>('view');
  const [apiToken, setApiToken] = useState('');
  const [accountOptions, setAccountOptions] = useState<SePayBankAccountOption[]>([]);
  const [selectedAccountKey, setSelectedAccountKey] = useState('');
  const [configError, setConfigError] = useState('');
  const [configBusy, setConfigBusy] = useState(false);

  const setResourceError = (key: string, message?: string) => setApiErrors(previous => {
    const next = { ...previous };
    if (message) next[key] = message;
    else delete next[key];
    return next;
  });

  const loadOverview = useCallback(async () => {
    setOverviewLoading(true);
    const [revenueResult, configResult] = await Promise.allSettled([
      vietQrPaymentService.getAdminRevenue(),
      sePayAdminService.get(),
    ]);
    if (revenueResult.status === 'fulfilled') {
      setRevenue(revenueResult.value);
      setResourceError('revenue');
    } else setResourceError('revenue', requestError('GET /api/v1/admin/payments/vietqr/revenue', revenueResult.reason));
    if (configResult.status === 'fulfilled') {
      setSepay(configResult.value);
      setResourceError('config');
    } else setResourceError('config', requestError('GET /api/v1/admin/payments/sepay/config', configResult.reason));
    setOverviewLoading(false);
  }, []);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setResourceError('orders');
    try {
      const result = await vietQrPaymentService.getAdminOrders(ordersPage, pageSize, status || undefined, target || undefined, search || undefined);
      setOrders(result.items);
      setOrdersTotal(result.totalItems);
    } catch (error) {
      setOrders([]);
      setOrdersTotal(0);
      setResourceError('orders', requestError('GET /api/v1/admin/payments/vietqr/orders', error));
    } finally { setOrdersLoading(false); }
  }, [ordersPage, search, status, target]);

  const loadBankTransactions = useCallback(async () => {
    setBankTransactionsLoading(true);
    setResourceError('reconciliation');
    try {
      const result = await sePayAdminService.getTransactions(bankTransactionsPage, pageSize, matchStatus || undefined, reconciliationSearch || undefined);
      setBankTransactions(result.items);
      setBankTransactionsTotal(result.totalItems);
    } catch (error) {
      setBankTransactions([]);
      setBankTransactionsTotal(0);
      setResourceError('reconciliation', requestError('GET /api/v1/admin/payments/sepay/transactions', error));
    } finally { setBankTransactionsLoading(false); }
  }, [bankTransactionsPage, matchStatus, reconciliationSearch]);

  const loadWithdrawals = useCallback(async () => {
    setWithdrawalsLoading(true);
    setResourceError('withdrawals');
    try {
      const result = await adminWalletService.getWithdrawals(withdrawalsPage, pageSize, withdrawalStatus || undefined);
      setWithdrawals(result.items);
      setWithdrawalsTotal(result.totalItems);
    } catch (error) {
      setWithdrawals([]);
      setWithdrawalsTotal(0);
      setResourceError('withdrawals', requestError('GET /api/v1/admin/wallet/withdrawals', error));
    } finally { setWithdrawalsLoading(false); }
  }, [withdrawalsPage, withdrawalStatus]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);
  useEffect(() => { void loadOrders(); }, [loadOrders]);
  useEffect(() => { if (tab === 'reconciliation') void loadBankTransactions(); }, [loadBankTransactions, tab]);
  useEffect(() => { if (tab === 'withdrawals') void loadWithdrawals(); }, [loadWithdrawals, tab]);

  const openConfig = () => {
    setConfigError(''); setApiToken(''); setAccountOptions([]); setSelectedAccountKey('');
    setConfigMode(sepay?.hasApiToken && sepay.accountNumber ? 'view' : 'token');
    setConfigOpen(true);
  };
  const closeConfig = () => { if (configBusy) return; setConfigOpen(false); setApiToken(''); setAccountOptions([]); setConfigError(''); };

  const disconnect = async () => {
    setConfigBusy(true); setConfigError('');
    try {
      setSepay(await sePayAdminService.disconnect());
      setConfigOpen(false);
      setNotice('Đã ngắt kết nối SePay.');
    } catch (error) { setConfigError(requestError('', error)); }
    finally { setConfigBusy(false); }
  };

  const connectAccount = async (account: SePayBankAccountOption) => {
    setConfigBusy(true); setConfigError('');
    try {
      const updated = await sePayAdminService.update({ apiToken, bankCode: account.bankCode, bankAccountNumber: account.accountNumber });
      setSepay(updated); setApiToken(''); setConfigOpen(false); setConfigMode('view');
      setNotice(updated.isReady ? `SePay đã sẵn sàng nhận thanh toán qua ${account.bankName}.` : 'Đã lưu kết nối SePay. Thanh toán chưa được kích hoạt. Xem hướng dẫn bên dưới.');
      setResourceError('config');
    } catch (error) {
      const message = requestError('PUT /api/v1/admin/payments/sepay/config', error);
      setConfigError(message);
    } finally { setConfigBusy(false); }
  };

  const validateToken = async () => {
    if (!apiToken.trim() || configBusy) { setConfigError('Nhập API Token SePay để tiếp tục.'); return; }
    setConfigBusy(true); setConfigError('');
    try {
      const accounts = await sePayAdminService.validateToken(apiToken.trim());
      if (accounts.length === 0) throw new Error('Token hợp lệ nhưng chưa có tài khoản ngân hàng đang hoạt động.');
      setAccountOptions(accounts);
      if (accounts.length === 1) await connectAccount(accounts[0]);
      else { setSelectedAccountKey(accountKey(accounts[0])); setConfigMode('account'); }
    } catch (error) {
      setConfigError(requestError('POST /api/v1/admin/payments/sepay/config/validate-token', error));
    } finally { setConfigBusy(false); }
  };

  const openOrderDetail = async (order: VietQrOrder) => {
    setOrderDetail(order); setDetailLoading(true); setAnomalyNote(''); setBankReference(''); setResourceError('detail');
    try { setOrderDetail(await vietQrPaymentService.getAdminOrder(order.id)); }
    catch (error) { setResourceError('detail', requestError('GET /api/v1/admin/payments/vietqr/orders/{orderId}', error)); }
    finally { setDetailLoading(false); }
  };

  const openOrderFromReconciliation = async (id: string) => {
    setOrderDetail(null); setDetailLoading(true); setResourceError('detail');
    try { setOrderDetail(await vietQrPaymentService.getAdminOrder(id)); }
    catch (error) { setResourceError('detail', requestError('GET /api/v1/admin/payments/vietqr/orders/{orderId}', error)); }
    finally { setDetailLoading(false); }
  };

  const processOrderAnomaly = async () => {
    if (!orderAction || actionBusy) return;
    if (orderAction.action !== 'reconcile-cancel' && !bankReference.trim()) { setResourceError('action', 'Nhập mã giao dịch ngân hàng thực tế để tiếp tục.'); return; }
    if (orderAction.action === 'refund' && !anomalyNote.trim()) { setResourceError('action', 'Nhập ghi chú xác nhận khoản hoàn tiền đã thực hiện.'); return; }
    setActionBusy(true); setResourceError('action');
    try {
      if (orderAction.action === 'reconcile-cancel') await vietQrPaymentService.reconcileDuplicateCancel(orderAction.order.id, anomalyNote);
      else if (orderAction.action === 'reconcile-refund') await vietQrPaymentService.reconcileDuplicateToRefundRequired(orderAction.order.id, bankReference.trim(), anomalyNote);
      else await vietQrPaymentService.refundAdminOrder(orderAction.order.id, bankReference.trim(), anomalyNote);
      setNotice(orderAction.action === 'refund' ? `Đã ghi nhận hoàn tiền ${orderAction.order.orderCode}.` : orderAction.action === 'reconcile-refund' ? `Đã chuyển ${orderAction.order.orderCode} sang trạng thái chờ hoàn tiền.` : `Đã đóng đơn trùng ${orderAction.order.orderCode}.`);
      setOrderAction(null); setOrderDetail(null); await Promise.all([loadOrders(), loadOverview(), loadBankTransactions()]);
    } catch (error) { setResourceError('action', requestError('POST /api/v1/admin/payments/vietqr/orders/{orderId}/reconciliation', error)); }
    finally { setActionBusy(false); }
  };

  const processWithdrawal = async () => {
    if (!withdrawalAction || actionBusy) return;
    if (withdrawalAction.action === 'reject' && !withdrawalReason.trim()) { setResourceError('action', 'Nhập lý do từ chối yêu cầu rút tiền.'); return; }
    if (withdrawalAction.action === 'complete' && !payoutReference.trim()) { setResourceError('action', 'Nhập mã giao dịch chuyển khoản thực tế.'); return; }
    setActionBusy(true); setResourceError('action');
    try {
      if (withdrawalAction.action === 'approve') await adminWalletService.approveWithdrawal(withdrawalAction.item.id, withdrawalReason.trim() || undefined);
      else if (withdrawalAction.action === 'reject') await adminWalletService.rejectWithdrawal(withdrawalAction.item.id, withdrawalReason.trim());
      else await adminWalletService.completeWithdrawal(withdrawalAction.item.id, payoutReference.trim());
      setNotice(withdrawalAction.action === 'approve' ? 'Đã duyệt yêu cầu rút tiền.' : withdrawalAction.action === 'reject' ? 'Đã từ chối yêu cầu rút tiền và hoàn lại số dư.' : 'Đã xác nhận chuyển khoản rút tiền hoàn tất.');
      setWithdrawalAction(null); setSelectedWithdrawal(null); setWithdrawalReason(''); setPayoutReference(''); await loadWithdrawals();
    } catch (error) { setResourceError('action', requestError(`POST /api/v1/admin/wallet/withdrawals/{id}/${withdrawalAction.action}`, error)); }
    finally { setActionBusy(false); }
  };

  const visibleBankTransactions = bankTransactions;

  const pageCount = (total: number) => Math.max(1, Math.ceil(total / pageSize));
  const statusLabel = (order: VietQrOrder) => vietQrStatusLabel[order.status] || order.status;
  const connectionIsPresent = Boolean(sepay?.hasApiToken && sepay.accountNumber);

  return <main className="vpa-page">
    <header className="vpa-header">
      <div><p className="vpa-eyebrow">VẬN HÀNH &amp; TÀI CHÍNH</p><h1>Quản lý thanh toán</h1><p>Quản lý giao dịch, đối soát và yêu cầu rút tiền.</p></div>
      <div className="vpa-header-actions"><span className={`vpa-connection ${sepay?.isReady ? 'is-connected' : 'is-disconnected'}`}><i />{sepay?.isReady ? 'SePay sẵn sàng thanh toán' : connectionIsPresent ? 'SePay chưa sẵn sàng thanh toán' : 'SePay chưa kết nối'}</span><Button variant="secondary" className="vpa-config-trigger" type="button" icon={<Settings2 size={16} />} onClick={openConfig}>Cấu hình SePay</Button></div>
    </header>

    <section className="vpa-metrics" aria-label="Thống kê thanh toán">
      <article><span>Doanh thu</span><Banknote size={17} /><strong>{revenue ? formatVnd(revenue.totalConfirmedRevenueVnd) : overviewLoading ? 'Đang tải…' : '—'}</strong><small>{revenue ? `${revenue.vipRevenueVnd.toLocaleString('vi-VN')} ₫ VIP · ${revenue.teachingPackageRevenueVnd.toLocaleString('vi-VN')} ₫ khóa học` : 'Chưa có dữ liệu từ API'}</small></article>
      <article><span>Thanh toán thành công</span><BadgeCheck size={17} /><strong>{revenue?.confirmedOrdersCount ?? (overviewLoading ? 'Đang tải…' : '—')}</strong><small>Đơn đã được tự động hoàn tất</small></article>
      <article><span>Đơn đang chờ</span><Clock3 size={17} /><strong>{revenue ? revenue.pendingCount + revenue.awaitingVerificationCount : overviewLoading ? 'Đang tải…' : '—'}</strong><small>Chờ SePay đối chiếu</small></article>
      <article><span>Cần đối soát</span><AlertCircle size={17} /><strong>{revenue ? (revenue.reconcileDuplicateCount ?? 0) + (revenue.refundRequiredCount ?? 0) : overviewLoading ? 'Đang tải…' : '—'}</strong><small>Giao dịch bất thường / chờ hoàn tiền</small></article>
    </section>

    {Object.entries(apiErrors).filter(([key]) => key !== 'detail' && key !== 'action').map(([key, message]) => <div className="vpa-alert vpa-alert-error" role="alert" key={key}><AlertCircle size={17} /><span>{message}</span></div>)}
    {connectionIsPresent && !sepay?.isReady && <div className="vpa-alert vpa-alert-error" role="alert"><AlertCircle size={17} /><span>{!sepay?.livePollingAuthorized
      ? 'Đã lưu kết nối SePay, nhưng máy chủ chưa cho phép đồng bộ giao dịch. Quản trị triển khai cần bật SePay__LivePollingAuthorized trên API, khởi động lại API rồi lưu lại kết nối SePay. Học viên hiện chưa thể tạo mã QR.'
      : !sepay?.pollingEnabled
        ? 'Đã lưu kết nối SePay, nhưng đồng bộ giao dịch chưa bật. Mở Cấu hình SePay và kết nối lại bằng API Token để kích hoạt. Học viên hiện chưa thể tạo mã QR.'
        : 'Cấu hình SePay chưa đủ điều kiện nhận thanh toán. Mở Cấu hình SePay để kiểm tra lại token và tài khoản ngân hàng.'}</span></div>}
    {notice && <div className="vpa-alert vpa-alert-success" role="status"><Check size={17} /><span>{notice}</span><button type="button" aria-label="Đóng thông báo" onClick={() => setNotice('')}><X size={15} /></button></div>}

    <section className="vpa-workspace">
      <nav className="vpa-tabs" aria-label="Quản lý thanh toán">
        <button type="button" className={tab === 'transactions' ? 'is-active' : ''} onClick={() => setTab('transactions')}><CreditCard size={16} />Giao dịch</button>
        <button type="button" className={tab === 'reconciliation' ? 'is-active' : ''} onClick={() => setTab('reconciliation')}><History size={16} />Đối soát</button>
        <button type="button" className={tab === 'withdrawals' ? 'is-active' : ''} onClick={() => setTab('withdrawals')}><Wallet size={16} />Rút tiền</button>
      </nav>

      {tab === 'transactions' && <section className="vpa-tab-panel">
        <div className="vpa-panel-heading"><div><h2>Giao dịch thanh toán</h2><p>Các đơn hợp lệ được SePay tự động xác nhận.</p></div><span className="vpa-count">{ordersTotal.toLocaleString('vi-VN')} đơn</span></div>
        <div className="vpa-toolbar"><label className="vpa-search"><Search size={16} /><input aria-label="Tìm mã đơn hoặc học viên" placeholder="Tìm mã đơn, học viên, email…" value={search} onChange={event => { setSearch(event.target.value); setOrdersPage(1); }} /></label><label className="vpa-select"><Filter size={15} /><select aria-label="Lọc trạng thái" value={status} onChange={event => { setStatus(event.target.value); setOrdersPage(1); }}><option value="">Mọi trạng thái</option>{Object.entries(vietQrStatusLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select><ChevronDown size={14} /></label><label className="vpa-select"><select aria-label="Lọc loại giao dịch" value={target} onChange={event => { setTarget(event.target.value); setOrdersPage(1); }}><option value="">Mọi loại giao dịch</option><option value="WALLET_TOPUP">Nạp ví</option><option value="VIP_PLAN">Gói VIP</option><option value="TEACHING_PACKAGE">Gói khóa học</option></select><ChevronDown size={14} /></label></div>
        {ordersLoading ? <div className="vpa-state"><LoaderCircle className="vpa-spin" size={22} />Đang tải giao dịch…</div> : orders.length ? <div className="vpa-table-wrap"><table className="vpa-table"><thead><tr><th>Đơn / Học viên</th><th>Loại giao dịch</th><th>Số tiền</th><th>Trạng thái</th><th>Thời gian</th><th /></tr></thead><tbody>{orders.map(order => <tr key={order.id}><td><strong>{order.orderCode}</strong><small>{order.userDisplayName} · {order.userEmail}</small></td><td><span className="vpa-product-type">{order.targetType === 'WALLET_TOPUP' ? 'Nạp ví' : order.targetType === 'VIP_PLAN' ? 'Gói VIP' : 'Khóa học'}</span><small>{order.targetTitle}</small></td><td className="vpa-amount">{formatVnd(order.amountVnd)}</td><td><span className={`vpa-status vpa-status--${order.status.toLowerCase()}`}>{statusLabel(order)}</span></td><td>{dateTime(order.createdAt)}</td><td><button className="vpa-row-action" type="button" onClick={() => void openOrderDetail(order)}>Chi tiết <ArrowRight size={14} /></button></td></tr>)}</tbody></table></div> : !apiErrors.orders && <div className="vpa-state"><CreditCard size={23} /><strong>Chưa có giao dịch phù hợp</strong><span>Thay đổi bộ lọc hoặc tìm kiếm để xem giao dịch.</span></div>}
        <Pagination page={ordersPage} pageCount={pageCount(ordersTotal)} total={ordersTotal} noun="đơn" disabled={ordersLoading} onChange={setOrdersPage} />
      </section>}

      {tab === 'reconciliation' && <section className="vpa-tab-panel">
        <div className="vpa-panel-heading"><div><h2>Đối soát giao dịch SePay</h2><p>Kiểm tra giao dịch lệch tiền, trùng nội dung hoặc đến muộn.</p></div><span className="vpa-count">{bankTransactionsTotal.toLocaleString('vi-VN')} giao dịch</span></div>
        <div className="vpa-toolbar"><label className="vpa-search"><Search size={16} /><input aria-label="Tìm giao dịch SePay" placeholder="Tìm mã giao dịch, nội dung, tài khoản…" value={reconciliationSearch} onChange={event => { setReconciliationSearch(event.target.value); setBankTransactionsPage(1); }} /></label><label className="vpa-select"><Filter size={15} /><select aria-label="Lọc kết quả đối soát" value={matchStatus} onChange={event => { setMatchStatus(event.target.value); setBankTransactionsPage(1); }}><option value="">Mọi kết quả</option><option value="MATCHED">Khớp đơn</option><option value="AMOUNT_MISMATCH">Lệch số tiền</option><option value="LATE_PAYMENT_REVIEW">Giao dịch đến muộn</option><option value="DUPLICATE">Giao dịch trùng</option><option value="AMBIGUOUS_REFERENCE">Nội dung không rõ</option><option value="UNMATCHED">Chưa khớp</option></select><ChevronDown size={14} /></label></div>
        {bankTransactionsLoading ? <div className="vpa-state"><LoaderCircle className="vpa-spin" size={22} />Đang tải sổ SePay…</div> : visibleBankTransactions.length ? <div className="vpa-table-wrap"><table className="vpa-table"><thead><tr><th>Mã giao dịch SePay</th><th>Nội dung / Tài khoản</th><th>Loại</th><th>Số tiền</th><th>Kết quả</th><th>Thời gian</th><th /></tr></thead><tbody>{visibleBankTransactions.map(row => <tr key={row.providerTransactionId}><td><strong>{row.providerTransactionId}</strong><small>{row.referenceCode || 'Không có mã tham chiếu'}</small></td><td><span className="vpa-truncate">{row.content || 'Không có nội dung chuyển khoản'}</span><small>{row.bankAccountNumber || 'Không rõ tài khoản'}</small></td><td>{row.transferType === 'IN' ? 'Tiền vào' : row.transferType === 'OUT' ? 'Tiền ra' : row.transferType || '—'}</td><td className={row.transferType === 'IN' ? 'vpa-amount' : ''}>{formatVnd(row.amountVnd)}</td><td><span className={`vpa-status vpa-status--${row.matchStatus.toLowerCase()}`}>{row.matchStatus}</span></td><td>{dateTime(row.transactionAt || row.importedAt)}</td><td>{row.vietQrPaymentOrderId && <button className="vpa-row-action" type="button" onClick={() => void openOrderFromReconciliation(row.vietQrPaymentOrderId!)}>Mở đơn <ArrowRight size={14} /></button>}</td></tr>)}</tbody></table></div> : !apiErrors.reconciliation && <div className="vpa-state"><History size={23} /><strong>{bankTransactionsTotal ? 'Không có giao dịch khớp bộ lọc trên trang này' : 'Chưa có giao dịch đã đồng bộ từ SePay'}</strong><span>Dữ liệu chỉ hiển thị từ API đối soát.</span></div>}
        <Pagination page={bankTransactionsPage} pageCount={pageCount(bankTransactionsTotal)} total={bankTransactionsTotal} noun="giao dịch" disabled={bankTransactionsLoading} onChange={setBankTransactionsPage} />
      </section>}

      {tab === 'withdrawals' && <section className="vpa-tab-panel">
        <div className="vpa-panel-heading"><div><h2>Yêu cầu rút tiền</h2><p>Duyệt, từ chối hoặc xác nhận chuyển khoản thủ công.</p></div><span className="vpa-count">{withdrawalsTotal.toLocaleString('vi-VN')} yêu cầu</span></div>
        <div className="vpa-toolbar"><label className="vpa-select"><Filter size={15} /><select aria-label="Lọc trạng thái yêu cầu rút" value={withdrawalStatus} onChange={event => { setWithdrawalStatus(event.target.value); setWithdrawalsPage(1); }}><option value="">Mọi trạng thái</option><option value="PENDING">Chờ duyệt</option><option value="APPROVED">Đã duyệt · chờ chuyển</option><option value="REJECTED">Từ chối</option><option value="COMPLETED">Hoàn tất</option></select><ChevronDown size={14} /></label></div>
        {withdrawalsLoading ? <div className="vpa-state"><LoaderCircle className="vpa-spin" size={22} />Đang tải yêu cầu rút…</div> : withdrawals.length ? <div className="vpa-table-wrap"><table className="vpa-table"><thead><tr><th>Người dùng</th><th>Tài khoản ngân hàng</th><th>Số tiền</th><th>Trạng thái</th><th>Tham chiếu / Lý do</th><th /></tr></thead><tbody>{withdrawals.map(item => <tr key={item.id}><td><strong>{item.userId}</strong><small>Yêu cầu {dateTime(item.createdAt)}</small></td><td><strong>{item.bankName} ({item.bankCode})</strong><small>{item.accountNumber} · {item.accountHolder}</small></td><td className="vpa-amount">{formatVnd(item.amountVnd)}</td><td><span className={withdrawalStatusClass(item.status)}>{withdrawalStatusLabel(item.status)}</span></td><td>{item.payoutTransactionReference || item.adminNote || '—'}</td><td><button className="vpa-row-action" type="button" onClick={() => setSelectedWithdrawal(item)}>Chi tiết <ArrowRight size={14} /></button></td></tr>)}</tbody></table></div> : !apiErrors.withdrawals && <div className="vpa-state"><Wallet size={23} /><strong>Chưa có yêu cầu rút tiền</strong><span>Yêu cầu mới sẽ xuất hiện tại đây.</span></div>}
        <Pagination page={withdrawalsPage} pageCount={pageCount(withdrawalsTotal)} total={withdrawalsTotal} noun="yêu cầu" disabled={withdrawalsLoading} onChange={setWithdrawalsPage} />
      </section>}
    </section>

    {configOpen && <div className="vpa-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) closeConfig(); }}><section className="vpa-modal" role="dialog" aria-modal="true" aria-labelledby="vpa-config-title">
      <button className="vpa-modal-close" type="button" aria-label="Đóng cấu hình" onClick={closeConfig} disabled={configBusy}><X size={19} /></button>
      <div className="vpa-modal-heading"><span className="vpa-modal-icon"><Landmark size={21} /></span><div><h2 id="vpa-config-title">Kết nối SePay</h2><p>Thiết lập thanh toán tự động</p></div></div>
      {connectionIsPresent && configMode === 'view' ? <>
        <div className="vpa-connected-card"><div className="vpa-connected-top"><h3>Kết nối SePay</h3><span className="vpa-connected-badge"><i />{sepay?.isReady ? 'Sẵn sàng thanh toán' : 'Chưa sẵn sàng thanh toán'}</span></div><div className="vpa-bank-account"><span className="vpa-bank-icon"><Landmark size={18} /></span><div><strong>{sepay?.bankName}</strong><span>{sepay?.accountHolder || 'Chủ tài khoản chưa được SePay cung cấp'}</span><span>•••• •••• {sepay?.accountNumber?.slice(-4)}</span></div><BadgeCheck size={18} /></div><div className="vpa-config-meta"><div><span>API Token</span><strong>{sepay?.maskedApiToken || '••••••••••••'}</strong></div><div><span>Chu kỳ đồng bộ</span><strong>30 giây</strong></div><div><span>Trạng thái đồng bộ</span><strong className={sepay?.isReady ? 'is-ready' : 'is-locked'}>{sepay?.isReady ? 'Hoạt động' : sepay?.livePollingAuthorized ? 'Chưa bật đồng bộ' : 'Đang khóa theo quyền triển khai'}</strong></div><div>{sepay?.lastSyncAt && <><span>Lần gần nhất</span><strong>{dateTime(sepay.lastSyncAt)}</strong></>}</div></div></div>
        <button className="vpa-change-token" type="button" onClick={() => { setApiToken(''); setConfigMode('token'); setConfigError(''); }}>Thay đổi API Token</button>
        <button className="vpa-change-token" type="button" disabled={configBusy} onClick={() => void disconnect()}>Ngắt kết nối</button>
        {configError && <div className="vpa-inline-error" role="alert"><AlertCircle size={16} />{configError}</div>}
      </> : <>
        {configMode === 'account' ? <>
          <p className="vpa-modal-copy">Token có {accountOptions.length} tài khoản đang hoạt động. Chọn tài khoản nhận thanh toán.</p>
          <div className="vpa-account-options" role="radiogroup" aria-label="Tài khoản ngân hàng nhận tiền">{accountOptions.map(account => <label className={selectedAccountKey === accountKey(account) ? 'is-selected' : ''} key={accountKey(account)}><input type="radio" name="sepay-account" value={accountKey(account)} checked={selectedAccountKey === accountKey(account)} onChange={() => setSelectedAccountKey(accountKey(account))} /><span className="vpa-bank-icon"><Landmark size={17} /></span><span><strong>{account.bankName}</strong><small>{account.accountHolder}</small><small>{account.accountNumber}</small></span><Check size={17} /></label>)}</div>
          <div className="vpa-account-actions"><button className="vpa-button-secondary" type="button" disabled={configBusy} onClick={() => { setConfigMode('token'); setConfigError(''); }}>Đổi Token</button><button className="vpa-primary-action" type="button" disabled={configBusy || !selectedAccountKey} onClick={() => { const account = accountOptions.find(item => accountKey(item) === selectedAccountKey); if (account) void connectAccount(account); }}>{configBusy ? <LoaderCircle className="vpa-spin" size={17} /> : <Check size={17} />}Kết nối tài khoản</button></div>
        </> : <>
          {connectionIsPresent && <div className="vpa-existing-connection"><span className="vpa-connected-badge"><i />Đang kết nối</span><span>{sepay?.bankName} · •••• {sepay?.accountNumber?.slice(-4)}</span></div>}
          <label className="vpa-token-field">API Token<div><KeyRound size={16} /><input autoFocus type="password" autoComplete="new-password" value={apiToken} onChange={event => { setApiToken(event.target.value); setConfigError(''); }} placeholder="Nhập API Token của SePay" /><EyeOff size={16} aria-hidden="true" /></div></label>
          <p className="vpa-token-helper">Hệ thống tự lấy tài khoản ngân hàng đã liên kết.</p>
          {configError && <div className="vpa-inline-error" role="alert"><AlertCircle size={16} />{configError}</div>}
          <button className="vpa-primary-action" type="button" disabled={configBusy || !apiToken.trim()} onClick={() => void validateToken()}>{configBusy ? <LoaderCircle className="vpa-spin" size={17} /> : <><KeyRound size={16} />{connectionIsPresent ? 'Kiểm tra Token mới' : 'Kết nối SePay'}</>}</button>
          <p className="vpa-token-security"><ShieldCheck size={14} />API Token được mã hóa và bảo mật</p>
        </>}
        {configError && configMode === 'account' && <div className="vpa-inline-error" role="alert"><AlertCircle size={16} />{configError}</div>}
      </>}
    </section></div>}

    {orderDetail && <div className="vpa-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setOrderDetail(null); }}><section className="vpa-modal vpa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="vpa-order-detail-title"><button className="vpa-modal-close" type="button" aria-label="Đóng chi tiết" onClick={() => setOrderDetail(null)}><X size={19} /></button><div className="vpa-modal-heading"><span className="vpa-modal-icon"><CreditCard size={20} /></span><div><small>CHI TIẾT GIAO DỊCH</small><h2 id="vpa-order-detail-title">{orderDetail.orderCode}</h2></div></div>{detailLoading ? <div className="vpa-state"><LoaderCircle className="vpa-spin" size={20} />Đang tải chi tiết…</div> : <><dl className="vpa-detail-list"><div><dt>Học viên</dt><dd>{orderDetail.userDisplayName} · {orderDetail.userEmail}</dd></div><div><dt>Sản phẩm</dt><dd>{orderDetail.targetTitle} · {orderDetail.targetType}</dd></div><div><dt>Số tiền</dt><dd>{formatVnd(orderDetail.amountVnd)}</dd></div><div><dt>Ngân hàng</dt><dd>{orderDetail.bankName} · {orderDetail.accountNumber}</dd></div><div><dt>Nội dung chuyển khoản</dt><dd>{orderDetail.transferContent}</dd></div><div><dt>Trạng thái</dt><dd><span className={`vpa-status vpa-status--${orderDetail.status.toLowerCase()}`}>{statusLabel(orderDetail)}</span></dd></div><div><dt>Thời điểm giao dịch</dt><dd>{dateTime(orderDetail.studentTransferredAt || orderDetail.createdAt)}</dd></div>{orderDetail.bankTransactionReference && <div><dt>Mã giao dịch ngân hàng</dt><dd>{orderDetail.bankTransactionReference}</dd></div>}{orderDetail.refundReference && <div><dt>Mã hoàn tiền</dt><dd>{orderDetail.refundReference}</dd></div>}{orderDetail.studentNote && <div><dt>Ghi chú học viên</dt><dd>{orderDetail.studentNote}</dd></div>}</dl>
        {(orderDetail.status === 'PENDING' || orderDetail.status === 'AWAITING_VERIFICATION') && <div className="vpa-automatic-note"><ShieldCheck size={16} />Giao dịch hợp lệ được SePay tự động xác nhận. Admin không duyệt thanh toán.</div>}
        {orderDetail.status === 'RECONCILE_DUPLICATE' && <><p className="vpa-section-note">Giao dịch trùng cần được đối chiếu với sao kê ngân hàng.</p><label className="vpa-form-field">Mã giao dịch ngân hàng<input maxLength={128} value={bankReference} onChange={event => setBankReference(event.target.value)} placeholder="Nhập mã tham chiếu thực tế" /></label><label className="vpa-form-field">Ghi chú đối soát<textarea rows={3} maxLength={500} value={anomalyNote} onChange={event => setAnomalyNote(event.target.value)} placeholder="Ghi lại kết quả kiểm tra" /></label><div className="vpa-modal-actions"><button className="vpa-button-secondary" type="button" onClick={() => setOrderAction({ order: orderDetail, action: 'reconcile-cancel' })}>Chưa nhận tiền · Đóng đơn</button><button className="vpa-button-primary" type="button" onClick={() => setOrderAction({ order: orderDetail, action: 'reconcile-refund' })}>Đã nhận trùng · Chờ hoàn</button></div></>}
        {orderDetail.status === 'REFUND_REQUIRED' && <><p className="vpa-section-note">Đã nhận khoản tiền bất thường. Sau khi hoàn tiền thủ công, ghi lại mã giao dịch thực tế.</p><label className="vpa-form-field">Mã giao dịch hoàn tiền<input maxLength={128} value={bankReference} onChange={event => setBankReference(event.target.value)} placeholder="Nhập mã giao dịch hoàn thực tế" /></label><label className="vpa-form-field">Ghi chú hoàn tiền<textarea rows={3} maxLength={500} value={anomalyNote} onChange={event => setAnomalyNote(event.target.value)} placeholder="Xác nhận đã hoàn tiền thủ công" /></label><button className="vpa-button-primary vpa-full-button" type="button" onClick={() => setOrderAction({ order: orderDetail, action: 'refund' })}>Xác nhận đã hoàn tiền</button></>}
        {apiErrors.detail && <div className="vpa-inline-error" role="alert">{apiErrors.detail}</div>}
      </>}</section></div>}

    {selectedWithdrawal && <div className="vpa-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setSelectedWithdrawal(null); }}><section className="vpa-modal vpa-detail-modal" role="dialog" aria-modal="true" aria-labelledby="vpa-withdrawal-title"><button className="vpa-modal-close" type="button" aria-label="Đóng chi tiết" onClick={() => setSelectedWithdrawal(null)}><X size={19} /></button><div className="vpa-modal-heading"><span className="vpa-modal-icon"><Wallet size={20} /></span><div><small>YÊU CẦU RÚT TIỀN</small><h2 id="vpa-withdrawal-title">{formatVnd(selectedWithdrawal.amountVnd)}</h2></div></div><dl className="vpa-detail-list"><div><dt>Người dùng</dt><dd>{selectedWithdrawal.userId}</dd></div><div><dt>Ngân hàng</dt><dd>{selectedWithdrawal.bankName} ({selectedWithdrawal.bankCode})</dd></div><div><dt>Số tài khoản</dt><dd>{selectedWithdrawal.accountNumber} · {selectedWithdrawal.accountHolder}</dd></div><div><dt>Trạng thái</dt><dd><span className={withdrawalStatusClass(selectedWithdrawal.status)}>{withdrawalStatusLabel(selectedWithdrawal.status)}</span></dd></div><div><dt>Tạo lúc</dt><dd>{dateTime(selectedWithdrawal.createdAt)}</dd></div>{selectedWithdrawal.reviewedAt && <div><dt>Duyệt lúc</dt><dd>{dateTime(selectedWithdrawal.reviewedAt)}</dd></div>}{selectedWithdrawal.payoutTransactionReference && <div><dt>Mã chuyển khoản</dt><dd>{selectedWithdrawal.payoutTransactionReference}</dd></div>}{selectedWithdrawal.adminNote && <div><dt>Lý do / ghi chú</dt><dd>{selectedWithdrawal.adminNote}</dd></div>}</dl><div className="vpa-modal-actions vpa-withdrawal-actions">{selectedWithdrawal.status === 'PENDING' && <><button className="vpa-button-secondary" type="button" onClick={() => { setWithdrawalReason(''); setWithdrawalAction({ item: selectedWithdrawal, action: 'reject' }); }}>Từ chối</button><button className="vpa-button-primary" type="button" onClick={() => { setWithdrawalReason(''); setWithdrawalAction({ item: selectedWithdrawal, action: 'approve' }); }}>Duyệt yêu cầu</button></>}{selectedWithdrawal.status === 'APPROVED' && <button className="vpa-button-primary" type="button" onClick={() => { setPayoutReference(''); setWithdrawalAction({ item: selectedWithdrawal, action: 'complete' }); }}>Xác nhận đã chuyển</button>}</div></section></div>}

    {orderAction && <div className="vpa-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !actionBusy) setOrderAction(null); }}><section className="vpa-modal vpa-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="vpa-order-action-title"><button className="vpa-modal-close" type="button" aria-label="Đóng" onClick={() => setOrderAction(null)} disabled={actionBusy}><X size={19} /></button><span className="vpa-modal-icon"><AlertCircle size={21} /></span><h2 id="vpa-order-action-title">{orderAction.action === 'reconcile-cancel' ? 'Đóng đơn chưa nhận tiền?' : orderAction.action === 'reconcile-refund' ? 'Chuyển sang chờ hoàn tiền?' : 'Xác nhận hoàn tiền?'}</h2><p>{orderAction.action === 'reconcile-cancel' ? `Xác nhận không có khoản tiền tương ứng cho đơn ${orderAction.order.orderCode}.` : orderAction.action === 'reconcile-refund' ? `Ghi nhận tiền trùng cho đơn ${orderAction.order.orderCode}; đơn sẽ được đưa vào hàng đợi hoàn thủ công.` : `Xác nhận đã hoàn tiền thủ công cho đơn ${orderAction.order.orderCode}.`}</p>{apiErrors.action && <div className="vpa-inline-error" role="alert">{apiErrors.action}</div>}<div className="vpa-modal-actions"><button className="vpa-button-secondary" type="button" disabled={actionBusy} onClick={() => setOrderAction(null)}>Quay lại</button><button className="vpa-button-primary" type="button" disabled={actionBusy} onClick={() => void processOrderAnomaly()}>{actionBusy ? <LoaderCircle className="vpa-spin" size={16} /> : <Check size={16} />}{actionBusy ? 'Đang cập nhật…' : 'Xác nhận xử lý'}</button></div></section></div>}

    {withdrawalAction && <div className="vpa-overlay" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget && !actionBusy) setWithdrawalAction(null); }}><section className="vpa-modal vpa-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="vpa-withdraw-action-title"><button className="vpa-modal-close" type="button" aria-label="Đóng" onClick={() => setWithdrawalAction(null)} disabled={actionBusy}><X size={19} /></button><span className="vpa-modal-icon"><Wallet size={21} /></span><h2 id="vpa-withdraw-action-title">{withdrawalAction.action === 'approve' ? 'Duyệt yêu cầu rút tiền' : withdrawalAction.action === 'reject' ? 'Từ chối yêu cầu rút tiền' : 'Xác nhận đã chuyển khoản'}</h2><p>{formatVnd(withdrawalAction.item.amountVnd)} · {withdrawalAction.item.bankName} · {withdrawalAction.item.accountNumber}</p>{withdrawalAction.action !== 'complete' ? <label className="vpa-form-field">{withdrawalAction.action === 'reject' ? 'Lý do từ chối' : 'Ghi chú duyệt'}<textarea rows={3} maxLength={500} required={withdrawalAction.action === 'reject'} value={withdrawalReason} onChange={event => setWithdrawalReason(event.target.value)} placeholder={withdrawalAction.action === 'reject' ? 'Nhập lý do để hoàn lại số dư khả dụng' : 'Ghi chú nội bộ (không bắt buộc)'} /></label> : <label className="vpa-form-field">Mã giao dịch chuyển khoản thực tế<input maxLength={128} required value={payoutReference} onChange={event => setPayoutReference(event.target.value)} placeholder="Nhập mã tham chiếu từ ngân hàng" /></label>}{apiErrors.action && <div className="vpa-inline-error" role="alert">{apiErrors.action}</div>}<div className="vpa-modal-actions"><button className="vpa-button-secondary" type="button" disabled={actionBusy} onClick={() => setWithdrawalAction(null)}>Hủy</button><button className="vpa-button-primary" type="button" disabled={actionBusy} onClick={() => void processWithdrawal()}>{actionBusy ? <LoaderCircle className="vpa-spin" size={16} /> : <Check size={16} />}{actionBusy ? 'Đang xử lý…' : 'Xác nhận'}</button></div></section></div>}
  </main>;
}

function Pagination({ page, pageCount, total, noun, disabled, onChange }: { page:number;pageCount:number;total:number;noun:string;disabled:boolean;onChange:(page:number)=>void }) {
  return <footer className="vpa-pagination"><span>{total.toLocaleString('vi-VN')} {noun} · Trang {page} / {pageCount}</span><div><button type="button" disabled={disabled || page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước"><ArrowLeft size={15} />Trước</button><button type="button" disabled={disabled || page >= pageCount} onClick={() => onChange(page + 1)} aria-label="Trang tiếp">Tiếp<ArrowRight size={15} /></button></div></footer>;
}

export default AdminVietQrPaymentsPage;
