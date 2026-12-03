import { httpClient } from '../../../core/api/client/http-client';

export type ExcelModule = 'vocabularies' | 'grammar' | 'question-bank' | 'lessons' | 'curriculum' | 'exams' | 'moderation' | 'quality-metrics';
export type DuplicateStrategy = 'SKIP' | 'UPDATE';

export interface ExcelExportFilter {
  hskLevel?: number;
  status?: string;
  search?: string;
  from?: string;
  to?: string;
  selectedIds?: string[];
}

export interface ExcelPreviewRow { rowNumber: number; action: 'CREATE' | 'UPDATE' | 'SKIP' | 'ERROR' | string; keySummary: string; errors: string[] }
export interface ExcelImportPreview {
  module: string; previewToken: string; expiresAtUtc: string; duplicateStrategy: DuplicateStrategy;
  totalRows: number; createCount: number; updateCount: number; skipCount: number; errorCount: number;
  canConfirm: boolean; errorWorkbookBase64?: string | null; rows: ExcelPreviewRow[];
}
export interface ExcelImportResult { module: string; createdCount: number; updatedCount: number; skippedCount: number; defaultStatus: string; committedAtUtc: string }

const IMPORT_MODULES: ExcelModule[] = ['vocabularies', 'grammar', 'question-bank', 'lessons'];

export class ExcelIoService {
  async downloadTemplate(module: ExcelModule): Promise<Blob> {
    if (!IMPORT_MODULES.includes(module)) throw new Error('Module này không hỗ trợ nhập Excel.');
    return httpClient.get<Blob>(`/content/excel/${module}/template`, { responseType: 'blob' });
  }

  async previewImport(module: ExcelModule, file: File, duplicateStrategy: DuplicateStrategy): Promise<ExcelImportPreview> {
    if (!IMPORT_MODULES.includes(module)) throw new Error('Module này không hỗ trợ nhập Excel.');
    const body = new FormData();
    body.append('file', file);
    const result = await httpClient.post<ExcelImportPreview>(`/content/excel/${module}/preview`, body, { params: { duplicateStrategy } });
    if (!result?.previewToken || !Array.isArray(result.rows) || typeof result.canConfirm !== 'boolean') {
      throw new Error('Dữ liệu xem trước Excel từ máy chủ không đúng định dạng.');
    }
    return result;
  }

  async confirmImport(module: ExcelModule, previewToken: string, duplicateStrategy: DuplicateStrategy): Promise<ExcelImportResult> {
    if (!IMPORT_MODULES.includes(module)) throw new Error('Module này không hỗ trợ nhập Excel.');
    if (!previewToken.trim()) throw new Error('Phiên xem trước đã hết hạn. Vui lòng tải và xem trước lại tệp.');
    return httpClient.post<ExcelImportResult>(`/content/excel/${module}/confirm`, { previewToken, duplicateStrategy });
  }

  async exportFile(module: ExcelModule, filter: ExcelExportFilter, useSelectedRows = false): Promise<Blob> {
    const normalized: ExcelExportFilter = {
      hskLevel: filter.hskLevel, status: filter.status, search: filter.search?.trim() || undefined,
      from: filter.from, to: filter.to,
      selectedIds: useSelectedRows && filter.selectedIds?.length ? filter.selectedIds : undefined,
    };
    if (normalized.selectedIds?.length) {
      return httpClient.post<Blob>(`/content/excel/${module}/export`, normalized, { responseType: 'blob' });
    }
    return httpClient.get<Blob>(`/content/excel/${module}/export`, {
      responseType: 'blob',
      params: { hskLevel: normalized.hskLevel, status: normalized.status, search: normalized.search, from: normalized.from, to: normalized.to },
    });
  }
}

export const excelIoService = new ExcelIoService();
