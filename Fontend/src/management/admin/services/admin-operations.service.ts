import { authTokenService } from '../../../core/api/client/auth-token.service';

function getApiUrl(endpoint: string): string {
  const base = (import.meta.env?.VITE_API_BASE_URL as string) || '/api/v1';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  return `${cleanBase}/${cleanEndpoint}`;
}

export interface AIServiceModel {
  id: string;
  name: string;
  role: string;
  provider: string;
  latencyMs?: number | null;
  successRate?: number | null;
  uptime?: string | null;
  usagePercent?: number | null;
  status: 'HEALTHY' | 'DEGRADED' | 'MAINTENANCE' | 'IDLE' | 'ONLINE' | 'UNKNOWN';
  description: string;
  totalEvents?: number;
}

export interface AiRecentError {
  createdAt: string;
  feature: string;
  provider: string;
  model: string;
  errorCode: string;
  latencyMs: number;
}

export interface AIOperationsStats {
  totalRequests: number;
  successRequests?: number;
  failedRequests?: number;
  averageLatencyMs?: number | null;
  successRate?: number | null;
  totalTokens?: number | null;
  services: AIServiceModel[];
  recentErrors?: AiRecentError[];
}

export interface AiProviderProfile {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  protocol: string;
  serviceType: string;
  isEnabled: boolean;
  timeoutSeconds: number;
  dailyLimit: number;
  apiKey?: string;
}

export interface AiProviderConfigResponse {
  provider: string;
  baseUrl: string;
  model: string;
  apiKeyMasked: string;
  hasApiKey: boolean;
  connectionStatus?: 'UNCONFIGURED' | 'CONFIGURED' | 'CONNECTED' | string;
  lastVerifiedAt?: string | null;
  providers: AiProviderProfile[];
  featureRouting: Record<string, string>;
}

export interface TestAiConnectionResult {
  success: boolean;
  statusCode: number;
  errorType: string;
  message: string;
  latencyMs: number;
  availableModels: string[];
}

export interface VerifyAndSaveAiConfigResult {
  saved: boolean;
  config?: AiProviderConfigResponse | null;
  testResult: TestAiConnectionResult;
}

export interface HskDistributionItem {
  level: string;
  count: number;
  percentage: number;
  color: string;
}

export interface SkillMetricItem {
  skill: string;
  hours: number;
  avgScore: number;
}

export interface AnalyticsReport {
  activeStudents: number;
  completionRate: number;
  learningHours: number;
  retentionRate: number;
  hskDistribution: HskDistributionItem[];
  skillMetrics: SkillMetricItem[];
}

export interface SystemSettings {
  platformName: string;
  contactEmail: string;
  slogan: string;
  defaultLanguage: string;
  timezone: string;
  maxLoginAttempts: number;
  sessionTimeoutMinutes: number;
  require2FA: boolean;
  systemNotice: string;
  isMaintenanceMode: boolean;
  lastUpdatedAt?: string;
}

export interface AdminSupportRequest {
  id: string; ticketCode: string; requesterName: string; requesterEmail: string; subject: string; description: string;
  category: string; priority: string; status: string; createdAt: string; adminResponse?: string | null;
  adminResponseSentAt?: string | null; adminResponderName?: string | null; responseDeliveryStatus?: string | null;
}

