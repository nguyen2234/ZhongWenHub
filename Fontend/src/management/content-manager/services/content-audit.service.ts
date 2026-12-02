import { httpClient } from '../../../core/api/client/http-client';
import type { VersionSnapshot, QualityMetrics } from '../types/content-manager.types';

interface PagedResult<T> {
  items: T[];
  totalCount?: number;
}

interface RawLesson {
  id: string;
  title?: string;
  hanziTitle?: string;
  hskLevel?: number;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
  reviewedByName?: string;
}

interface RawVocab {
  id: string;
  hanzi?: string;
  pinyin?: string;
  meaningVi?: string;
  hskLevel?: number;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
}

interface RawGrammar {
  id: string;
  title?: string;
  code?: string;
  hskLevel?: number;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
}

interface RawEscalatedTicket {
  id: string;
  ticketCode: string;
  subject: string;
  status: string;
  isOverdue: boolean;
  createdAt: string;
  updatedAt?: string;
  resolvedAt?: string;
}

const EMPTY_METRICS: QualityMetrics = {
  totalItems: 0,
  publishedCount: 0,
  pendingReviewCount: 0,
  archivedCount: 0,
  accuracyRate: 100,
  avgResolutionHours: 0,
  newIssuesCount: 0,
  inProgressIssuesCount: 0,
  resolvedIssuesCount: 0,
  overdueIssuesCount: 0,
  hskDistribution: [1, 2, 3, 4, 5, 6].map((level) => ({
    level,
    count: 0,
    verifiedPercent: 0,
  })),
};

class ContentAuditService {
  private snapshots: VersionSnapshot[] = [];
  private metrics: QualityMetrics = { ...EMPTY_METRICS };

