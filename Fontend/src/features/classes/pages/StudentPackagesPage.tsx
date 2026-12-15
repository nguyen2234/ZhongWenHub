import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight, BookOpen, CalendarDays, Check, Clock3, GraduationCap, LoaderCircle,
  PackageOpen, RefreshCw, Search, X,
} from 'lucide-react';
import type {
  TeachingPackageDto,
  TeachingPackageEnrollmentDto,
} from '../../../management/teacher/services/teaching-package.service';
import {
  findActivePackageEnrollment,
  studentTeachingPackagesService,
} from '../services/student-teaching-packages.service';
import './student-packages-page.css';
import { PaymentOrderDialog } from '../../payments/vietqr/PaymentOrderDialog';
import { vietQrPaymentService, type VietQrOrder } from '../../payments/vietqr/vietqr-payment.service';
import { StudentClassesPage } from './StudentClassesPage';
import { ClassPaymentDialog } from './ClassPaymentDialog';
import { walletService } from '../../wallet/services/wallet.service';

type View = 'catalog' | 'enrollments';

const formatMoney = (amount: number) => new Intl.NumberFormat('vi-VN').format(amount);

const formatHsk = (value: string) => {
  const level = value.match(/\d+/)?.[0];
  return level ? `HSK ${level}` : value;
};

const errorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const enrollmentLabel: Record<TeachingPackageEnrollmentDto['status'], string> = {
  PENDING: 'Đang chờ giảng viên phản hồi',
  APPROVED: 'Đã được chấp thuận',
  REJECTED: 'Chưa được chấp thuận',
};

