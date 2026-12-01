import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  ShieldAlert,
  ShieldCheck,
  KeyRound,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import type { UserDetail } from '../types/user.types';
import { adminUserService } from '../services/user.service';
import { StatusBadge, ToastNotification, type ToastMessage } from '../../../shared/components';
import {
  ResetPasswordModal,
  AdjustWalletModal,
  UpdateSubscriptionModal,
} from '../components';
import '../components/user-management.css';
import '../components/a03-detail.css';
import { A03ConfirmDialog } from '../components/A03ConfirmDialog';

const getRoleBadgeInfo = (roles?: string[]) => {
  const primaryRole = roles && roles.length > 0 ? roles[0].toUpperCase() : 'STUDENT';
  switch (primaryRole) {
    case 'ADMIN':
      return { label: 'Quản trị viên', variant: 'danger' as const, bg: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' };
    case 'TEACHER':
      return { label: 'Giáo viên', variant: 'primary' as const, bg: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' };
    case 'CONTENT_MANAGER':
      return { label: 'Quản lý nội dung', variant: 'warning' as const, bg: 'rgba(245, 158, 11, 0.1)', color: '#d97706' };
    case 'SUPPORT':
      return { label: 'Hỗ trợ viên', variant: 'info' as const, bg: 'rgba(13, 148, 136, 0.1)', color: '#0d9488' };
    case 'STUDENT':
    default:
      return { label: 'Học viên', variant: 'neutral' as const, bg: 'rgba(100, 116, 139, 0.1)', color: '#475569' };
  }
};

const getStatusVariant = (status: UserDetail['status']) => {
  switch (status) {
    case 'ACTIVE':
      return { variant: 'success' as const, label: 'Đang hoạt động' };
    case 'PENDING':
      return { variant: 'warning' as const, label: 'Chờ xác thực' };
    case 'LOCKED':
      return { variant: 'danger' as const, label: 'Tài khoản bị khóa' };
    case 'INACTIVE':
    default:
      return { variant: 'neutral' as const, label: 'Ngưng hoạt động' };
  }
};

const isWalletAndPlanEligible = (user: UserDetail) => {
  const primaryRole = (user.roles?.[0] || user.role || 'STUDENT').toUpperCase();
  return primaryRole === 'STUDENT' || primaryRole === 'TEACHER';
};

const isSoleAdmin = (user: UserDetail) => {
  return (
    user.email.toLowerCase() === 'admin@gmail.com' ||
    user.roles?.includes('ADMIN') ||
    user.role === 'ADMIN'
  );
};

export const AdminUserDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [user, setUser] = useState<UserDetail | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Modals state
  const [isResetPasswordOpen, setIsResetPasswordOpen] = useState(false);
  const [isAdjustWalletOpen, setIsAdjustWalletOpen] = useState(false);
  const [isUpdateSubOpen, setIsUpdateSubOpen] = useState(false);
  const [isConfirmLockOpen, setIsConfirmLockOpen] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const fetchUser = useCallback(async () => {
    if (!id) {
      setLoadError('Mã người dùng không hợp lệ.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setLoadError(null);
    try {
      const data = await adminUserService.getUserDetailAsync(id);
      setUser(data);
    } catch (err: any) {
      setLoadError(err?.message || 'Không tìm thấy người dùng hoặc lỗi kết nối.');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchUser();
  }, [fetchUser]);

  // Lock / Unlock Handlers
  const handleToggleLock = async () => {
    if (!user) return;
    if (isSoleAdmin(user)) {
      setToast({
        type: 'error',
        message: 'Không thể vô hiệu hóa tài khoản Quản trị viên duy nhất trong hệ thống.',
      });
      return;
    }

    try {
      let updated: UserDetail;
      if (user.status === 'LOCKED' || user.status === 'INACTIVE') {
        updated = await adminUserService.unlockUser(user.id);
        setToast({
          type: 'success',
          message: `Đã kích hoạt lại tài khoản ${user.name} thành công.`,
        });
      } else {
        updated = await adminUserService.lockUser(
          user.id,
          'Tài khoản bị tạm khóa theo yêu cầu kiểm tra của Quản trị viên.'
        );
        setToast({
          type: 'success',
          message: `Đã vô hiệu hóa tài khoản ${user.name}.`,
        });
      }
      setUser(updated);
      setIsConfirmLockOpen(false);
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err?.message || 'Không thể thay đổi trạng thái tài khoản.',
      });
    }
  };

  // Reset Password Handler
  const handleConfirmResetPassword = async (
    userIdOrPassword: string,
    newPassword?: string,
    confirmPassword?: string
  ) => {
    if (!user) return;
    const targetUserId = newPassword ? userIdOrPassword : user.id;
    const targetPassword = newPassword || userIdOrPassword;
    const targetConfirm = confirmPassword || targetPassword;

    try {
      const res = await adminUserService.resetPasswordAsync(targetUserId, {
        newPassword: targetPassword,
        confirmPassword: targetConfirm,
      });
      setToast({
        type: 'success',
        message: res.message || `Đã đặt lại mật khẩu cho tài khoản ${user.name} thành công!`,
      });
      setIsResetPasswordOpen(false);
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err?.message || 'Không thể đặt lại mật khẩu.',
      });
      throw err;
    }
  };

  // Adjust Wallet Handler
  const handleConfirmAdjustWallet = async (userId: string, amount: number, reason: string) => {
    try {
      const res = await adminUserService.adjustWalletBalanceAsync(userId, { amount, reason });
      setToast({
        type: 'success',
        message: res.message || 'Đã điều chỉnh số dư ví thành công!',
      });
      setIsAdjustWalletOpen(false);
      await fetchUser();
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err?.message || 'Không thể điều chỉnh số dư.',
      });
      throw err;
    }
  };

  // Update Subscription Handler
  const handleConfirmUpdateSubscription = async (userId: string, plan: string, durationMonths: number) => {
    try {
      const res = await adminUserService.updateSubscriptionPlanAsync(userId, {
        plan,
        durationMonths,
      });
      setToast({
        type: 'success',
        message: res.message || 'Đã cập nhật gói hội viên thành công!',
      });
      setIsUpdateSubOpen(false);
      await fetchUser();
    } catch (err: any) {
      setToast({
        type: 'error',
        message: err?.message || 'Không thể cập nhật gói.',
      });
      throw err;
    }
  };

  if (isLoading) {
    return (
      <div className="user-management-container" style={{ padding: '40px 0', textAlign: 'center' }}>
        <RefreshCw size={28} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 12px' }} />
        <p style={{ color: 'var(--muted)', fontSize: '14px' }}>Đang tải thông tin hồ sơ người dùng...</p>
      </div>
    );
  }

  if (loadError || !user) {
    return (
      <div className="user-management-container">
        <button
          type="button"
          className="ds-btn ds-btn-outline ds-btn-sm"
          onClick={() => navigate('/management/admin/users')}
          style={{ width: 'fit-content' }}
        >
          <ArrowLeft size={16} style={{ marginRight: '6px' }} />
          Quay lại danh sách
        </button>

        <div
          style={{
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            borderRadius: 'var(--radius-lg)',
            padding: '24px',
            textAlign: 'center',
            marginTop: '16px',
          }}
        >
          <AlertCircle size={36} style={{ color: '#dc2626', margin: '0 auto 10px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#991b1b', margin: '0 0 6px' }}>
            Không tìm thấy người dùng
          </h3>
          <p style={{ fontSize: '13px', color: '#7f1d1d', margin: '0 0 16px' }}>
            {loadError || 'Mã định danh người dùng không tồn tại hoặc đã bị xóa khỏi hệ thống.'}
          </p>
          <button
            type="button"
            className="ds-btn ds-btn-primary ds-btn-sm"
            onClick={() => navigate('/management/admin/users')}
          >
            Quay lại danh sách người dùng
          </button>
        </div>
      </div>
    );
  }

  const roleInfo = getRoleBadgeInfo(user.roles || (user.role ? [user.role] : undefined));
  const statusInfo = getStatusVariant(user.status);
  const eligible = isWalletAndPlanEligible(user);
  const adminAccount = isSoleAdmin(user);
  const isDeactivated = user.status === 'LOCKED' || user.status === 'INACTIVE';

  return <div className="a03-page">
    <header className="a03-heading"><div><button type="button" className="a03-back" onClick={() => navigate('/management/admin/users')}><ArrowLeft size={16} /> Danh sách người dùng</button><p className="a03-eyebrow">HỒ SƠ TÀI KHOẢN</p><h1>{user.name}</h1><div className="a03-subline"><span>{roleInfo.label}</span><StatusBadge label={statusInfo.label} variant={statusInfo.variant} size="sm" /><span>{user.email}</span></div></div><div className="a03-heading-actions"><button type="button" className="a03-button a03-primary" onClick={() => navigate(`/management/admin/users/${user.id}/edit`)}><Edit3 size={16} /> Chỉnh sửa</button>{!adminAccount && <button type="button" className={`a03-button ${isDeactivated ? '' : 'a03-danger'}`} onClick={() => setIsConfirmLockOpen(true)}>{isDeactivated ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}{isDeactivated ? 'Kích hoạt lại' : 'Vô hiệu hóa'}</button>}</div></header>
    {isDeactivated && <div className="a03-notice" role="status"><ShieldAlert size={18} /><div><strong>Tài khoản bị khóa hoặc ngưng hoạt động</strong><p>{user.lockReason || 'Tài khoản tạm khóa theo quyết định của Quản trị viên.'}{user.lockedAt && ` · ${user.lockedAt}`}</p></div></div>}
    <div className="a03-detail-grid"><div className="a03-detail-main">
      <section className="a03-section"><div className="a03-section-head"><h2>Thông tin tài khoản</h2></div><dl className="a03-data-grid"><div><dt>Mã người dùng</dt><dd className="a03-id">{user.id}</dd></div><div><dt>Họ và tên</dt><dd>{user.name}</dd></div><div><dt>Email</dt><dd>{user.email}</dd></div><div><dt>Vai trò</dt><dd>{roleInfo.label}</dd></div><div><dt>Trình độ HSK</dt><dd>{user.hskLevel}</dd></div><div><dt>Trạng thái</dt><dd>{statusInfo.label}</dd></div><div><dt>Tham gia</dt><dd>{user.joinedAt}</dd></div><div><dt>Hoạt động gần nhất</dt><dd>{user.lastActiveAt}</dd></div>{user.phone && <div><dt>Số điện thoại</dt><dd>{user.phone}</dd></div>}{user.notes && <div className="a03-wide"><dt>Ghi chú quản trị</dt><dd>{user.notes}</dd></div>}</dl></section>
      <section className="a03-section"><div className="a03-section-head"><h2>Dữ liệu học tập</h2></div><div className="a03-progress-label"><span>Tiến độ lộ trình HSK</span><strong>{user.learningSummary.progressPercentage}%</strong></div><div className="a03-progress"><span style={{width:`${user.learningSummary.progressPercentage}%`}} /></div><div className="a03-learning"><div><strong>{user.learningSummary.totalXp.toLocaleString('vi-VN')}</strong><span>Tổng điểm XP</span></div><div><strong>{user.learningSummary.streakDays}</strong><span>Chuỗi ngày học</span></div><div><strong>{user.learningSummary.completedLessons}/{user.learningSummary.totalLessons}</strong><span>Bài học hoàn thành</span></div><div><strong>{user.learningSummary.vocabularyMastered}</strong><span>Từ vựng thành thạo</span></div></div><p className="a03-secondary">Phiên học gần nhất · {user.learningSummary.lastStudySession}</p></section>
      {user.relatedClasses && user.relatedClasses.length > 0 && <section className="a03-section"><h2>Lớp học liên quan</h2><div className="a03-rows">{user.relatedClasses.map(item => <div key={item.id}><strong>{item.name}</strong><span>{item.status} · {item.studentCount} học viên</span></div>)}</div></section>}
      {user.teachingPackages && user.teachingPackages.length > 0 && <section className="a03-section"><h2>Gói dạy học</h2><div className="a03-rows">{user.teachingPackages.map(item => <div key={item.id}><strong>{item.title}</strong><span>{item.totalSessions} buổi · {item.enrollmentCount} đăng ký · {item.priceVnd.toLocaleString('vi-VN')} ₫</span></div>)}</div></section>}
      {user.subscriptionHistory && user.subscriptionHistory.length > 0 && <section className="a03-section"><h2>Lịch sử đăng ký gói</h2><div className="a03-rows">{user.subscriptionHistory.map(item => <div key={item.id}><strong>{item.plan}</strong><span>{new Date(item.startDate).toLocaleDateString('vi-VN')} · {item.status}</span></div>)}</div></section>}
      {user.supportTickets && user.supportTickets.length > 0 && <section className="a03-section"><h2>Yêu cầu hỗ trợ</h2><div className="a03-rows">{user.supportTickets.map(item => <div key={item.id}><strong>{item.ticketCode} · {item.subject}</strong><span>{item.priority} · {item.status}</span></div>)}</div></section>}
    </div><aside className="a03-detail-side">
      {eligible && <section className="a03-section"><div className="a03-section-head"><h2>Ví tài khoản</h2><button type="button" onClick={() => setIsAdjustWalletOpen(true)}>Điều chỉnh</button></div><strong className="a03-balance">{(user.walletBalance ?? 0).toLocaleString('vi-VN')} ₫</strong><p className="a03-secondary">Lịch sử giao dịch ({user.walletTransactions?.length || 0})</p>{user.walletTransactions?.length ? <div className="a03-rows">{user.walletTransactions.map(item => <div key={item.id}><strong>{item.reason || item.transactionType}</strong><span>{item.createdAt} · {item.amount >= 0 ? '+' : ''}{item.amount.toLocaleString('vi-VN')} ₫</span></div>)}</div> : <p className="a03-secondary">Chưa có giao dịch.</p>}</section>}
      {eligible && <section className="a03-section"><div className="a03-section-head"><h2>Gói hiện tại</h2><button type="button" onClick={() => setIsUpdateSubOpen(true)}>Thay đổi</button></div><strong className="a03-balance">{user.plan || 'Free'}</strong><dl className="a03-plan-dates"><div><dt>Bắt đầu</dt><dd>{user.planStartDate ? new Date(user.planStartDate).toLocaleDateString('vi-VN') : 'Chưa thiết lập'}</dd></div><div><dt>Hết hạn</dt><dd>{user.planEndDate ? new Date(user.planEndDate).toLocaleDateString('vi-VN') : 'Vô thời hạn'}</dd></div></dl></section>}
      <section className="a03-section"><h2>Bảo mật tài khoản</h2>{adminAccount ? <p className="a03-secondary">Tài khoản quản trị viên hệ thống sử dụng luồng bảo mật riêng.</p> : <button type="button" className="a03-button" onClick={() => setIsResetPasswordOpen(true)}><KeyRound size={16} /> Đặt lại mật khẩu</button>}</section>
    </aside></div>
    <ResetPasswordModal isOpen={isResetPasswordOpen} user={user} onClose={() => setIsResetPasswordOpen(false)} onConfirm={handleConfirmResetPassword} />
    <AdjustWalletModal isOpen={isAdjustWalletOpen} user={user} onClose={() => setIsAdjustWalletOpen(false)} onConfirm={handleConfirmAdjustWallet} />
    <UpdateSubscriptionModal isOpen={isUpdateSubOpen} user={user} onClose={() => setIsUpdateSubOpen(false)} onConfirm={handleConfirmUpdateSubscription} />
    <A03ConfirmDialog isOpen={isConfirmLockOpen} title={isDeactivated ? `Kích hoạt lại tài khoản ${user.name}?` : `Vô hiệu hóa tài khoản ${user.name}?`} message={isDeactivated ? 'Người dùng sẽ có thể đăng nhập trở lại và tiếp tục sử dụng hệ thống đào tạo ZhongWenHub.' : 'Tài khoản sẽ bị vô hiệu hóa (tạm khóa). Người dùng sẽ không thể đăng nhập cho đến khi được kích hoạt lại.'} confirmLabel={isDeactivated ? 'Kích hoạt lại tài khoản' : 'Vô hiệu hóa tài khoản'} cancelLabel="Hủy bỏ" isDestructive={!isDeactivated} onConfirm={handleToggleLock} onCancel={() => setIsConfirmLockOpen(false)} />
    <ToastNotification toast={toast} onClose={() => setToast(null)} />
  </div>;
};

export default AdminUserDetailPage;
