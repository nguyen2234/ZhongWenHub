import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Crown, X } from 'lucide-react';
import './vip-limit-notice.css';

interface LimitNotice {
  title?: string;
  message?: string;
}

export const VipLimitNotice: React.FC = () => {
  const navigate = useNavigate();
  const [notice, setNotice] = useState<LimitNotice | null>(null);

  useEffect(() => {
    const onLimit = (event: Event) => {
      const detail = (event as CustomEvent<LimitNotice>).detail;
      setNotice(detail ?? {});
    };
    window.addEventListener('zwh:vip-limit-reached', onLimit);
    return () => window.removeEventListener('zwh:vip-limit-reached', onLimit);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNotice(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [notice]);

  if (!notice) return null;
  return <div className="vip-limit-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setNotice(null); }}>
    <section className="vip-limit-dialog" role="dialog" aria-modal="true" aria-labelledby="vip-limit-title">
      <button className="vip-limit-close" type="button" aria-label="Đóng thông báo" onClick={() => setNotice(null)}><X size={18} /></button>
      <span className="vip-limit-icon"><Crown size={25} /></span>
      <h2 id="vip-limit-title">{notice.title === 'Tính năng chưa được mở khóa' ? 'Tính năng dành cho gói VIP' : 'Bạn đã dùng hết lượt'}</h2>
      <p>{notice.message || 'Bạn đã đạt hạn mức của tính năng này trong gói hiện tại.'}</p>
      <p className="vip-limit-hint">Nâng cấp gói để mở thêm tính năng và tiếp tục học không gián đoạn.</p>
      <div className="vip-limit-actions">
        <button type="button" className="vip-limit-secondary" onClick={() => setNotice(null)}>Để sau</button>
        <button type="button" className="vip-limit-primary" onClick={() => { setNotice(null); navigate('/subscription'); }}><Crown size={16} /> Xem gói VIP</button>
      </div>
    </section>
  </div>;
};
