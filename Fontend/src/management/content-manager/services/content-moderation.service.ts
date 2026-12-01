import { httpClient } from '../../../core/api/client/http-client';
import type {
  ModerationItem,
  ModerationStatus,
  ModerationContentType,
} from '../types/content-manager.types';

interface PagedResult<T> {
  items: T[];
}

interface RawLesson {
  id: string;
  title?: string;
  hanziTitle?: string;
  pinyinTitle?: string;
  hskLevel?: number;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
  reviewedByName?: string;
  reviewNotes?: string;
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
  structure?: string;
  explanationVi?: string;
  hskLevel?: number;
  status?: string;
  updatedAt?: string;
  createdAt?: string;
}

function normalizeStatus(raw?: string): ModerationStatus {
  const s = (raw || 'DRAFT').toUpperCase();
  if (s === 'PUBLISHED' || s === 'PENDING_REVIEW' || s === 'ARCHIVED') {
    return s;
  }
  return 'DRAFT';
}

class ContentModerationService {
  private items: ModerationItem[] = [];

  async fetchModerationItems(filters?: {
    status?: ModerationStatus;
    contentType?: ModerationContentType;
    hskLevel?: number;
    search?: string;
  }): Promise<ModerationItem[]> {
    const [lessonsRes, vocabsRes, grammarRes] = await Promise.allSettled([
      httpClient.get<PagedResult<RawLesson>>('/content/lessons?pageSize=100'),
      httpClient.get<PagedResult<RawVocab>>('/content/vocabularies?pageSize=100'),
      httpClient.get<PagedResult<RawGrammar>>('/content/grammar?pageSize=100'),
    ]);

    const mapped: ModerationItem[] = [];

    if (lessonsRes.status === 'fulfilled') {
      for (const l of lessonsRes.value?.items ?? []) {
        const title = l.hanziTitle || l.title || 'Bài học chưa đặt tên';
        mapped.push({
          id: `lesson:${l.id}`,
          contentId: l.id,
          contentType: 'CURRICULUM_LESSON',
          title,
          hskLevel: l.hskLevel ?? 1,
          authorName: l.reviewedByName || 'Giảng viên / Biên tập',
          authorRole: 'TEACHER',
          status: normalizeStatus(l.status),
          priority: 'MEDIUM',
          version: 1,
          submittedAt: l.createdAt || new Date().toISOString(),
          updatedAt: l.updatedAt || l.createdAt || new Date().toISOString(),
          reviewedBy: l.reviewedByName,
          reviewNotes: l.reviewNotes,
          changesSummary: l.reviewNotes || 'Bài học trong giáo trình HSK',
          previewData: {
            title,
            subtitle: l.pinyinTitle,
            hanzi: l.hanziTitle,
            pinyin: l.pinyinTitle,
          },
        });
      }
    }

    if (vocabsRes.status === 'fulfilled') {
      for (const v of vocabsRes.value?.items ?? []) {
        mapped.push({
          id: `vocab:${v.id}`,
          contentId: v.id,
          contentType: 'HSK_CHARACTER',
          title: `${v.hanzi ?? ''} (${v.pinyin ?? ''}) — ${v.meaningVi ?? ''}`,
          hskLevel: v.hskLevel ?? 1,
          authorName: 'Biên tập HSK',
          authorRole: 'CONTENT_MANAGER',
          status: normalizeStatus(v.status),
          priority: 'MEDIUM',
          version: 1,
          submittedAt: v.createdAt || new Date().toISOString(),
          updatedAt: v.updatedAt || v.createdAt || new Date().toISOString(),
          changesSummary: `Từ vựng HSK ${v.hskLevel ?? 1}`,
          previewData: {
            title: v.hanzi ?? '',
            hanzi: v.hanzi,
            pinyin: v.pinyin,
            meaning: v.meaningVi,
          },
        });
      }
    }

    if (grammarRes.status === 'fulfilled') {
      for (const g of grammarRes.value?.items ?? []) {
        mapped.push({
          id: `grammar:${g.id}`,
          contentId: g.id,
          contentType: 'GRAMMAR_POINT',
          title: g.title || g.code || 'Điểm ngữ pháp',
          hskLevel: g.hskLevel ?? 1,
          authorName: 'Biên tập HSK',
          authorRole: 'CONTENT_MANAGER',
          status: normalizeStatus(g.status),
          priority: 'MEDIUM',
          version: 1,
          submittedAt: g.createdAt || new Date().toISOString(),
          updatedAt: g.updatedAt || g.createdAt || new Date().toISOString(),
          changesSummary: g.structure || 'Điểm ngữ pháp HSK',
          previewData: {
            title: g.title || g.code || '',
            structure: g.structure,
            explanation: g.explanationVi,
          },
        });
      }
    }

    this.items = mapped.sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    return this.getModerationItems(filters);
  }

