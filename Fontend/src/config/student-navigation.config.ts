import type { ElementType } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  Languages,
  Dumbbell,
  Sparkles,
  TrendingUp,
  GraduationCap,
  BookText,
  Film,
  Award,
  User,
  Settings,
  Users,
  CheckCircle2,
  Trophy,
  Radio,
  FileCheck,
  BrainCircuit,
  ClipboardList,
  Gamepad2,
  MessageSquare,
  Wallet,
} from 'lucide-react';

export interface SecondaryFeatureItem {
  id: string;
  path: string;
  label: string;
  shortLabel?: string;
  icon?: ElementType;
  badge?: string;
}

export interface StudentNavItem {
  id: string;
  path: string;
  label: string;
  shortLabel?: string;
  icon: ElementType;
  badge?: string;
  badgeType?: 'primary' | 'streak' | 'danger' | 'ai' | 'success';
  activeMatchPaths: string[];
  secondaryFeatures: SecondaryFeatureItem[];
}

export interface StudentNavGroupItem {
  id: string;
  path: string;
  label: string;
  icon: ElementType;
  badge?: string;
  badgeType?: 'primary' | 'streak' | 'danger' | 'ai' | 'success';
  matchPrefixes?: string[];
}

export interface StudentNavCollapsibleGroup {
  id: string;
  groupTitle: string;
  items: StudentNavGroupItem[];
  defaultOpen?: boolean;
}

/**
 * 5 Collapsible Navigation Groups (Aligned with Student Portal Redesign)
 * 1. Nhóm Tổng quan
 * 2. Nhóm Khóa học
 * 3. Nhóm Kho kiến thức (Từ vựng & Ngữ pháp HSK 1–6)
 * 4. Nhóm Luyện tập
 * 5. Nhóm Cá nhân hóa
 */
export const HANBEEGO_STUDENT_NAV_GROUPS: StudentNavCollapsibleGroup[] = [
  // 1. Nhóm Tổng quan
  {
    id: 'overview',
    groupTitle: 'TỔNG QUAN',
    defaultOpen: true,
    items: [
      {
        id: 'dashboard',
        path: '/dashboard',
        label: 'Tổng quan',
        icon: LayoutDashboard,
        matchPrefixes: ['/dashboard', '/'],
      },
    ],
  },

  // 2. Nhóm Khóa học
  {
    id: 'courses',
    groupTitle: 'KHÓA HỌC',
    defaultOpen: true,
    items: [
      {
        id: 'beginner',
        path: '/learning-path',
        label: 'Lộ trình cá nhân',
        icon: GraduationCap,
      },
      {
        id: 'curriculum',
        path: '/learning-path?mode=hsk',
        label: 'Giáo trình HSK',
        icon: BookOpen,
        matchPrefixes: ['/lesson'],
      },
      {
        id: 'vocabulary',
        path: '/vocabulary',
        label: 'Từ vựng HSK',
        icon: Languages,
        matchPrefixes: ['/vocabulary'],
      },
      {
        id: 'grammar',
        path: '/grammar',
        label: 'Ngữ pháp HSK',
        icon: BookText,
        matchPrefixes: ['/grammar'],
      },
      {
        id: 'videos',
        path: '/videos',
        label: 'Học qua video',
        icon: Film,
        matchPrefixes: ['/videos'],
      },
    ],
  },

  // 3. Nhóm Luyện tập
  {
    id: 'practice-zone',
    groupTitle: 'LUYỆN TẬP',
    defaultOpen: true,
    items: [
      {
        id: 'practice',
        path: '/practice',
        label: 'Làm bài tập',
        icon: Dumbbell,
        matchPrefixes: ['/practice'],
      },
      {
        id: 'mock-exams',
        path: '/mock-exams',
        label: 'Thi thử HSK',
        icon: Award,
        matchPrefixes: ['/mock-exams'],
      },
      {
        id: 'conversation',
        path: '/conversation',
        label: 'Hội thoại AI',
        icon: MessageSquare,
        matchPrefixes: ['/conversation', '/ai-live'],
      },
      {
        id: 'ai-tutor',
        path: '/ai-tutor?mode=practice',
        label: 'Luyện nói với AI',
        icon: Sparkles,
        matchPrefixes: ['/ai-tutor'],
      },
    ],
  },

  // 4. Nhóm Học cùng giáo viên
  {
    id: 'learn-with-teacher',
    groupTitle: 'HỌC CÙNG GIÁO VIÊN',
    defaultOpen: true,
    items: [
      {
        id: 'teacher-packages',
        path: '/packages',
        label: 'Đăng ký lớp học',
        icon: GraduationCap,
        matchPrefixes: ['/packages'],
      },
      {
        id: 'my-classes',
        path: '/classes',
        label: 'Lớp học của tôi',
        icon: Users,
        matchPrefixes: ['/classes'],
      },
      {
        id: 'homework',
        path: '/homework',
        label: 'Bài tập được giao',
        icon: ClipboardList,
        matchPrefixes: ['/homework'],
      },
    ],
  },
  {
    id: 'learning-results',
    groupTitle: 'KẾT QUẢ HỌC TẬP',
    defaultOpen: true,
    items: [
      {
        id: 'learning-progress',
        path: '/progress',
        label: 'Tiến độ học tập',
        icon: TrendingUp,
        matchPrefixes: ['/progress'],
      },
      {
        id: 'learning-results-page',
        path: '/learning-results',
        label: 'Kết quả học tập',
        icon: CheckCircle2,
        matchPrefixes: ['/learning-results'],
      },
    ],
  },
];

/**
 * 6 Primary Modules mapping for backward-compatible routing / secondary bar
 */
