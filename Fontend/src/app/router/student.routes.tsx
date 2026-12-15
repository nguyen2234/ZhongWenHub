import type { RouteObject } from 'react-router-dom';
import { Navigate, useLocation } from 'react-router-dom';
import { StudentLayout } from '../../layouts/StudentLayout';
import { StudentRouteGuard } from './StudentRouteGuard';
import { DashboardPage } from '../../features/dashboard';
import { LearningPathPage } from '../../features/learning-path';
import { PracticePage } from '../../features/practice';
import { VocabularyPage } from '../../features/vocabulary';
import { HskTextbookLessonPage } from '../../features/lesson';
import { DesignSystemShowcasePage } from '../../design-system';
import {
  StudentHomeworkListPage,
  StudentHomeworkDetailPage,
  StudentAssignmentRunnerPage,
  StudentHomeworkResultPage,
} from '../../features/homework';
import { AIExerciseGeneratorPage, DiagnosticAssessmentPage } from '../../features/ai';
import { AITutorWorkspacePage } from '../../features/ai-tutor';
import { GrammarPage } from '../../features/grammar';
import { MockExamsPage } from '../../features/mock-exams';
import { LearningGamesPage } from '../../features/games';
import { StudentClassDetailPage } from '../../features/classes/pages/StudentClassDetailPage';
import { StudentPackagesPage } from '../../features/classes/pages/StudentPackagesPage';

import { StudentNotificationsPage } from '../../features/notifications/pages/StudentNotificationsPage';
import { LearningResultsPage } from '../../features/results/pages/LearningResultsPage';
import { AILivePage } from '../../features/ai-live/pages/AILivePage';
import { AIGradingPage } from '../../features/ai-grading/pages/AIGradingPage';
import { AIAnalyticsPage } from '../../features/ai-analytics/pages/AIAnalyticsPage';
import { ProgressPage } from '../../features/progress/pages/ProgressPage';
import { LeaderboardPage } from '../../features/leaderboard/pages/LeaderboardPage';
import { AchievementsPage } from '../../features/achievements/pages/AchievementsPage';
import { ProfilePage } from '../../features/profile/pages/ProfilePage';
import { SettingsPage } from '../../features/settings/pages/SettingsPage';
import { SubscriptionPage } from '../../features/subscription/pages/SubscriptionPage';
import { WalletPage } from '../../features/wallet/pages/WalletPage';
import { StudentSupportPage } from '../../features/support/pages/StudentSupportPage';
import { VideoLibraryPage, VideoDetailPage } from '../../features/videos';
import { legacyLessonFocusRoutes } from './legacy-lesson-focus';

const LegacyStudentPackagesRedirect = () => {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: '/classes', search, hash }} replace />;
};

export const studentRoutes: RouteObject[] = [
  // Routes that do not use the standard student shell
  {
    element: <StudentRouteGuard applyThemeScope />,
    children: [
      {
        path: '/homework/:assignmentId/run',
        element: <StudentAssignmentRunnerPage />,
      },
    ],
  },
  // Standard Student Shell Routes (Header + Collapsible Sidebar + Content + Footer)
  {
    path: '/',
    element: <StudentRouteGuard />,
    children: [
      {
        element: <StudentLayout />,
        children: [
      {
        index: true,
        element: <Navigate to="/dashboard" replace />,
      },
      // A. TỔNG QUAN
      {
        path: 'dashboard',
        element: <DashboardPage />,
      },
      {
        path: 'learning-path',
        element: <LearningPathPage />,
      },
      // FE-6: HSK Digital Textbook with Scroll-Spy & Embedded Practice
      {
        path: 'lesson',
        element: <HskTextbookLessonPage />,
      },
      ...legacyLessonFocusRoutes,
      {
        path: 'lesson/:lessonId',
        element: <HskTextbookLessonPage />,
      },

      // B. HỌC TIẾNG TRUNG
      {
        path: 'vocabulary',
        element: <VocabularyPage />,
      },
      {
        path: 'grammar',
        element: <GrammarPage />,
      },

      // C. LUYỆN TẬP & KIỂM TRA
      {
        path: 'practice',
        element: <PracticePage />,
      },
      {
        path: 'mock-exams',
        element: <MockExamsPage />,
      },
      {
        path: 'games',
        element: <LearningGamesPage />,
      },
      {
        path: 'videos',
        element: <VideoLibraryPage />,
      },
      {
        path: 'videos/:videoId',
        element: <VideoDetailPage />,
      },

      // D. LỚP HỌC
      {
        path: 'classes',
        element: <StudentPackagesPage />,
      },
      {
        path: 'classes/:classId',
        element: <StudentClassDetailPage />,
      },
      {
        path: 'packages',
        element: <LegacyStudentPackagesRedirect />,
      },
      {
        path: 'notifications',
        element: <StudentNotificationsPage />,
      },
      {
        path: 'homework',
        element: <StudentHomeworkListPage />,
      },
      {
        path: 'homework/:assignmentId',
        element: <StudentHomeworkDetailPage />,
      },
      {
        path: 'homework/:assignmentId/result/:attemptId',
        element: <StudentHomeworkResultPage />,
      },
      {
        path: 'learning-results',
        element: <LearningResultsPage />,
      },
      {
        path: 'subscription',
        element: <SubscriptionPage />,
      },
      {
        path: 'wallet',
        element: <WalletPage />,
      },
      {
        path: 'support',
        element: <StudentSupportPage />,
      },

      // E. LUYỆN TẬP & TRỢ LÝ AI
      {
        path: 'ai-tutor',
        element: <AITutorWorkspacePage />,
      },
      {
        path: 'ai-live',
        element: <AILivePage />,
      },
      {
        path: 'conversation',
        element: <AILivePage />,
      },
      {
        path: 'ai-grading',
        element: <AIGradingPage />,
      },
      {
        path: 'ai-analytics',
        element: <AIAnalyticsPage />,
      },
      {
        path: 'ai-learning',
        element: <Navigate to="/learning-results?tab=competency" replace />,
      },
      {
        path: 'ai-exercises',
        element: <AIExerciseGeneratorPage />,
      },
      {
        path: 'diagnostic-assessment',
        element: <DiagnosticAssessmentPage />,
      },

      // F. THÀNH TÍCH
      {
        path: 'progress',
        element: <ProgressPage />,
      },
      {
        path: 'leaderboard',
        element: <LeaderboardPage />,
      },
      {
        path: 'achievements',
        element: <AchievementsPage />,
      },

      // G. CÁ NHÂN
      {
        path: 'profile',
        element: <ProfilePage />,
      },
      {
        path: 'settings',
        element: <SettingsPage />,
      },

      // HỆ THỐNG
      {
        path: 'design-system',
        element: <DesignSystemShowcasePage />,
      },
    ],
      },
    ],
  },
];