class AdminOperationsService {
  private getHeaders(): Record<string, string> {
    const token = authTokenService.getAccessToken();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  public async getAIOperationsStats(): Promise<AIOperationsStats | null> {
    try {
      const res = await fetch(getApiUrl('admin/operations/ai-stats'), {
        headers: this.getHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  public async getAnalyticsReport(range: string = '30d'): Promise<AnalyticsReport | null> {
    try {
      const res = await fetch(getApiUrl(`admin/operations/analytics?range=${encodeURIComponent(range)}`), {
        headers: this.getHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  public async getSystemSettings(): Promise<SystemSettings | null> {
    try {
      const res = await fetch(getApiUrl('admin/operations/settings'), {
        headers: this.getHeaders(),
        credentials: 'include',
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  public async updateSystemSettings(settings: SystemSettings): Promise<SystemSettings> {
    const res = await fetch(getApiUrl('admin/operations/settings'), {
      method: 'PUT',
      headers: this.getHeaders(),
      credentials: 'include',
      body: JSON.stringify(settings),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.detail || err?.message || `Lưu cấu hình thất bại (HTTP ${res.status}).`);
    }

    return await res.json();
  }

  public async getAiProviderConfig(): Promise<AiProviderConfigResponse | null> {
    const res = await fetch(getApiUrl('admin/operations/ai-config'), {
      headers: this.getHeaders(),
      credentials: 'include',
    });
    if (!res.ok) return null;
    return await res.json();
  }

  public async updateAiProviderConfig(payload: {
    provider: string;
    baseUrl: string;
    model: string;
    apiKey?: string;
    timeoutSeconds?: number;
    dailyLimit?: number;
    verifyConnection?: boolean;
    providers?: Array<Partial<AiProviderProfile>>;
    featureRouting?: Record<string, string>;
  }): Promise<AiProviderConfigResponse> {
    const res = await fetch(getApiUrl('admin/operations/ai-config'), {
      method: 'PUT',
      headers: this.getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.detail || err?.message || `Lưu cấu hình AI provider thất bại (HTTP ${res.status}).`);
    }
    return await res.json();
  }

  public async verifyAndSaveAiProviderConfig(payload: {
    provider: string;
    baseUrl?: string;
    model: string;
    apiKey?: string;
    timeoutSeconds?: number;
    dailyLimit?: number;
  }): Promise<VerifyAndSaveAiConfigResult> {
    const res = await fetch(getApiUrl('admin/operations/ai-config/verify-and-save'), {
      method: 'POST',
      headers: this.getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    const body = await res.json().catch(() => null);
    if (body && typeof body.saved === 'boolean' && body.testResult) {
      return body as VerifyAndSaveAiConfigResult;
    }
    if (!res.ok) {
      throw new Error(body?.detail || body?.message || `Kiểm tra và lưu cấu hình AI thất bại (HTTP ${res.status}).`);
    }
    throw new Error('Phản hồi từ máy chủ không hợp lệ.');
  }

  public async testAiProviderConnection(payload: {
    profileId?: string;
    provider: string;
    baseUrl: string;
    model: string;
    apiKey?: string;
    timeoutSeconds?: number;
  }): Promise<TestAiConnectionResult> {
    const res = await fetch(getApiUrl('admin/operations/ai-config/test'), {
      method: 'POST',
      headers: this.getHeaders(),
      credentials: 'include',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(err?.detail || err?.message || `Kiểm tra kết nối thất bại (HTTP ${res.status}).`);
    }
    return await res.json();
  }

  public async getAdminSupportRequests(status = 'ALL', search = ''): Promise<AdminSupportRequest[]> {
    const params = new URLSearchParams({ status }); if (search.trim()) params.set('search', search.trim());
    const res = await fetch(getApiUrl(`admin/operations/support-requests?${params}`), { headers: this.getHeaders(), credentials: 'include' });
    if (!res.ok) throw new Error(`Không tải được yêu cầu hỗ trợ (HTTP ${res.status}).`);
    return await res.json();
  }

  public async sendAdminSupportResponse(id: string, message: string): Promise<AdminSupportRequest> {
    const res = await fetch(getApiUrl(`admin/operations/support-requests/${id}/response`), { method: 'POST', headers: this.getHeaders(), credentials: 'include', body: JSON.stringify({ message }) });
    if (!res.ok) { const err = await res.json().catch(() => null); throw new Error(err?.message || `Gửi email thất bại (HTTP ${res.status}).`); }
    return await res.json();
  }

  public async closeAdminSupportRequest(id: string): Promise<AdminSupportRequest> {
    const res = await fetch(getApiUrl(`admin/operations/support-requests/${id}/close`), { method: 'POST', headers: this.getHeaders(), credentials: 'include' });
    if (!res.ok) throw new Error(`Không thể đóng yêu cầu (HTTP ${res.status}).`);
    return await res.json();
  }
}

export const adminOperationsService = new AdminOperationsService();