  async fetchAuditData(): Promise<{ snapshots: VersionSnapshot[]; metrics: QualityMetrics }> {
    const [lessonsRes, vocabsRes, grammarRes, issuesRes] = await Promise.allSettled([
      httpClient.get<PagedResult<RawLesson>>('/content/lessons?pageSize=100'),
      httpClient.get<PagedResult<RawVocab>>('/content/vocabularies?pageSize=100'),
      httpClient.get<PagedResult<RawGrammar>>('/content/grammar?pageSize=100'),
      httpClient.get<RawEscalatedTicket[]>('/support/tickets/escalated/content-manager'),
    ]);

    const lessons = lessonsRes.status === 'fulfilled' ? lessonsRes.value?.items ?? [] : [];
    const vocabs = vocabsRes.status === 'fulfilled' ? vocabsRes.value?.items ?? [] : [];
    const grammars = grammarRes.status === 'fulfilled' ? grammarRes.value?.items ?? [] : [];
    const issues = issuesRes.status === 'fulfilled' && Array.isArray(issuesRes.value) ? issuesRes.value : [];

    const lessonsTotal = lessonsRes.status === 'fulfilled' ? lessonsRes.value?.totalCount ?? lessons.length : 0;
    const vocabsTotal = vocabsRes.status === 'fulfilled' ? vocabsRes.value?.totalCount ?? vocabs.length : 0;
    const grammarTotal = grammarRes.status === 'fulfilled' ? grammarRes.value?.totalCount ?? grammars.length : 0;

    const allSampled = [
      ...lessons.map((l) => ({ hsk: l.hskLevel ?? 1, status: (l.status ?? 'DRAFT').toUpperCase() })),
      ...vocabs.map((v) => ({ hsk: v.hskLevel ?? 1, status: (v.status ?? 'PUBLISHED').toUpperCase() })),
      ...grammars.map((g) => ({ hsk: g.hskLevel ?? 1, status: (g.status ?? 'PUBLISHED').toUpperCase() })),
    ];

    const publishedSampled = allSampled.filter((x) => x.status === 'PUBLISHED').length;
    const pendingSampled = allSampled.filter((x) => x.status === 'PENDING_REVIEW').length;
    const archivedSampled = allSampled.filter((x) => x.status === 'ARCHIVED').length;

    const newIssuesCount = issues.filter((i) => i.status === 'NEW' || i.status === 'ESCALATED').length;
    const inProgressIssuesCount = issues.filter((i) => i.status === 'IN_PROGRESS' || i.status === 'REOPENED').length;
    const resolvedIssuesCount = issues.filter((i) => i.status === 'RESOLVED' || i.status === 'CLOSED').length;
    const overdueIssuesCount = issues.filter((i) => i.isOverdue).length;

    const resolvedWithTimes = issues.filter((i) => i.resolvedAt && i.createdAt);
    const avgResolutionHours =
      resolvedWithTimes.length > 0
        ? Math.round(
            (resolvedWithTimes.reduce(
              (acc, i) =>
                acc +
                Math.max(
                  0,
                  (new Date(i.resolvedAt!).getTime() - new Date(i.createdAt).getTime()) / 3600000
                ),
              0
            ) /
              resolvedWithTimes.length) *
              10
          ) / 10
        : 0;

    const hskDistribution = [1, 2, 3, 4, 5, 6].map((level) => {
      const itemsForLevel = allSampled.filter((x) => x.hsk === level);
      const count = itemsForLevel.length;
      const verified = itemsForLevel.filter((x) => x.status === 'PUBLISHED').length;
      return {
        level,
        count,
        verifiedPercent: count > 0 ? Math.round((verified / count) * 100) : 0,
      };
    });

    const totalItems = lessonsTotal + vocabsTotal + grammarTotal;
    const accuracyRate =
      allSampled.length > 0
        ? Math.round(((allSampled.length - issues.filter((i) => i.status !== 'CLOSED').length) / allSampled.length) * 1000) / 10
        : 100;

    this.metrics = {
      totalItems,
      publishedCount: publishedSampled,
      pendingReviewCount: pendingSampled,
      archivedCount: archivedSampled,
      accuracyRate: Math.max(0, Math.min(100, accuracyRate)),
      avgResolutionHours,
      newIssuesCount,
      inProgressIssuesCount,
      resolvedIssuesCount,
      overdueIssuesCount,
      hskDistribution,
    };

    const derivedSnapshots: VersionSnapshot[] = [
      ...lessons.slice(0, 20).map((l) => ({
        id: `lesson-${l.id}`,
        contentId: l.id,
        contentType: 'CURRICULUM_LESSON' as const,
        contentTitle: l.hanziTitle || l.title || `Bài học ${l.id.slice(0, 8)}`,
        version: 1,
        status: (l.status?.toUpperCase() as VersionSnapshot['status']) || 'DRAFT',
        changedBy: l.reviewedByName || 'Hệ thống',
        changedByRole: 'Quản lý học liệu',
        changeType: l.status?.toUpperCase() === 'PUBLISHED' ? ('PUBLISH' as const) : ('UPDATE' as const),
        summary: `Trạng thái hiện tại: ${l.status || 'DRAFT'} (HSK ${l.hskLevel ?? 1})`,
        timestamp: l.updatedAt || l.createdAt || new Date().toISOString(),
        snapshotPayload: { title: l.hanziTitle || l.title || '' },
      })),
      ...vocabs.slice(0, 20).map((v) => ({
        id: `vocab-${v.id}`,
        contentId: v.id,
        contentType: 'HSK_CHARACTER' as const,
        contentTitle: `${v.hanzi ?? ''} (${v.pinyin ?? ''})`,
        version: 1,
        status: (v.status?.toUpperCase() as VersionSnapshot['status']) || 'PUBLISHED',
        changedBy: 'Hệ thống',
        changedByRole: 'Quản lý học liệu',
        changeType: v.status?.toUpperCase() === 'PUBLISHED' ? ('PUBLISH' as const) : ('UPDATE' as const),
        summary: `Từ vựng HSK ${v.hskLevel ?? 1}: ${v.meaningVi ?? ''}`,
        timestamp: v.updatedAt || v.createdAt || new Date().toISOString(),
        snapshotPayload: { hanzi: v.hanzi ?? '', pinyin: v.pinyin ?? '', meaning: v.meaningVi ?? '' },
      })),
    ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    this.snapshots = derivedSnapshots;
    return { snapshots: [...this.snapshots], metrics: { ...this.metrics } };
  }

  getVersionSnapshots(contentId?: string): VersionSnapshot[] {
    if (!contentId) return [...this.snapshots];
    return this.snapshots.filter((s) => s.contentId === contentId);
  }

  getSnapshotById(id: string): VersionSnapshot | undefined {
    return this.snapshots.find((s) => s.id === id);
  }

  createSnapshot(snapshot: Omit<VersionSnapshot, 'id' | 'timestamp'>): VersionSnapshot {
    const newSnapshot: VersionSnapshot = {
      ...snapshot,
      id: `snap-${Date.now()}`,
      timestamp: new Date().toISOString(),
    };
    this.snapshots.unshift(newSnapshot);
    return newSnapshot;
  }

  async restoreVersion(contentId: string, targetVersion: number): Promise<VersionSnapshot> {
    const historical = this.snapshots.find(
      (s) => s.contentId === contentId && s.version === targetVersion
    );
    if (!historical) {
      throw new Error(`Không tìm thấy phiên bản v${targetVersion} của học liệu ${contentId}.`);
    }

    const payload = historical.snapshotPayload || {};
    if (historical.contentType === 'HSK_CHARACTER') {
      await httpClient.put(`/content/vocabularies/${contentId}`, {
        hanzi: payload.hanzi || historical.contentTitle,
        pinyin: payload.pinyin || '',
        meaningVi: payload.meaning || '',
      });
      await httpClient.put(`/content/vocabularies/${contentId}/review`, {
        status: 'PUBLISHED',
        reviewNotes: `Khôi phục xuất bản từ phiên bản v${targetVersion}`,
      });
    } else if (historical.contentType === 'GRAMMAR_POINT') {
      await httpClient.put(`/content/grammar/${contentId}`, {
        title: payload.title || historical.contentTitle,
        structure: payload.structure || '',
        explanationVi: payload.explanation || '',
      });
      await httpClient.put(`/content/grammar/${contentId}/review`, {
        status: 'PUBLISHED',
        reviewNotes: `Khôi phục xuất bản từ phiên bản v${targetVersion}`,
      });
    } else {
      await httpClient.put(`/content/lessons/${contentId}`, {
        title: payload.title || historical.contentTitle,
      });
      await httpClient.put(`/content/lessons/${contentId}/review`, {
        status: 'PUBLISHED',
        reviewNotes: `Khôi phục xuất bản từ phiên bản v${targetVersion}`,
      });
    }

    const restored: VersionSnapshot = {
      ...historical,
      id: `snap-restore-${Date.now()}`,
      version: targetVersion + 1,
      status: 'PUBLISHED',
      changeType: 'RESTORE',
      summary: `Đã khôi phục nội dung và xuất bản lại học liệu từ v${targetVersion}.`,
      timestamp: new Date().toISOString(),
    };
    this.snapshots.unshift(restored);
    return restored;
  }

  getQualityMetrics(): QualityMetrics {
    return { ...this.metrics };
  }
}

export const contentAuditService = new ContentAuditService();