export const STUDENT_MAIN_NAV_ITEMS: StudentNavItem[] = [
  {
    id: 'dashboard',
    path: '/dashboard',
    label: 'Trang chủ',
    shortLabel: 'Trang chủ',
    icon: LayoutDashboard,
    activeMatchPaths: ['/dashboard', '/'],
    secondaryFeatures: [],
  },
  {
    id: 'learning-path',
    path: '/learning-path',
    label: 'Học HSK',
    shortLabel: 'Học HSK',
    icon: BookOpen,
    activeMatchPaths: ['/learning-path', '/lesson', '/grammar'],
    secondaryFeatures: [
      { id: 'path', path: '/learning-path', label: 'Lộ trình HSK', icon: BookOpen },
      { id: 'lesson', path: '/lesson', label: 'Bài học', icon: GraduationCap, badge: 'Bài 8' },
      { id: 'grammar', path: '/grammar', label: 'Ngữ pháp', icon: BookText },
    ],
  },
  {
    id: 'vocabulary',
    path: '/vocabulary',
    label: 'Từ vựng',
    shortLabel: 'Từ vựng',
    icon: Languages,
    activeMatchPaths: ['/vocabulary'],
    secondaryFeatures: [
      { id: 'vocab-bank', path: '/vocabulary', label: 'Kho từ vựng & Flashcard', icon: Languages },
    ],
  },
  {
    id: 'practice',
    path: '/practice',
    label: 'Luyện tập',
    shortLabel: 'Luyện tập',
    icon: Dumbbell,
    activeMatchPaths: ['/practice', '/mock-exams', '/games', '/homework', '/classes'],
    secondaryFeatures: [
      { id: 'practice-center', path: '/practice', label: 'Trung tâm Luyện tập', icon: Dumbbell },
      { id: 'mock-exams', path: '/mock-exams', label: 'Thi thử HSK', icon: Award, badge: 'HSK 1-6' },
      { id: 'games', path: '/games', label: 'Trò chơi học tập', icon: Gamepad2 },
      { id: 'homework', path: '/homework', label: 'Bài tập được giao', icon: ClipboardList, badge: '2 mới' },
      { id: 'classes', path: '/classes', label: 'Lớp học của tôi', icon: Users },
    ],
  },
  {
    id: 'ai-tutor',
    path: '/ai-tutor',
    label: 'AI Tutor',
    shortLabel: 'AI Tutor',
    icon: Sparkles,
    badge: 'AI',
    badgeType: 'ai',
    activeMatchPaths: ['/ai-tutor', '/ai-live', '/ai-grading', '/ai-analytics', '/ai-learning', '/diagnostic-assessment'],
    secondaryFeatures: [
      { id: 'ai-chat', path: '/ai-tutor', label: 'AI Chat', icon: Sparkles },
      { id: 'ai-live', path: '/ai-live', label: 'AI Live Kippy', icon: Radio, badge: 'Live' },
      { id: 'ai-grading', path: '/ai-grading', label: 'AI Chấm bài', icon: FileCheck },
      { id: 'ai-analytics', path: '/ai-analytics', label: 'Phân tích AI', icon: BrainCircuit },
      { id: 'diagnostic-assessment', path: '/diagnostic-assessment', label: 'Khảo sát định vị HSK', icon: Sparkles, badge: 'Adaptive' },
    ],
  },
  {
    id: 'progress',
    path: '/progress',
    label: 'Tiến độ',
    shortLabel: 'Tiến độ',
    icon: TrendingUp,
    activeMatchPaths: ['/progress', '/learning-results', '/achievements', '/leaderboard'],
    secondaryFeatures: [
      { id: 'progress-overview', path: '/progress', label: 'Tiến độ học tập', icon: TrendingUp },
      { id: 'learning-results', path: '/learning-results', label: 'Kết quả học tập', icon: CheckCircle2 },
      { id: 'achievements', path: '/achievements', label: 'Thành tựu & Huy hiệu', icon: Award },
      { id: 'leaderboard', path: '/leaderboard', label: 'Bảng xếp hạng', icon: Trophy },
    ],
  },
];

/**
 * Account Menu Items
 */
export const ACCOUNT_MENU_ITEMS = [
  {
    id: 'wallet',
    path: '/wallet',
    label: 'Ví của tôi',
    icon: Wallet,
    description: 'Số dư và giao dịch tài khoản',
  },
  {
    id: 'profile',
    path: '/profile',
    label: 'Hồ sơ học viên',
    icon: User,
    description: 'Thông tin cá nhân & cấp độ HSK',
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'Cài đặt hệ thống',
    icon: Settings,
    description: 'Âm thanh, Pinyin & thông báo',
  },
  {
    id: 'classes',
    path: '/classes',
    label: 'Lớp học của tôi',
    icon: Users,
    description: 'Lớp học & giáo viên hướng dẫn',
  },
  {
    id: 'packages',
    path: '/packages',
    label: 'Gói dạy học',
    icon: BookOpen,
    description: 'Đăng ký gói học kèm với giảng viên',
  },
  {
    id: 'subscription',
    path: '/subscription',
    label: 'Gói học VIP',
    icon: Award,
    description: 'Nâng cấp gói Basic/Premium & quyền lợi',
  },
  {
    id: 'support',
    path: '/support',
    label: 'Hỗ trợ & Báo lỗi',
    icon: MessageSquare,
    description: 'Gửi yêu cầu hỗ trợ & theo dõi xử lý',
  },
];

export interface StudentNavGroup {
  id: string;
  groupTitle: string;
  items: StudentNavItem[];
}

export const STUDENT_NAV_GROUPS: StudentNavGroup[] = [
  {
    id: 'main',
    groupTitle: 'MENU CHÍNH',
    items: STUDENT_MAIN_NAV_ITEMS,
  },
];
