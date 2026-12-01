import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

import type { UserListItem } from '../types/user.types';
import './a03-detail.css';

export interface UpdateSubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: UserListItem | null;
  onConfirm: (userId: string, plan: string, durationMonths: number) => Promise<void>;
}

export const UpdateSubscriptionModal: React.FC<UpdateSubscriptionModalProps> = ({
  isOpen,
  onClose,
  user,
  onConfirm,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'Free' | 'Basic' | 'Premium'>('Free');
  const [durationMonths, setDurationMonths] = useState<number>(3);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && user) {
      const current = (user.plan as any) || 'Free';
      setSelectedPlan(['Free', 'Basic', 'Premium'].includes(current) ? current : 'Free');
      setDurationMonths(current === 'Free' ? 0 : 3);
      setError(null);
    }
  }, [isOpen, user]);

  if (!isOpen || !user) return null;

  const isApplicable =
    user.roles?.includes('STUDENT') ||
    user.roles?.includes('TEACHER') ||
    user.role === 'STUDENT' ||
    user.role === 'TEACHER';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isApplicable || isSubmitting) return;

    try {
      setIsSubmitting(true);
      setError(null);
      await onConfirm(user.id, selectedPlan, selectedPlan === 'Free' ? 0 : durationMonths);
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Không thể cập nhật gói sử dụng.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return <div className="a03-overlay" role="presentation"><div className="a03-dialog" role="dialog" aria-modal="true" aria-labelledby="update-sub-title"><header><div><p className="a03-eyebrow">GÓI ĐĂNG KÝ</p><h2 id="update-sub-title">Cập nhật gói</h2><span>{user.name} · Hiện tại: {user.plan || 'Free'}</span></div><button type="button" className="a03-close" onClick={onClose} aria-label="Đóng"><X size={18} /></button></header><form onSubmit={handleSubmit}><div className="a03-dialog-body">{error && <p className="a03-notice" role="alert">{error}</p>}{!isApplicable && <p className="a03-notice">Gói chỉ áp dụng cho học viên và giáo viên.</p>}<div className="a03-choice a03-choice-plans" role="group" aria-label="Chọn gói">{(['Free','Basic','Premium'] as const).map(plan => <button key={plan} type="button" className={selectedPlan === plan ? 'selected' : ''} onClick={() => setSelectedPlan(plan)} disabled={!isApplicable || isSubmitting}>{plan}</button>)}</div>{selectedPlan !== 'Free' && <label className="a03-field">Thời hạn<select value={durationMonths} onChange={event => setDurationMonths(Number(event.target.value))} disabled={!isApplicable || isSubmitting}><option value={1}>1 tháng (30 ngày)</option><option value={3}>3 tháng (Quý)</option><option value={6}>6 tháng (Bán niên)</option><option value={12}>12 tháng (1 năm)</option><option value={0}>Không giới hạn thời hạn</option></select></label>}</div><footer><button type="button" className="a03-button" onClick={onClose} disabled={isSubmitting}>Hủy</button><button type="submit" className="a03-button a03-primary" disabled={!isApplicable || isSubmitting}>{isSubmitting ? 'Đang xử lý…' : 'Cập nhật gói'}</button></footer></form></div></div>;
};

export default UpdateSubscriptionModal;
