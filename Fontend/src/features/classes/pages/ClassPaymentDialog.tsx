import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface Props {
  mode: 'confirm' | 'topup';
  classTitle: string;
  fee: number;
  balance: number;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onConfirm: () => void;
  onTopup: (amount: number) => void;
}

const money = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount) + ' ₫';

export function ClassPaymentDialog({ mode, classTitle, fee, balance, busy, error, onClose, onConfirm, onTopup }: Props) {
  const [amount, setAmount] = useState(String(Math.max(1, Math.ceil(fee - balance))));
  const value = Number(amount);
  const valid = amount.trim() !== '' && Number.isSafeInteger(value) && value >= 1 && value <= 100000000;

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) {
        event.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape, true);
    return () => window.removeEventListener('keydown', handleEscape, true);
  }, [busy, onClose]);

  return <div className="class-payment-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <section className="class-payment-dialog" role="dialog" aria-modal="true" aria-labelledby="class-payment-title">
      <header>
        <h2 id="class-payment-title">{mode === 'confirm' ? 'Xác nhận thanh toán' : 'Nạp tiền vào ví'}</h2>
        <button type="button" className="package-dialog-close" aria-label="Đóng" disabled={busy} onClick={onClose}><X size={18} /></button>
      </header>
      {mode === 'confirm' ? <>
        <p>Thanh toán lớp <strong>{classTitle}</strong> bằng số dư ví của bạn.</p>
        <dl><div><dt>Học phí</dt><dd>{money(fee)}</dd></div>
          <div><dt>Số dư sau thanh toán</dt><dd>{money(balance - fee)}</dd></div></dl>
      </> : <>
        <p>Số dư hiện tại chưa đủ học phí. Nhập số tiền bạn muốn nạp vào ví.</p>
        <form id="class-topup-form" onSubmit={e => { e.preventDefault(); if (valid && !busy) onTopup(value); }}>
          <label htmlFor="class-topup-amount">Số tiền nạp (VND)</label>
          <input id="class-topup-amount" type="number" min="1" max="100000000" step="1" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} autoFocus />
          <small>Còn thiếu {money(Math.max(0, fee - balance))} để thanh toán lớp.</small>
        </form>
      </>}
      {error && <p className="package-form-error" role="alert">{error}</p>}
      <footer>
        <button type="button" className="packages-button packages-button-secondary" disabled={busy} onClick={onClose}>Hủy</button>
        {mode === 'confirm'
          ? <button type="button" className="packages-button packages-button-primary" disabled={busy} onClick={onConfirm}>{busy ? 'Đang xử lý…' : 'Xác nhận thanh toán'}</button>
          : <button type="submit" form="class-topup-form" className="packages-button packages-button-primary" disabled={busy || !valid}>{busy ? 'Đang xử lý…' : 'Tạo mã QR'}</button>}
      </footer>
    </section>
  </div>;
}
