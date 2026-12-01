import {
  LayoutDashboard,
  Users,
  GraduationCap,
  Headphones,
  ShieldCheck,
  BookOpen,
  FolderKanban,
  FileText,
  CheckSquare,
  LifeBuoy,
  BarChart3,
  Settings,
  Bot,
  Video,
  ShieldAlert,
  History,
  ClipboardList,
  Calendar,
  Package,
  ClipboardCheck,
  MessageSquare,
  Bell,
} from 'lucide-react';
import type { ManagementNavGroup } from '../types';

export const ADMIN_NAV_GROUPS: ManagementNavGroup[] = [
  {
    id: 'admin-overview',
    title: 'TỔNG QUAN',
    items: [
      {
        id: 'admin-dashboard',
        label: 'Dashboard Quản trị',
        path: '/management/admin/dashboard',
        icon: <LayoutDashboard size={17} />,
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'admin-user-mgmt',
    title: 'NGƯỜI DÙNG & TỔ CHỨC',
    items: [
      {
        id: 'admin-users',
        label: 'Quản lý người dùng',
        path: '/management/admin/users',
        icon: <Users size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-teachers',
        label: 'Đội ngũ Giáo viên',
        path: '/management/admin/teachers',
        icon: <GraduationCap size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-support-staff',
        label: 'Nhân viên hỗ trợ',
        path: '/management/admin/support-staff',
        icon: <Headphones size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-roles',
        label: 'Vai trò & Phân quyền',
        path: '/management/admin/roles',
        icon: <ShieldCheck size={17} />,
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'admin-ai-group',
    title: 'TRÍ TUỆ NHÂN TẠO',
    items: [
      {
        id: 'admin-ai-management',
        label: 'Trợ lý AI Tutor',
        path: '/management/admin/ai-management',
        icon: <Bot size={17} />,
        badge: 'AI',
        roles: ['ADMIN'],
      },
    ],
  },
  {
    id: 'admin-system',
    title: 'VẬN HÀNH & HỆ THỐNG',
    items: [
      {
        id: 'admin-support-requests',
        label: 'Hỗ trợ vận hành',
        path: '/management/admin/support-requests',
        icon: <LifeBuoy size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-vip-plans',
        label: 'Quản lý gói VIP',
        path: '/management/admin/vip-plans',
        icon: <BarChart3 size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-teaching-packages',
        label: 'Quản lý gói dạy học',
        path: '/management/admin/teaching-packages',
        icon: <BookOpen size={17} />,
        roles: ['ADMIN'],
      },
      {
        id: 'admin-settings',
        label: 'Cấu hình hệ thống',
        path: '/management/admin/settings',
        icon: <Settings size={17} />,
        roles: ['ADMIN'],
      },
    ],
  },
];

export const TEACHER_NAV_GROUPS: ManagementNavGroup[] = [
  {
    id: 'teacher-overview',
    title: 'TỔNG QUAN',
    items: [
      {
        id: 'teacher-dashboard',
        label: 'Tổng quan giảng dạy',
        path: '/management/teacher/dashboard',
        icon: <LayoutDashboard size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-calendar',
        label: 'Lịch giảng dạy',
        path: '/management/teacher/calendar',
        icon: <Calendar size={17} />,
        roles: ['TEACHER'],
      },
    ],
  },
  {
    id: 'teacher-teaching',
    title: 'QUẢN LÝ GIẢNG DẠY',
    items: [
      {
        id: 'teacher-classes',
        label: 'Quản lý lớp học',
        path: '/management/teacher/classes',
        icon: <FolderKanban size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-students',
        label: 'Quản lý học sinh',
        path: '/management/teacher/students',
        icon: <Users size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-packages',
        label: 'Gói dạy học',
        path: '/management/teacher/packages',
        icon: <Package size={17} />,
        roles: ['TEACHER'],
      },
    ],
  },
  {
    id: 'teacher-professional',
    title: 'NGHIỆP VỤ CHUYÊN MÔN',
    items: [
      {
        id: 'teacher-lessons',
        label: 'Soạn bài',
        path: '/management/teacher/lessons',
        icon: <BookOpen size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-assignments',
        label: 'Giao bài tập',
        path: '/management/teacher/assignments',
        icon: <CheckSquare size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-grading',
        label: 'Chấm điểm & nhận xét',
        path: '/management/teacher/grading',
        icon: <ClipboardCheck size={17} />,
        roles: ['TEACHER'],
      },
    ],
  },
  {
    id: 'teacher-ai',
    title: 'TRÍ TUỆ NHÂN TẠO',
    items: [
      {
        id: 'teacher-ai-analytics',
        label: 'AI Phân tích',
        path: '/management/teacher/ai-analytics',
        icon: <Bot size={17} />,
        roles: ['TEACHER'],
      },
    ],
  },
  {
    id: 'teacher-support',
    title: 'HỖ TRỢ',
    items: [
      {
        id: 'teacher-support-inbox',
        label: 'Hỗ trợ vận hành',
        path: '/management/teacher/support',
        icon: <LifeBuoy size={17} />,
        roles: ['TEACHER'],
      },
      {
        id: 'teacher-settings',
        label: 'Cài đặt cá nhân',
        path: '/management/teacher/settings',
        icon: <Settings size={17} />,
        roles: ['TEACHER'],
      },
    ],
  },
];

export const SUPPORT_NAV_GROUPS: ManagementNavGroup[] = [
  {
    id: 'support-overview',
    title: 'TỔNG QUAN',
    items: [
      {
        id: 'support-dashboard',
        label: 'Dashboard',
        path: '/management/support/dashboard',
        icon: <LayoutDashboard size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
    ],
  },
  {
    id: 'support-services',
    title: 'HỖ TRỢ KHÁCH HÀNG',
    items: [
      {
        id: 'support-tickets',
        label: 'Tất cả yêu cầu',
        path: '/management/support/tickets',
        icon: <LifeBuoy size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-my-tickets',
        label: 'Yêu cầu của tôi',
        path: '/management/support/my-tickets',
        icon: <ClipboardList size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-inbox',
        label: 'Hộp thư hỗ trợ',
        path: '/management/support/inbox',
        icon: <MessageSquare size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-escalations',
        label: 'Yêu cầu chuyển cấp',
        path: '/management/support/escalations',
        icon: <ShieldAlert size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
    ],
  },
  {
    id: 'support-knowledge',
    title: 'TRA CỨU VÀ KIẾN THỨC',
    items: [
      {
        id: 'support-users',
        label: 'Tra cứu người dùng',
        path: '/management/support/users',
        icon: <Users size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-kb',
        label: 'Kho kiến thức',
        path: '/management/support/knowledge-base',
        icon: <BookOpen size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-templates',
        label: 'Mẫu phản hồi',
        path: '/management/support/templates',
        icon: <FileText size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
    ],
  },
  {
    id: 'support-reports',
    title: 'BÁO CÁO',
    items: [
      {
        id: 'support-analytics',
        label: 'Thống kê hỗ trợ',
        path: '/management/support/analytics',
        icon: <BarChart3 size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
    ],
  },
  {
    id: 'support-personal',
    title: 'CÁ NHÂN',
    items: [
      {
        id: 'support-notifications',
        label: 'Thông báo',
        path: '/management/support/notifications',
        icon: <Bell size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
      {
        id: 'support-settings',
        label: 'Cài đặt cá nhân',
        path: '/management/support/settings',
        icon: <Settings size={17} />,
        roles: ['SUPPORT', 'ADMIN'],
      },
    ],
  },
];

export const CONTENT_MANAGER_NAV_GROUPS: ManagementNavGroup[] = [
  {
    id: 'cm-overview',
    title: 'TỔNG QUAN',
    items: [
      {
        id: 'cm-dashboard',
        label: 'Tổng quan',
        path: '/management/content-manager/dashboard',
        icon: <LayoutDashboard size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
    ],
  },
  {
    id: 'cm-repository',
    title: 'HỌC LIỆU & BIÊN TẬP',
    items: [
      {
        id: 'cm-hsk-repository',
        label: 'Kho HSK',
        path: '/management/content-manager/hsk-repository',
        icon: <BookOpen size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-curriculum',
        label: 'Giáo trình',
        path: '/management/content-manager/curriculum',
        icon: <FolderKanban size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-grammar',
        label: 'Ngữ pháp',
        path: '/management/content-manager/grammar',
        icon: <FileText size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-questions',
        label: 'Ngân hàng câu hỏi',
        path: '/management/content-manager/question-bank',
        icon: <CheckSquare size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-exams',
        label: 'Kho đề thi',
        path: '/management/content-manager/exams',
        icon: <ClipboardList size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-videos',
        label: 'Học liệu video',
        path: '/management/content-manager/videos',
        icon: <Video size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
    ],
  },
  {
    id: 'cm-governance',
    title: 'KIỂM DUYỆT & VẬN HÀNH',
    items: [
      {
        id: 'cm-moderation',
        label: 'Kiểm duyệt & Xuất bản',
        path: '/management/content-manager/moderation',
        icon: <ShieldCheck size={17} />,
        badge: 7,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-issues',
        label: 'Báo cáo lỗi học liệu (Support)',
        path: '/management/content-manager/issues',
        icon: <ShieldAlert size={17} />,
        badge: 5,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-audit',
        label: 'Lịch sử phiên bản',
        path: '/management/content-manager/audit-history',
        icon: <History size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
      {
        id: 'cm-quality',
        label: 'Thống kê chất lượng',
        path: '/management/content-manager/quality-metrics',
        icon: <BarChart3 size={17} />,
        roles: ['CONTENT_MANAGER'],
      },
    ],
  },
];

export const getNavItemsForRole = (role: 'ADMIN' | 'TEACHER' | 'SUPPORT' | 'CONTENT_MANAGER') => {
  switch (role) {
    case 'CONTENT_MANAGER':
      return CONTENT_MANAGER_NAV_GROUPS.flatMap((g) => g.items);
    case 'TEACHER':
      return TEACHER_NAV_GROUPS.flatMap((g) => g.items);
    case 'SUPPORT':
      return SUPPORT_NAV_GROUPS.flatMap((g) => g.items);
    default:
      return ADMIN_NAV_GROUPS.flatMap((g) => g.items);
  }
};
