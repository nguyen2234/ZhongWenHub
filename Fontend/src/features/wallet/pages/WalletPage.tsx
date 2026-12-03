import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, CircleHelp, Clock3, CreditCard, RefreshCw, Wallet as WalletIcon } from 'lucide-react';
import { subscriptionService, type UserSubscriptionSummaryDto } from '../../subscription/services/subscription.service';
import './wallet-page.css';

export function formatWalletCurrency(amount: number, currency = 'VND'): string {
  try {
    return new Intl.NumberFormat('vi-VN', {
      style: 'currency',
      currency,
      maximumFractionDigits: currency === 'VND' ? 0 : 2,
    }).format(amount);
  } catch {
    return `${new Intl.NumberFormat('vi-VN').format(amount)} ${currency}`;
  }
}

const formatDate = (value: string | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(date);
};

export function WalletPage() {
  const [summary, setSummary] = useState<UserSubscriptionSummaryDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadWallet = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // The existing subscription summary is the only student-scoped wallet read API.
      setSummary(await subscriptionService.getMySubscription());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Không thể tải số dư ví.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadWallet(); }, [loadWallet]);

  const money = (amount: number) => formatWalletCurrency(amount, summary?.walletCurrency || 'VND');

  if (loading) {
    return <main className="student-content-container wallet-page"><div className="wallet-state" role="status"><span className="wallet-spinner" />Đang tải thông tin ví…</div></main>;
  }

  if (error || !summary) {
    return <main className="student-content-container wallet-page"><section className="wallet-state wallet-state--error" role="alert"><WalletIcon size={24} /><h1>Chưa tải được ví</h1><p>{error || 'Không tìm thấy thông tin số dư.'}</p><button type="button" onClick={() => void loadWallet()}><RefreshCw size={15} />Thử lại</button></section></main>;
  }

  return (
    <main className="student-content-container wallet-page">
      <header className="wallet-heading">
        <div><p className="wallet-kicker">TÀI KHOẢN</p><h1>Ví của tôi</h1><p>Số dư được cập nhật từ hệ thống khi máy chủ xác nhận giao dịch.</p></div>
        <Link className="wallet-account-link" to="/profile">Quản lý tài khoản <ArrowRight size={16} /></Link>
      </header>

      <section className="wallet-overview" aria-label="Tổng quan ví">
        <div className="wallet-balance-panel">
          <div className="wallet-balance-top"><span className="wallet-icon-tile"><WalletIcon size={19} /></span><span>SỐ DƯ KHẢ DỤNG</span></div>
          <strong>{money(summary.walletBalanceVnd)}</strong>
          <p>Đơn vị tiền tệ: {summary.walletCurrency || 'VND'}</p>
          <div className="wallet-balance-actions">
            <button type="button" disabled aria-describedby="wallet-topup-explanation"><ArrowDownLeft size={16} />Nạp tiền</button>
            <Link to="/subscription"><CreditCard size={16} />Gói VIP</Link>
          </div>
        </div>
        <div className="wallet-summary-column">
          <article className="wallet-summary-row"><span className="wallet-summary-icon"><ArrowDownLeft size={17} /></span><div><span>Tổng tiền đã nạp</span><strong>Chưa có dữ liệu giao dịch</strong><small>API Student chưa cung cấp sổ nạp tiền.</small></div></article>
          <article className="wallet-summary-row"><span className="wallet-summary-icon wallet-summary-icon--out"><CreditCard size={17} /></span><div><span>Tổng tiền đã chi</span><strong>Chưa có dữ liệu giao dịch</strong><small>Số dư không cho biết tổng chi tiêu trước đây.</small></div></article>
          <article className="wallet-summary-row"><span className="wallet-summary-icon"><Clock3 size={17} /></span><div><span>Gói hiện tại</span><strong>{summary.effectivePlan || summary.plan || 'Chưa có thông tin gói'}</strong><small>{summary.isActive ? `Có hiệu lực đến ${formatDate(summary.endDate)}` : 'Không có gói trả phí đang hoạt động'}</small></div></article>
        </div>
      </section>

      <section className="wallet-content-grid">
        <article className="wallet-panel wallet-ledger-panel">
          <div className="wallet-panel-heading"><div><p className="wallet-kicker">SỔ TÀI KHOẢN</p><h2>Lịch sử giao dịch</h2></div><span className="wallet-unavailable-tag">Chưa có API</span></div>
          <div className="wallet-empty-ledger" role="status"><span><CircleHelp size={19} /></span><div><strong>Lịch sử chưa được cung cấp cho học viên</strong><p>Backend hiện không có API để tải danh sách, trạng thái, bộ lọc hoặc chi tiết giao dịch của ví Student.</p></div></div>
          <div className="wallet-ledger-footnote">Khi API được bổ sung, lịch sử sẽ hiển thị các giao dịch do máy chủ xác nhận. Không có giao dịch mẫu trong trang này.</div>
        </article>

        <aside className="wallet-side-panels">
          <article className="wallet-panel wallet-topup-panel">
            <div className="wallet-panel-heading"><div><p className="wallet-kicker">NẠP SỐ DƯ</p><h2>Thanh toán</h2></div><CreditCard size={19} /></div>
            <div className="wallet-topup-unavailable"><strong>Chưa thể nạp tiền trực tuyến</strong><p id="wallet-topup-explanation">Backend chưa có API tạo yêu cầu nạp, mã giao dịch, nội dung chuyển khoản, mã QR hoặc trạng thái thanh toán.</p><p>Số dư chỉ thay đổi sau khi máy chủ ghi nhận giao dịch.</p></div>
            <button className="wallet-disabled-action" type="button" disabled>Nạp tiền</button>
          </article>
          <article className="wallet-panel wallet-links-panel">
            <p className="wallet-kicker">SỬ DỤNG VÍ</p>
            <Link to="/subscription"><span><strong>Gói học VIP</strong><small>Nâng cấp hoặc gia hạn bằng số dư ví hiện có</small></span><ArrowRight size={16} /></Link>
            <Link to="/packages"><span><strong>Gói học cùng giáo viên</strong><small>Xem gói và gửi yêu cầu đăng ký</small></span><ArrowRight size={16} /></Link>
            <p className="wallet-package-note">Yêu cầu gói giáo viên hiện không trừ tiền ngay; giảng viên xác nhận bước tiếp theo.</p>
          </article>
        </aside>
      </section>
    </main>
  );
}

export default WalletPage;