export const StudentPackagesPage = () => {
  const [packages, setPackages] = useState<TeachingPackageDto[]>([]);
  const [enrollments, setEnrollments] = useState<TeachingPackageEnrollmentDto[]>([]);
  const [packagesLoading, setPackagesLoading] = useState(true);
  const [enrollmentsLoading, setEnrollmentsLoading] = useState(true);
  const [packagesError, setPackagesError] = useState<string | null>(null);
  const [enrollmentsError, setEnrollmentsError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const view: View = searchParams.get('tab') === 'mine' ? 'enrollments' : 'catalog';
  const setView = (next: View) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'enrollments') params.set('tab', 'mine');
    else params.delete('tab');
    setSearchParams(params);
  };
  const [query, setQuery] = useState('');
  const [hskFilter, setHskFilter] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<TeachingPackageDto | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detailAttempt, setDetailAttempt] = useState(0);
  const [studentNote, setStudentNote] = useState('');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [walletError, setWalletError] = useState<string | null>(null);
  const [paymentPrompt, setPaymentPrompt] = useState<'confirm' | 'topup' | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const topupAttempt = useRef<{ classId: string; amount: number; id: string } | null>(null);
  const topupForClass = useRef<{ orderId: string; classId: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paymentOrders, setPaymentOrders] = useState<VietQrOrder[]>([]);
  const [paymentOrder, setPaymentOrder] = useState<VietQrOrder | null>(null);
  const visiblePaymentOrderId = useRef<string | null>(null);
  useEffect(() => { visiblePaymentOrderId.current = paymentOrder?.id ?? null; }, [paymentOrder]);
  const [paymentHistoryOpen, setPaymentHistoryOpen] = useState(false);
  const [paymentHistoryLoading, setPaymentHistoryLoading] = useState(false);
  const [paymentHistoryError, setPaymentHistoryError] = useState<string | null>(null);
  const [paymentOrdersReady, setPaymentOrdersReady] = useState(false);
  const paymentKeys = useRef(new Map<string, string>());
  const submittingRef = useRef(false);

  const loadPackages = useCallback(async () => {
    setPackagesLoading(true);
    setPackagesError(null);
    try {
      setPackages(await studentTeachingPackagesService.listPublished());
    } catch (error) {
      setPackagesError(errorMessage(error, 'Không thể tải danh sách lớp học.'));
    } finally {
      setPackagesLoading(false);
    }
  }, []);

  const loadEnrollments = useCallback(async () => {
    setEnrollmentsLoading(true);
    setEnrollmentsError(null);
    try {
      setEnrollments(await studentTeachingPackagesService.listMyEnrollments());
    } catch (error) {
      setEnrollmentsError(errorMessage(error, 'Không thể tải yêu cầu đăng ký của bạn.'));
    } finally {
      setEnrollmentsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPackages();
    void loadEnrollments();
    void vietQrPaymentService.getMyOrders().then((response) => { setPaymentOrders(response.items); setPaymentOrdersReady(true); }).catch(() => { setPaymentOrders([]); setPaymentOrdersReady(false); });
  }, [loadPackages, loadEnrollments]);

  const openPackage = (packageId: string) => {
    setSelectedId(packageId);
    setDetail(null);
    setDetailError(null);
    setStudentNote('');
    setWalletBalance(null);
    setWalletError(null);
    setPaymentPrompt(null);
    setPaymentSuccess(false);
    setSubmitError(null);
  };

  const closePackage = useCallback(() => {
    if (submittingRef.current) return;
    setSelectedId(null);
    setDetail(null);
    setSubmitError(null);
    setPaymentPrompt(null);
  }, []);

  const refreshWallet = useCallback(async () => {
    try {
      const wallet = await walletService.getMyWallet();
      setWalletBalance(wallet.balanceVnd);
      setWalletError(null);
      return wallet.balanceVnd;
    } catch (error) {
      setWalletError(errorMessage(error, 'Không tải được số dư ví.'));
      return null;
    }
  }, []);

  useEffect(() => {
    if (selectedId) void refreshWallet();
  }, [selectedId, refreshWallet]);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(null);
    void studentTeachingPackagesService.getPublished(selectedId)
      .then((result) => { if (!cancelled) setDetail(result); })
      .catch((error) => { if (!cancelled) setDetailError(errorMessage(error, 'Không thể tải thông tin lớp học.')); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [selectedId, detailAttempt]);

  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !paymentPrompt && !paymentOrder && !paymentHistoryOpen) closePackage();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId, closePackage, paymentPrompt, paymentOrder, paymentHistoryOpen]);

  const filteredPackages = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('vi');
    return packages.filter((item) => {
      const matchesLevel = hskFilter === 'all' || item.hskLevelId === hskFilter;
      const searchText = `${item.title} ${item.teacherName} ${item.courseTitle ?? ''} ${item.description ?? ''}`.toLocaleLowerCase('vi');
      return matchesLevel && (!normalized || searchText.includes(normalized));
    });
  }, [packages, query, hskFilter]);

  const levels = useMemo(() => [...new Set(packages.map((item) => item.hskLevelId).filter(Boolean))], [packages]);
  const activeEnrollment = detail ? findActivePackageEnrollment(enrollments, detail.id) : null;
  const isOpenForEnrollment = detail != null && ['OPEN', 'PUBLISHED', 'APPROVED'].includes(detail.status);

  const startPayment = async () => {
    if (!detail || submittingRef.current) return;
    if (!paymentOrdersReady) { setSubmitError('Chưa kiểm tra được lịch sử thanh toán. Vui lòng tải lại trang.'); return; }
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const activePayment = paymentOrders.find(item => item.targetType === 'TEACHING_PACKAGE' && item.targetId === detail.id && ['PENDING', 'AWAITING_VERIFICATION'].includes(item.status));
      if (activePayment) { setPaymentOrder(activePayment); return; }
      const balance = await refreshWallet();
      if (balance !== null) setPaymentPrompt(balance >= detail.feeVnd ? 'confirm' : 'topup');
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  const createPackagePayment = async () => {
    if (!detail || submittingRef.current || enrollmentsLoading || enrollmentsError || activeEnrollment) return;
    if (!paymentOrdersReady) { setSubmitError('Chưa kiểm tra được lệnh thanh toán hiện có. Hãy tải lại trang trước khi tiếp tục.'); return; }
    const activePayment = paymentOrders.find((item) => item.targetType === 'TEACHING_PACKAGE' && item.targetId === detail.id && ['PENDING', 'AWAITING_VERIFICATION'].includes(item.status));
    if (activePayment) { setPaymentPrompt(null); setPaymentOrder(activePayment); return; }
    submittingRef.current = true; setSubmitting(true); setSubmitError(null);
    try {
      const keyScope = `${detail.id}:WALLET`;
      const idempotencyKey = paymentKeys.current.get(keyScope) ?? crypto.randomUUID();
      paymentKeys.current.set(keyScope, idempotencyKey);
      const created = await vietQrPaymentService.createOrder({ targetType: 'TEACHING_PACKAGE', targetId: detail.id, studentNote: studentNote.trim() || undefined, paymentMethod: 'WALLET', idempotencyKey });
      setPaymentOrders((previous) => [created, ...previous.filter((item) => item.id !== created.id)]);
      paymentKeys.current.delete(keyScope);
      setPaymentPrompt(null);
      if (created.status === 'CONFIRMED') {
        setPaymentSuccess(true);
        await Promise.all([loadEnrollments(), refreshWallet()]);
      } else setPaymentOrder(created);
    } catch (error) { setSubmitError(errorMessage(error, 'Không thể tạo lệnh thanh toán. Nội dung bạn nhập vẫn được giữ lại.')); }
    finally { submittingRef.current = false; setSubmitting(false); }
  };

  const createWalletTopup = async (amount: number) => {
    if (!detail || submittingRef.current || !Number.isSafeInteger(amount) || amount < 1 || amount > 100000000) return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const previous = topupAttempt.current;
      const previousOrder = previous && paymentOrders.find(order => order.targetId === previous.id);
      const retryable = !previousOrder || ['PENDING', 'AWAITING_VERIFICATION'].includes(previousOrder.status);
      const attempt = previous?.classId === detail.id && previous.amount === amount && retryable ? previous : { classId: detail.id, amount, id: crypto.randomUUID() };
      topupAttempt.current = attempt;
      const created = await vietQrPaymentService.createOrder({ targetType: 'WALLET_TOPUP', targetId: attempt.id, amountVnd: amount, paymentMethod: 'QR', idempotencyKey: attempt.id });
      topupForClass.current = { orderId: created.id, classId: detail.id };
      setPaymentOrders(previousOrders => [created, ...previousOrders.filter(item => item.id !== created.id)]);
      setPaymentPrompt(null);
      setPaymentOrder(created);
    } catch (error) {
      setSubmitError(errorMessage(error, 'Không thể tạo mã QR nạp ví. Vui lòng thử lại.'));
    } finally { submittingRef.current = false; setSubmitting(false); }
  };

  const enrollFreePackage = async () => {
    if (!detail || detail.feeVnd !== 0 || submittingRef.current || enrollmentsLoading || enrollmentsError || activeEnrollment) return;
    submittingRef.current = true; setSubmitting(true); setSubmitError(null);
    try {
      await studentTeachingPackagesService.enroll(detail.id, { note: studentNote });
      await loadEnrollments();
    } catch (error) { setSubmitError(errorMessage(error, 'Không thể ghi danh lớp học miễn phí.')); }
    finally { submittingRef.current = false; setSubmitting(false); }
  };

  const refreshPaymentOrder = useCallback(async (id: string) => {
    try {
      const updated = await vietQrPaymentService.getMyOrder(id);
      if (updated.status === 'CONFIRMED' && topupForClass.current?.orderId === id && topupForClass.current.classId === detail?.id) {
        const balance = await refreshWallet();
        // Keep polling until the new balance can be read.
        if (balance === null) return;
        topupForClass.current = null;
        topupAttempt.current = null;
        if (detail && visiblePaymentOrderId.current === id) {
          setPaymentOrder(null);
          setPaymentPrompt(balance >= detail.feeVnd ? 'confirm' : 'topup');
        }
      } else {
        setPaymentOrder(previous => previous?.id === id ? updated : previous);
        if (updated.status === 'CONFIRMED') await loadEnrollments();
      }
      setPaymentOrders(previous => previous.map(item => item.id === id ? updated : item));
    } catch { /* Keep the current order visible and retry on the next poll. */ }
  }, [detail, loadEnrollments, refreshWallet]);

  const openPaymentHistory = async () => {
    setPaymentHistoryOpen(true);
    setPaymentHistoryLoading(true); setPaymentHistoryError(null);
    try { setPaymentOrders((await vietQrPaymentService.getMyOrders()).items); setPaymentOrdersReady(true); }
    catch (error) { setPaymentHistoryError(errorMessage(error, 'Không thể tải lịch sử thanh toán.')); }
    finally { setPaymentHistoryLoading(false); }
  };

  return (
    <main className="student-content-container student-packages-page">
      <header className="packages-header">
        <div>
          <p className="packages-eyebrow">HỌC CÙNG GIẢNG VIÊN</p>
          <h1>Lớp học</h1>
          <p className="packages-intro">Khám phá lớp đang mở, theo dõi ghi danh và lịch học của bạn.</p>
        </div>
        <div className="packages-count" aria-live="polite">
          <strong>{packages.length}</strong><span>lớp đang mở</span>
          <button type="button" className="packages-button packages-button-secondary" onClick={() => void openPaymentHistory()}>Lịch sử thanh toán</button>
        </div>
      </header>

      <div className="packages-workspace">
        <div className="packages-tabs" role="tablist" aria-label="Lớp học">
          <button type="button" role="tab" aria-selected={view === 'catalog'} onClick={() => setView('catalog')}>
            Đang mở <span>{packages.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={view === 'enrollments'} onClick={() => setView('enrollments')}>
            Của tôi
          </button>
        </div>

        {view === 'catalog' ? (
          <>
            <div className="packages-toolbar" aria-label="Tìm và lọc lớp học">
              <label className="packages-search">
                <Search size={18} aria-hidden="true" />
                <span className="packages-sr-only">Tìm tên lớp, giáo viên hoặc giáo trình</span>
                <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Tìm tên lớp, giáo viên, giáo trình" />
              </label>
              <label className="packages-level-filter">
                <span>Cấp độ</span>
                <select value={hskFilter} onChange={(event) => setHskFilter(event.target.value)} aria-label="Lọc theo cấp độ HSK">
                  <option value="all">Tất cả cấp độ</option>
                  {levels.map((level) => <option key={level} value={level}>{formatHsk(level)}</option>)}
                </select>
              </label>
              {(query || hskFilter !== 'all') && <button className="packages-clear-filter" type="button" onClick={() => { setQuery(''); setHskFilter('all'); }}>Xóa lọc</button>}
            </div>

            {packagesError ? (
              <section className="packages-state packages-state-error" role="alert">
                <RefreshCw size={22} /><h2>Chưa thể tải lớp học</h2><p>{packagesError}</p>
                <button className="packages-button packages-button-secondary" type="button" onClick={() => void loadPackages()}>Thử lại</button>
              </section>
            ) : packagesLoading ? (
              <div className="packages-loading" role="status"><LoaderCircle size={22} className="packages-spin" />Đang tải các lớp được mở đăng ký…</div>
            ) : packages.length === 0 ? (
              <section className="packages-state"><PackageOpen size={24} /><h2>Chưa có lớp học đang mở</h2><p>Các lớp sẽ xuất hiện tại đây khi giảng viên công khai đăng ký.</p></section>
            ) : filteredPackages.length === 0 ? (
              <section className="packages-state"><Search size={22} /><h2>Không tìm thấy lớp phù hợp</h2><p>Thử thay đổi tên tìm kiếm hoặc cấp độ HSK.</p><button className="packages-button packages-button-secondary" type="button" onClick={() => { setQuery(''); setHskFilter('all'); }}>Xóa bộ lọc</button></section>
                  ) : (
              <div className="packages-grid">
                {filteredPackages.map((item) => {
                  const enrollment = findActivePackageEnrollment(enrollments, item.id);
                  const enrollmentUnknown = enrollmentsLoading || Boolean(enrollmentsError);
                  return (
                    <article className="package-card" key={item.id}>
                      <div className="package-card-topline"><span className="package-level">{formatHsk(item.hskLevelId)}</span><span className="package-teacher"><GraduationCap size={15} />{item.teacherName}</span></div>
                      <button className="package-title-button" type="button" onClick={() => openPackage(item.id)}><h2>{item.title}</h2><ArrowRight size={18} aria-hidden="true" /></button>
                      <p className="package-course">{item.courseTitle || 'Chưa liên kết giáo trình'}</p>
                      <div className="package-summary">
                        <div><span>Học phí</span><strong>{formatMoney(item.feeVnd)} <small>₫</small></strong></div>
                        <div><span>Thời lượng</span><strong>{item.totalSessions} <small>buổi</small></strong></div>
                      </div>
                      <div className="package-schedule"><CalendarDays size={16} /><span>{item.scheduleSummary || 'Lịch học được trao đổi với giảng viên'}</span></div>
                      <div className="package-card-actions">
                        {enrollment ? <span className="package-status package-status-pending">{enrollmentLabel[enrollment.status]}</span>
                          : <button className="packages-button packages-button-primary" type="button" disabled={enrollmentUnknown} onClick={() => openPackage(item.id)}>{enrollmentsError ? 'Không thể kiểm tra' : enrollmentsLoading ? 'Đang kiểm tra…' : 'Tìm hiểu & đăng ký'}</button>}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            {enrollmentsError && !packagesError && <div className="packages-inline-error" role="status">Chưa kiểm tra được yêu cầu hiện có nên tạm khóa đăng ký mới. <button type="button" onClick={() => void loadEnrollments()}>Tải lại yêu cầu</button></div>}
          </>
        ) : (
          <>
          <StudentClassesPage embedded />
          <details className="my-package-requests" open={Boolean(enrollmentsError) || enrollments.some((item) => item.status !== 'APPROVED')}>
            <summary>Lịch sử đăng ký ({enrollments.length})</summary>
            {enrollmentsError ? (
              <div className="packages-state packages-state-error" role="alert"><RefreshCw size={22} /><h2>Chưa thể tải yêu cầu</h2><p>{enrollmentsError}</p><button className="packages-button packages-button-secondary" type="button" onClick={() => void loadEnrollments()}>Thử lại</button></div>
            ) : enrollmentsLoading ? (
              <div className="packages-loading" role="status"><LoaderCircle size={22} className="packages-spin" />Đang tải yêu cầu đăng ký…</div>
            ) : enrollments.length === 0 ? (
              <div className="packages-state"><BookOpen size={24} /><h2>Bạn chưa gửi yêu cầu đăng ký</h2><p>Những yêu cầu bạn gửi sẽ được lưu tại đây để theo dõi phản hồi của giảng viên.</p><button className="packages-button packages-button-primary" type="button" onClick={() => setView('catalog')}>Khám phá lớp học</button></div>
            ) : (
              <div className="request-list">
                {enrollments.map((item) => (
                  <article className="request-row" key={item.id}>
                    <div className="request-row-icon"><GraduationCap size={19} /></div>
                    <div className="request-row-main"><div className="request-row-title"><h2>{item.packageTitle}</h2><span className={`package-status package-status-${item.status.toLowerCase()}`}>{enrollmentLabel[item.status]}</span></div><p>Giảng viên {item.teacherName} <span aria-hidden="true">·</span> {formatMoney(item.feeVnd)} ₫ <span aria-hidden="true">·</span> {item.totalSessions} buổi</p>{item.studentNote && <blockquote>Lời nhắn của bạn: {item.studentNote}</blockquote>}{item.teacherNote && <blockquote>Phản hồi: {item.teacherNote}</blockquote>}</div>
                    <div className="request-row-action">{item.status === 'APPROVED' && item.targetClassId ? <Link className="packages-button packages-button-secondary" to={`/classes/${encodeURIComponent(item.targetClassId)}`}>Mở lớp học <ArrowRight size={15} /></Link> : <span className="request-created">Gửi ngày {new Intl.DateTimeFormat('vi-VN', { dateStyle: 'medium' }).format(new Date(item.createdAt))}</span>}</div>
                  </article>
                ))}
              </div>
            )}
          </details>
          </>
        )}
      </div>

      {selectedId && (
        <div className="package-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closePackage(); }}>
          <section className="package-dialog" role="dialog" aria-modal="true" aria-labelledby="package-dialog-title">
            <header className="package-dialog-header"><div><p className="packages-eyebrow">THÔNG TIN LỚP HỌC</p><span>Thông tin được cung cấp bởi giảng viên</span></div><button type="button" className="package-dialog-close" aria-label="Đóng chi tiết lớp học" onClick={closePackage} disabled={submitting}><X size={20} /></button></header>
            {detailLoading ? <div className="packages-loading package-detail-loading" role="status"><LoaderCircle size={22} className="packages-spin" />Đang tải thông tin lớp…</div> : detailError ? <div className="packages-state packages-state-error"><RefreshCw size={22} /><h2>Chưa tải được chi tiết</h2><p>{detailError}</p><button className="packages-button packages-button-secondary" type="button" onClick={() => setDetailAttempt((attempt) => attempt + 1)}>Thử lại</button></div> : detail ? (
              <>
                <div className="package-dialog-content">
                  <div className="package-detail-meta"><span className="package-level">{formatHsk(detail.hskLevelId)}</span><span><GraduationCap size={16} />{detail.teacherName}</span></div>
                  <h1 id="package-dialog-title">{detail.title}</h1>
                  <p className="package-detail-description">{detail.description?.trim() || 'Giảng viên chưa thêm mô tả cho lớp học này.'}</p>
                  <div className="package-detail-facts"><div><BookOpen size={17} /><span>Giáo trình</span><strong>{detail.courseTitle || 'Chưa liên kết'}</strong></div><div><Clock3 size={17} /><span>Số buổi</span><strong>{detail.totalSessions} buổi</strong></div><div><CalendarDays size={17} /><span>Lịch dự kiến</span><strong>{detail.scheduleSummary || 'Trao đổi với giảng viên'}</strong></div><div><PackageOpen size={17} /><span>Học phí</span><strong>{formatMoney(detail.feeVnd)} ₫</strong></div></div>
                  {detail.assignmentTemplates.length > 0 && <section className="package-program"><h2>Nội dung chương trình</h2><p>Các nội dung được giảng viên đính kèm trong lớp.</p><ol>{detail.assignmentTemplates.map((entry, index) => <li key={`${entry.title}-${index}`}><span>{String(index + 1).padStart(2, '0')}</span><div><strong>{entry.title}</strong>{entry.description && <p>{entry.description}</p>}<small>{entry.durationMinutes} phút <span aria-hidden="true">·</span> Điểm đạt {entry.passScore}</small></div></li>)}</ol></section>}
                  {detail.feeVnd > 0 && <p className="package-payment-note">Học viên được ghi danh tự động sau khi thanh toán thành công.</p>}
                </div>
                <footer className="package-dialog-footer">
                  {paymentSuccess && <p className="package-form-note" role="status">Thanh toán thành công. Bạn đã được ghi danh lớp học.</p>}
                  {enrollmentsLoading ? <p className="package-form-note">Đang kiểm tra yêu cầu đăng ký hiện có…</p> : enrollmentsError ? <div className="package-form-error">Không kiểm tra được yêu cầu hiện có. <button type="button" onClick={() => void loadEnrollments()}>Thử lại</button></div> : activeEnrollment ? <div className="package-enrolled-state"><Check size={17} />{enrollmentLabel[activeEnrollment.status]}{activeEnrollment.status === 'APPROVED' && activeEnrollment.targetClassId && <Link to={`/classes/${encodeURIComponent(activeEnrollment.targetClassId)}`}>Mở lớp học</Link>}</div> : (
                    <div className="package-enroll-form">
                      <label htmlFor="package-student-note">Lời nhắn <span>(không bắt buộc)</span></label>
                      <textarea id="package-student-note" value={studentNote} maxLength={500} onChange={event => setStudentNote(event.target.value)} placeholder="Chia sẻ mục tiêu hoặc lưu ý cho giảng viên" rows={3} />
                      <div className={'package-enroll-form-bottom' + (detail.feeVnd > 0 ? ' has-payment' : '')}>
                        {detail.feeVnd > 0 ? <span className="package-wallet-balance">
                          {walletError ? <button type="button" onClick={() => void refreshWallet()}>Tải lại số dư ví</button> :
                            walletBalance === null ? 'Đang tải số dư ví…' : 'Số dư ví: ' + formatMoney(walletBalance) + ' ₫'}
                        </span> : <span>{studentNote.length}/500</span>}
                        <button className="packages-button packages-button-primary" type="button" disabled={submitting || !isOpenForEnrollment}
                          onClick={() => void (detail.feeVnd === 0 ? enrollFreePackage() : startPayment())}>
                          {submitting ? <><LoaderCircle size={16} className="packages-spin" />Đang xử lý</> :
                            <>{detail.feeVnd === 0 ? 'Ghi danh miễn phí' : 'Thanh toán'}</>}
                        </button>
                      </div>
                      {!isOpenForEnrollment && <p className="package-form-error">Lớp học này hiện không nhận ghi danh.</p>}
                      {submitError && <p className="package-form-error" role="alert">{submitError}</p>}
                    </div>
                  )}
                </footer>
              </>
            ) : null}
          </section>
        </div>
      )}
      {paymentPrompt && detail && walletBalance !== null && <ClassPaymentDialog key={paymentPrompt} mode={paymentPrompt}
        classTitle={detail.title} fee={detail.feeVnd} balance={walletBalance} busy={submitting} error={submitError}
        onClose={() => { if (!submitting) { setPaymentPrompt(null); setSubmitError(null); } }}
        onConfirm={() => void createPackagePayment()} onTopup={amount => void createWalletTopup(amount)} />}
      <PaymentOrderDialog order={paymentOrder} orders={paymentHistoryOpen ? paymentOrders : []} showHistory={paymentHistoryOpen} loading={paymentHistoryLoading} error={paymentHistoryError} onClose={() => { visiblePaymentOrderId.current = null; setPaymentOrder(null); setPaymentHistoryOpen(false); }} onRefreshOrder={refreshPaymentOrder} onSelectOrder={(order) => { setPaymentHistoryOpen(false); setPaymentOrder(order); }} />
    </main>
  );
};

export default StudentPackagesPage;