  getModerationItems(filters?: {
    status?: ModerationStatus;
    contentType?: ModerationContentType;
    hskLevel?: number;
    search?: string;
  }): ModerationItem[] {
    let result = [...this.items];
    if (filters?.status) {
      result = result.filter((item) => item.status === filters.status);
    }
    if (filters?.contentType) {
      result = result.filter((item) => item.contentType === filters.contentType);
    }
    if (filters?.hskLevel) {
      result = result.filter((item) => item.hskLevel === filters.hskLevel);
    }
    if (filters?.search?.trim()) {
      const q = filters.search.toLowerCase().trim();
      result = result.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.authorName.toLowerCase().includes(q) ||
          item.contentId.toLowerCase().includes(q)
      );
    }
    return result;
  }

  private resolveReviewEndpoint(item: ModerationItem): string {
    if (item.contentType === 'HSK_CHARACTER') {
      return `/content/vocabularies/${item.contentId}/review`;
    }
    if (item.contentType === 'GRAMMAR_POINT') {
      return `/content/grammar/${item.contentId}/review`;
    }
    return `/content/lessons/${item.contentId}/review`;
  }

  async approveAndPublish(id: string, notes = ''): Promise<ModerationItem> {
    const index = this.items.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Không tìm thấy học liệu với ID: ${id}`);
    const existing = this.items[index];

    await httpClient.put(this.resolveReviewEndpoint(existing), {
      status: 'PUBLISHED',
      reviewNotes: notes || 'Đã thẩm định và xuất bản.',
    });

    const now = new Date().toISOString();
    const updated: ModerationItem = {
      ...existing,
      status: 'PUBLISHED',
      reviewNotes: notes || 'Đã thẩm định và xuất bản.',
      publishedAt: now,
      updatedAt: now,
      rejectionReason: undefined,
    };
    this.items[index] = updated;
    return updated;
  }

  async rejectItem(id: string, reason: string): Promise<ModerationItem> {
    if (!reason.trim()) throw new Error('Bắt buộc cung cấp lý do từ chối để giáo viên chỉnh sửa.');
    const index = this.items.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Không tìm thấy học liệu với ID: ${id}`);
    const existing = this.items[index];

    await httpClient.put(this.resolveReviewEndpoint(existing), {
      status: 'DRAFT',
      reviewNotes: reason.trim(),
    });

    const updated: ModerationItem = {
      ...existing,
      status: 'DRAFT',
      rejectionReason: reason.trim(),
      updatedAt: new Date().toISOString(),
    };
    this.items[index] = updated;
    return updated;
  }

  async unpublishToDraft(id: string, reason: string): Promise<ModerationItem> {
    const index = this.items.findIndex((i) => i.id === id);
    if (index === -1) throw new Error(`Không tìm thấy học liệu với ID: ${id}`);
    const existing = this.items[index];

    await httpClient.put(this.resolveReviewEndpoint(existing), {
      status: 'DRAFT',
      reviewNotes: reason || 'Thu hồi về bản nháp để hiệu đính.',
    });

    const updated: ModerationItem = {
      ...existing,
      status: 'DRAFT',
      reviewNotes: reason || 'Thu hồi về bản nháp để hiệu đính.',
      updatedAt: new Date().toISOString(),
    };
    this.items[index] = updated;
    return updated;
  }

  async restoreItem(id: string): Promise<ModerationItem> {
    return this.approveAndPublish(id, 'Khôi phục xuất bản');
  }

  async selfPublish(payload: {
    contentId: string;
    contentType: ModerationContentType;
    title: string;
    hskLevel: number;
    previewData: ModerationItem['previewData'];
    changesSummary: string;
  }): Promise<ModerationItem> {
    if (payload.contentType === 'HSK_CHARACTER') {
      const created = await httpClient.post<{ id: string }>('/content/vocabularies', {
        hanzi: payload.previewData.hanzi || payload.title,
        pinyin: payload.previewData.pinyin || 'hànzì',
        meaningVi: payload.previewData.meaning || payload.title,
        hskLevel: payload.hskLevel,
        status: 'PUBLISHED',
      });
      await this.fetchModerationItems();
      const found = this.items.find((i) => i.contentId === created.id);
      if (!found) {
        throw new Error('Không thể tải lại học liệu từ vựng vừa tạo.');
      }
      return found;
    }

    if (payload.contentType === 'GRAMMAR_POINT') {
      const created = await httpClient.post<{ id: string }>('/content/grammar', {
        code: payload.contentId || `GR-HSK${payload.hskLevel}-${Date.now().toString().slice(-4)}`,
        title: payload.title,
        pinyinTitle: payload.previewData.pinyin || payload.title,
        category: 'Ngữ pháp',
        structureFormula: payload.previewData.structure || payload.title,
        explanation: payload.previewData.explanation || payload.changesSummary,
        hskLevel: payload.hskLevel,
        status: 'PUBLISHED',
      });
      await this.fetchModerationItems();
      const found = this.items.find((i) => i.contentId === created.id);
      if (!found) {
        throw new Error('Không thể tải lại điểm ngữ pháp vừa tạo.');
      }
      return found;
    }

    throw new Error(
      `Loại học liệu '${payload.contentType}' chưa hỗ trợ tự xuất bản nhanh. Vui lòng tạo từ mục quản lý chuyên biệt.`
    );
  }
}

export const contentModerationService = new ContentModerationService();
