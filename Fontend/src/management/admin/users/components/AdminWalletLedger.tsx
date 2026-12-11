import { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CalendarDays, CircleHelp, Search, Wallet } from 'lucide-react';
import type { WalletTransactionItem } from '../types/user.types';
import { filterWalletTransactions, summarizeWalletTransactions, walletTransactionLabel, type WalletLedgerPeriod, type WalletLedgerType } from './wallet-ledger-model';
import './admin-wallet-ledger.css';

interface AdminWalletLedgerProps {
  balance: number;
  transactions: WalletTransactionItem[];
  onAdjust: () => void;
}

const formatMoney = (amount: number) => `${Math.abs(amount).toLocaleString('vi-VN')} ₫`;
const formatDate = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
};

export function AdminWalletLedger({ balance, transactions, onAdjust }: AdminWalletLedgerProps) {
  const [type, setType] = useState<WalletLedgerType>('ALL');
  const [period, setPeriod] = useState<WalletLedgerPeriod>('ALL');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<WalletTransactionItem | null>(null);
  const totals = useMemo(() => summarizeWalletTransactions(transactions), [transactions]);
  const visible = useMemo(() => filterWalletTransactions(transactions, type, period, query), [transactions, type, period, query]);

  return <>
    <section className="admin-wallet-ledger a03-section" aria-labelledby="admin-wallet-title">
      <div className="admin-wallet-heading"><div><p className="admin-wallet-kicker">SỔ GIAO DỊCH</p><h2 id="admin-wallet-title">Ví tài khoản</h2></div><button type="button" className="admin-wallet-adjust" onClick={onAdjust}>Điều chỉnh số dư</button></div>
      <div className="admin-wallet-metrics">
        <div><span><Wallet size={14} />Số dư hiện tại</span><strong>{balance.toLocaleString('vi-VN')} ₫</strong></div>
        <div><span><ArrowDownLeft size={14} />Tổng tăng ghi nhận</span><strong>{totals.credited.toLocaleString('vi-VN')} ₫</strong></div>
        <div><span><ArrowUpRight size={14} />Tổng giảm ghi nhận</span><strong>{totals.debited.toLocaleString('vi-VN')} ₫</strong></div>
      </div>
      <div className="admin-wallet-filters" aria-label="Bộ lọc giao dịch ví">
        <label className="admin-wallet-search"><Search size={15} /><span className="sr-only">Tìm giao dịch</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm lý do, loại hoặc mã giao dịch" /></label>
        <label><span className="sr-only">Loại giao dịch</span><select value={type} onChange={(event) => setType(event.target.value as WalletLedgerType)}><option value="ALL">Mọi loại</option><option value="CREDIT">Ghi tăng</option><option value="DEBIT">Ghi giảm</option><option value="SUBSCRIPTION_PURCHASE">Mua gói VIP</option></select></label>
        <label className="admin-wallet-period"><CalendarDays size={14} /><span className="sr-only">Khoảng thời gian</span><select value={period} onChange={(event) => setPeriod(event.target.value as WalletLedgerPeriod)}><option value="ALL">Mọi thời điểm</option><option value="30D">30 ngày</option><option value="7D">7 ngày</option></select></label>
        <span className="admin-wallet-status-note"><CircleHelp size={14} />API chưa có trạng thái giao dịch</span>
      </div>
      {transactions.length === 0 ? <div className="admin-wallet-empty"><strong>Chưa có giao dịch ghi nhận</strong><span>Điều chỉnh số dư sẽ được ghi vào sổ giao dịch và kiểm toán.</span></div> : visible.length === 0 ? <div className="admin-wallet-empty"><strong>Không có giao dịch khớp bộ lọc</strong><span>Thay đổi điều kiện tìm kiếm hoặc khoảng thời gian.</span><button type="button" onClick={() => { setQuery(''); setType('ALL'); setPeriod('ALL'); }}>Xóa bộ lọc</button></div> : <>
        <div className="admin-wallet-table-wrap"><table className="admin-wallet-table"><thead><tr><th>Giao dịch</th><th>Thời gian</th><th>Số tiền</th><th>Số dư sau</th><th aria-label="Chi tiết" /></tr></thead><tbody>
          {visible.map((transaction) => <tr key={transaction.id}><td><strong>{walletTransactionLabel(transaction)}</strong><small>{transaction.reason || transaction.transactionType}</small></td><td>{formatDate(transaction.createdAt)}</td><td className={transaction.amount < 0 ? 'is-debit' : 'is-credit'}>{transaction.amount >= 0 ? '+' : '−'}{formatMoney(transaction.amount)}</td><td>{transaction.balanceAfter.toLocaleString('vi-VN')} ₫</td><td><button type="button" className="admin-wallet-detail" onClick={() => setSelected(transaction)}>Chi tiết</button></td></tr>)}
        </tbody></table></div>
        <div className="admin-wallet-mobile-list">{visible.map((transaction) => <button type="button" className="admin-wallet-mobile-row" key={transaction.id} onClick={() => setSelected(transaction)}><span><strong>{walletTransactionLabel(transaction)}</strong><small>{formatDate(transaction.createdAt)}</small><small>{transaction.reason || transaction.transactionType}</small></span><b className={transaction.amount < 0 ? 'is-debit' : 'is-credit'}>{transaction.amount >= 0 ? '+' : '−'}{formatMoney(transaction.amount)}</b></button>)}</div>
        <p className="admin-wallet-count">Hiển thị {visible.length} / {transactions.length} giao dịch · Số liệu tổng tăng/giảm tính từ ledger trả về.</p>
      </>}
    </section>
    {selected && <div className="admin-wallet-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}><section className="admin-wallet-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-wallet-detail-title"><header><div><p className="admin-wallet-kicker">CHI TIẾT GIAO DỊCH</p><h2 id="admin-wallet-detail-title">{walletTransactionLabel(selected)}</h2></div><button type="button" aria-label="Đóng chi tiết" onClick={() => setSelected(null)}>×</button></header><dl><div><dt>Mã giao dịch</dt><dd className="admin-wallet-mono">{selected.id}</dd></div><div><dt>Loại theo API</dt><dd>{selected.transactionType}</dd></div><div><dt>Số tiền</dt><dd className={selected.amount < 0 ? 'is-debit' : 'is-credit'}>{selected.amount >= 0 ? '+' : '−'}{formatMoney(selected.amount)}</dd></div><div><dt>Số dư trước</dt><dd>{selected.balanceBefore.toLocaleString('vi-VN')} ₫</dd></div><div><dt>Số dư sau</dt><dd>{selected.balanceAfter.toLocaleString('vi-VN')} ₫</dd></div><div><dt>Thời gian</dt><dd>{formatDate(selected.createdAt)}</dd></div><div><dt>Lý do</dt><dd>{selected.reason || '—'}</dd></div><div><dt>Trạng thái</dt><dd>API không cung cấp trường trạng thái.</dd></div></dl><footer><button type="button" onClick={() => setSelected(null)}>Đóng</button></footer></section></div>}
  </>;
}
