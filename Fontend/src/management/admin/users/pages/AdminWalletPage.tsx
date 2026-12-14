import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Search, X } from 'lucide-react';
import { adminWalletService, type AdminWalletAuditLog, type AdminWalletTransaction, type AdminWalletWithdrawal, type WalletReconciliationReport } from '../services/admin-wallet.service';
import './admin-wallet-page.css';

const fmt = (amount: number) => `${Math.abs(amount).toLocaleString('vi-VN')} ₫`;
const when = (value?: string | null) => { if (!value) return '—'; const date = new Date(value); return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(date); };
const dateFilter = (value: string, end = false) => { const date = new Date(`${value}T${end ? '23:59:59.999' : '00:00:00'}+07:00`); return Number.isNaN(date.getTime()) ? undefined : date.toISOString(); };

export function AdminWalletPage() {
  const [tab, setTab] = useState<'transactions' | 'withdrawals' | 'reconciliation' | 'audit'>('transactions');
  const [rows, setRows] = useState<AdminWalletTransaction[]>([]);
  const [auditRows, setAuditRows] = useState<AdminWalletAuditLog[]>([]);
  const [withdrawals, setWithdrawals] = useState<AdminWalletWithdrawal[]>([]);
  const [report, setReport] = useState<WalletReconciliationReport | null>(null);
  const [selected, setSelected] = useState<AdminWalletTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      if (tab === 'withdrawals') { const result=await adminWalletService.getWithdrawals(page,50); setWithdrawals(result.items); setTotal(result.totalItems); }
      else if (tab === 'reconciliation') setReport(await adminWalletService.getReconciliation());
      else if (tab === 'audit') {
        const result = await adminWalletService.getAuditLogs(page, 20);
        setAuditRows(result.items); setTotal(result.totalItems);
      } else {
        const result = await adminWalletService.getTransactions({ page, pageSize: 20, search: query || undefined, transactionType: type || undefined, status: status || undefined, from: from ? dateFilter(from) : undefined, to: to ? dateFilter(to, true) : undefined });
        setRows(result.items); setTotal(result.totalItems);
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể tải dữ liệu ví.'); }
    finally { setLoading(false); }
  }, [from, page, query, status, tab, to, type]);
  useEffect(() => { void load(); }, [load]);

  const openDetail = async (id: string) => {
    try { setSelected(await adminWalletService.getTransaction(id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Không thể tải chi tiết giao dịch.'); }
  };

  return <section className="admin-wallet-page">
    <header className="admin-wallet-page__heading"><div><p>QUẢN LÝ TÀI CHÍNH</p><h1>Giao dịch ví</h1><span>Theo dõi ledger, đối chiếu số dư và tra cứu chứng từ quản trị.</span></div><button type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15} />Làm mới</button></header>
    <nav className="admin-wallet-page__tabs" aria-label="Nội dung ví"><button className={tab === 'transactions' ? 'is-active' : ''} type="button" onClick={() => { setTab('transactions'); setPage(1); }}>Giao dịch</button><button className={tab === 'withdrawals' ? 'is-active' : ''} type="button" onClick={() => { setTab('withdrawals'); setPage(1); }}>Rút tiền</button><button className={tab === 'reconciliation' ? 'is-active' : ''} type="button" onClick={() => setTab('reconciliation')}>Đối chiếu số dư</button><button className={tab === 'audit' ? 'is-active' : ''} type="button" onClick={() => { setTab('audit'); setPage(1); }}>Audit API</button></nav>
    {tab === 'transactions' && <div className="admin-wallet-page__filters">
      <label className="admin-wallet-page__search"><Search size={15} /><span className="sr-only">Tìm giao dịch</span><input value={query} placeholder="Tên, email, mã tham chiếu hoặc lý do" onChange={e => { setQuery(e.target.value); setPage(1); }} /></label>
      <label><span>Loại giao dịch</span><select value={type} onChange={e => { setType(e.target.value); setPage(1); }}><option value="">Tất cả</option><option value="DEPOSIT">Nạp tiền</option><option value="ADMIN_ADJUST">Điều chỉnh</option><option value="SUBSCRIPTION_PURCHASE">Mua gói</option></select></label>
      <label><span>Trạng thái</span><select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}><option value="">Tất cả</option><option value="PENDING">Đang chờ</option><option value="COMPLETED">Hoàn tất</option><option value="FAILED">Thất bại</option><option value="EXPIRED">Hết hạn</option><option value="CANCELLED">Đã hủy</option></select></label>
      <label><span>Từ ngày</span><input type="date" value={from} max={to || undefined} onChange={e => { setFrom(e.target.value); setPage(1); }} /></label><label><span>Đến ngày</span><input type="date" value={to} min={from || undefined} onChange={e => { setTo(e.target.value); setPage(1); }} /></label>
    </div>}
    {error && <div className="admin-wallet-page__error" role="alert">{error}<button type="button" onClick={() => void load()}>Thử lại</button></div>}
    {loading ? <div className="admin-wallet-page__state" role="status">Đang tải dữ liệu…</div> : tab === 'withdrawals' ? withdrawals.length ? <><div className="admin-wallet-page__table-wrap"><table><thead><tr><th>Người dùng</th><th>Ngân hàng</th><th>Số tiền</th><th>Trạng thái</th><th>Tham chiếu chi trả / lý do</th><th>Thao tác</th></tr></thead><tbody>{withdrawals.map(item=><tr key={item.id}><td>{item.userId}</td><td>{item.bankName} ({item.bankCode})<small>{item.accountNumber} · {item.accountHolder}</small></td><td>{fmt(item.amountVnd)}</td><td>{item.status}</td><td>{item.payoutTransactionReference||item.adminNote||'—'}</td><td>{item.status==='PENDING'&&<><button type="button" onClick={()=>{const reason=window.prompt('Ghi chú duyệt (không bắt buộc)')||'';void adminWalletService.approveWithdrawal(item.id,reason).then(load).catch(e=>setError(e.message));}}>Duyệt</button><button type="button" onClick={()=>{const reason=window.prompt('Lý do từ chối');if(reason)void adminWalletService.rejectWithdrawal(item.id,reason).then(load).catch(e=>setError(e.message));}}>Từ chối</button></>}{item.status==='APPROVED'&&<button type="button" onClick={()=>{const ref=window.prompt('Mã giao dịch chuyển khoản thực tế');if(ref)void adminWalletService.completeWithdrawal(item.id,ref).then(load).catch(e=>setError(e.message));}}>Xác nhận đã chuyển</button>}</td></tr>)}</tbody></table></div><div className="admin-wallet-page__pagination"><span>{total.toLocaleString('vi-VN')} yêu cầu · Trang {page} / {Math.max(1, Math.ceil(total / 50))}</span><button type="button" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Trước</button><button type="button" disabled={page >= Math.ceil(total / 50)} onClick={() => setPage(n => n + 1)}>Tiếp</button></div></> : <div className="admin-wallet-page__state">Chưa có yêu cầu rút tiền.</div> : tab === 'reconciliation' ? report ? <>
      <div className="admin-wallet-page__metrics"><article><span>Ví đã kiểm tra</span><strong>{report.totalWalletsChecked}</strong></article><article><span>Khớp ledger</span><strong>{report.balancedCount}</strong></article><article><span>Cần rà soát</span><strong>{report.mismatchedCount}</strong></article><article><span>Thời điểm</span><strong>{when(report.checkedAtUtc)}</strong></article></div>
      <div className="admin-wallet-page__table-wrap"><table><thead><tr><th>Tài khoản</th><th>Số dư ví</th><th>Tổng ledger hoàn tất</th><th>Chênh lệch</th><th>Đang giữ / sổ giữ</th><th>Trạng thái</th></tr></thead><tbody>{report.items.map(item => <tr key={item.walletId}><td><strong>{item.userEmail}</strong><small>{item.userId}</small></td><td>{fmt(item.walletBalance)}</td><td>{fmt(item.ledgerCompletedSum)}</td><td className={item.discrepancy ? 'has-discrepancy' : ''}>{fmt(item.discrepancy)}</td><td className={item.reservedDiscrepancy ? 'has-discrepancy' : ''}>{fmt(item.reservedBalance)} / {fmt(item.ledgerReservedBalance)} · lệch {fmt(item.reservedDiscrepancy)}</td><td><span className={`admin-wallet-page__status ${item.isBalanced ? 'is-ok' : 'is-warning'}`}>{item.isBalanced ? 'Khớp' : 'Cần rà soát'}</span></td></tr>)}</tbody></table></div>{report.items.length === 0 && <div className="admin-wallet-page__state">Chưa có ví để đối chiếu.</div>}
    </> : <div className="admin-wallet-page__state">Không có báo cáo đối chiếu.</div> : tab === 'audit' ? auditRows.length ? <>
      <div className="admin-wallet-page__table-wrap"><table><thead><tr><th>Tài khoản</th><th>Hành động</th><th>Số dư trước → sau</th><th>Actor</th><th>Tham chiếu</th><th>Thời gian</th></tr></thead><tbody>{auditRows.map(row => <tr key={row.id}><td><strong>{row.targetUserEmail || '—'}</strong><small>{row.targetUserId || '—'}</small></td><td><strong>{row.action}</strong><small>{row.reason || '—'}</small></td><td>{row.beforeBalance != null ? fmt(row.beforeBalance) : '—'} → {row.afterBalance != null ? fmt(row.afterBalance) : '—'}</td><td><small>{row.actorId || 'Hệ thống'}</small></td><td><small>{row.transactionId || row.correlationId || '—'}</small></td><td>{when(row.timestampUtc)}</td></tr>)}</tbody></table></div>
      <div className="admin-wallet-page__pagination"><span>{total.toLocaleString('vi-VN')} kết quả · Trang {page} / {Math.max(1, Math.ceil(total / 20))}</span><button type="button" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Trước</button><button type="button" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage(n => n + 1)}>Tiếp</button></div>
    </> : <div className="admin-wallet-page__state">Chưa có bản ghi audit phù hợp.</div> : rows.length ? <>
      <div className="admin-wallet-page__table-wrap"><table><thead><tr><th>Tài khoản</th><th>Giao dịch</th><th>Số tiền</th><th>Số dư sau</th><th>Trạng thái</th><th>Thời gian</th><th /></tr></thead><tbody>{rows.map(row => <tr key={row.id}><td><strong>{row.userDisplayName}</strong><small>{row.userEmail}</small></td><td><strong>{row.transactionType}</strong><small>{row.referenceCode || row.reason}</small></td><td className={row.amount < 0 ? 'is-debit' : 'is-credit'}>{row.amount >= 0 ? '+' : '−'}{fmt(row.amount)}</td><td>{fmt(row.balanceAfter)}</td><td><span className="admin-wallet-page__status">{row.status}</span></td><td>{when(row.createdAt)}</td><td><button type="button" className="admin-wallet-page__detail" onClick={() => void openDetail(row.id)}>Chi tiết</button></td></tr>)}</tbody></table></div>
      <div className="admin-wallet-page__pagination"><span>{total.toLocaleString('vi-VN')} kết quả · Trang {page} / {Math.max(1, Math.ceil(total / 20))}</span><button type="button" disabled={page <= 1} onClick={() => setPage(n => n - 1)}>Trước</button><button type="button" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage(n => n + 1)}>Tiếp</button></div>
    </> : <div className="admin-wallet-page__state">Chưa có giao dịch phù hợp.</div>}
    {selected && <div className="admin-wallet-page__overlay" role="presentation" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null); }}><section className="admin-wallet-page__dialog" role="dialog" aria-modal="true" aria-labelledby="admin-wallet-detail-title"><header><div><p>CHI TIẾT LEDGER</p><h2 id="admin-wallet-detail-title">{selected.transactionType}</h2></div><button type="button" aria-label="Đóng chi tiết" onClick={() => setSelected(null)}><X size={18} /></button></header><dl><div><dt>Tài khoản</dt><dd>{selected.userDisplayName} · {selected.userEmail}</dd></div><div><dt>User ID</dt><dd>{selected.userId}</dd></div><div><dt>Mã giao dịch</dt><dd>{selected.id}</dd></div><div><dt>Tham chiếu</dt><dd>{selected.referenceCode || '—'}</dd></div><div><dt>Provider transaction</dt><dd>{selected.providerTransactionId || '—'}</dd></div><div><dt>Trạng thái</dt><dd>{selected.status}</dd></div><div><dt>Số tiền</dt><dd>{fmt(selected.amount)}</dd></div><div><dt>Số dư trước → sau</dt><dd>{fmt(selected.balanceBefore)} → {fmt(selected.balanceAfter)}</dd></div><div><dt>Người thực hiện</dt><dd>{selected.performedByAdminId || '—'}</dd></div><div><dt>Thời gian</dt><dd>{when(selected.createdAt)} · Hoàn tất {when(selected.completedAt)}</dd></div><div><dt>Lý do</dt><dd>{selected.reason || '—'}</dd></div></dl><footer><button type="button" onClick={() => setSelected(null)}>Đóng</button></footer></section></div>}
  </section>;
}
