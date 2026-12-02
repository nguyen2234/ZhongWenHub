import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

import type { UserListItem } from '../types/user.types';
import './a03-detail.css';

export interface AdjustWalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserListItem | null;
  onConfirm: (userId: string, amount: number, reason: string) => Promise<void>;
}

export const AdjustWalletModal: React.FC<AdjustWalletModalProps> = ({
  isOpen,
  onClose,
  user,
  onConfirm,
}) => {
  const [adjustmentType, setAdjustmentType] = useState<'ADD' | 'DEDUCT'>('ADD');
  const [amountStr, setAmountStr] = useState<string>('50000');
  const [reason, setReason] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAdjustmentType('ADD');
      setAmountStr('50000');
      setReason('');
      setError(null);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const isApplicable =
    user.roles?.includes('STUDENT') ||
    user.roles?.includes('TEACHER') ||
    user.role === 'STUDENT' ||
    user.role === 'TEACHER';

  const currentBalance = user.walletBalance ?? 0;
  const rawAmount = parseFloat(amountStr) || 0;
  const signedAmount = adjustmentType === 'ADD' ? rawAmount : -rawAmount;
  const projectedBalance = currentBalance + signedAmount;
  const isNegative = projectedBalance < 0;
  const isValid = isApplicable && rawAmount > 0 && reason.trim().length >= 3 && !isNegative;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirm(user.id, signedAmount, reason.trim());
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Không thể điều chỉnh số dư ví.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return <div className="a03-overlay" role="presentation"><div className="a03-dialog" role="dialog" aria-modal="true" aria-labelledby="adjust-wallet-title"><header><div><p className="a03-eyebrow">VÍ TÀI KHOẢN</p><h2 id="adjust-wallet-title">Điều chỉnh số dư</h2><span>{user.name}</span></div><button type="button" className="a03-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button></header><form onSubmit={handleSubmit}><div className="a03-dialog-body"><div className="a03-balance-preview"><span>Số dư hiện tại</span><strong>{currentBalance.toLocaleString('vi-VN')} ₫</strong></div>{error && <p className="a03-notice" role="alert">{error}</p>}{!isApplicable && <p className="a03-notice">Ví chỉ áp dụng cho học viên và giáo viên.</p>}<div className="a03-choice" role="group" aria-label="Loại điều chỉnh"><button type="button" className={adjustmentType === 'ADD' ? 'selected' : ''} onClick={() => setAdjustmentType('ADD')}>Cộng số dư</button><button type="button" className={adjustmentType === 'DEDUCT' ? 'selected' : ''} onClick={() => setAdjustmentType('DEDUCT')}>Trừ số dư</button></div><label className="a03-field">Số tiền (₫)<input type="number" min="1" value={amountStr} onChange={event => setAmountStr(event.target.value)} disabled={!isApplicable || isSubmitting} /></label><label className="a03-field">Lý do điều chỉnh<textarea value={reason} onChange={event => setReason(event.target.value)} disabled={!isApplicable || isSubmitting} rows={3} /></label><div className="a03-balance-preview"><span>Số dư sau điều chỉnh</span><strong>{projectedBalance.toLocaleString('vi-VN')} ₫</strong></div>{isNegative && <p className="a03-notice">Số dư sau điều chỉnh không thể âm.</p>}</div><footer><button type="button" className="a03-button" onClick={onClose} disabled={isSubmitting}>Hủy</button><button type="submit" className="a03-button a03-primary" disabled={!isValid || isSubmitting}>{isSubmitting ? 'Đang xử lý…' : 'Xác nhận điều chỉnh'}</button></footer></form></div></div>;
};

export default AdjustWalletModal;
