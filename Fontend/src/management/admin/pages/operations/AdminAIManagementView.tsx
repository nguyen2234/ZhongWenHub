import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  Activity,
  Cpu,
  Plus,
  Trash2,
  PlugZap,
  Save,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react';
import {
  adminOperationsService,
  type AIOperationsStats,
  type AiProviderConfigResponse,
  type AiProviderProfile,
  type TestAiConnectionResult,
} from '../../services/admin-operations.service';

const SUPPORTED_AI_FEATURES: { key: string; label: string }[] = [
  { key: 'AI_TUTOR', label: 'AI Tutor (Hỏi đáp ngữ pháp & từ vựng)' },
  { key: 'AI_CONVERSATION', label: 'Hội thoại AI (Luyện giao tiếp)' },
  { key: 'AI_EXERCISE_GEN', label: 'Bài tập AI cá nhân hóa & Chấm bài' },
  { key: 'AI_LEARNING_EXPLAIN', label: 'Phân tích lỗi sai & Giải thích' },
];

const PROVIDER_DEFAULTS: Record<string, { baseUrl: string; defaultModel: string; models: { value: string; label: string }[] }> = {
  Gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-3-flash-preview',
    models: [
      { value: 'gemini-3-flash-preview', label: 'gemini-3-flash-preview (Khuyên dùng)' },
      { value: 'gemini-2.5-flash', label: 'gemini-2.5-flash' },
      { value: 'gemini-2.5-pro', label: 'gemini-2.5-pro' },
      { value: 'gemini-2.0-flash', label: 'gemini-2.0-flash' },
    ],
  },
  OpenAI: {
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    models: [
      { value: 'gpt-4o-mini', label: 'gpt-4o-mini (Khuyên dùng)' },
      { value: 'gpt-4o', label: 'gpt-4o' },
      { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
    ],
  },
};

const CUSTOM_MODEL_OPTION = '__custom__';

const getDefaultBaseUrl = (provider: string): string =>
  PROVIDER_DEFAULTS[provider]?.baseUrl ?? '';

const isPresetModel = (provider: string, model: string): boolean =>
  Boolean(PROVIDER_DEFAULTS[provider]?.models.some((m) => m.value === model));

export const AdminAIManagementView: React.FC = () => {
  const [aiStats, setAiStats] = useState<AIOperationsStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [activeConfig, setActiveConfig] = useState<AiProviderConfigResponse | null>(null);

  // Simple Primary V2 Form State
  const [provider, setProvider] = useState<string>('Gemini');
  const [baseUrl, setBaseUrl] = useState<string>(getDefaultBaseUrl('Gemini'));
  const [model, setModel] = useState<string>('gemini-2.5-flash');
  const [customModelMode, setCustomModelMode] = useState<boolean>(false);
  const [apiKey, setApiKey] = useState<string>('');
  const [timeoutSeconds, setTimeoutSeconds] = useState<number>(30);
  const [dailyLimit, setDailyLimit] = useState<number>(0);

  // Connection Status & Feedback
  const [connectionState, setConnectionState] = useState<'UNCONFIGURED' | 'CONFIGURED' | 'CONNECTED' | 'FAILED'>('UNCONFIGURED');
  const [statusFeedback, setStatusFeedback] = useState<{ type: 'success' | 'error'; text: string; models?: string[]; latencyMs?: number } | null>(null);
  const [isVerifyingAndSaving, setIsVerifyingAndSaving] = useState<boolean>(false);

  // Collapsible Advanced Configuration
  const [showAdvanced, setShowAdvanced] = useState<boolean>(false);
  const [profiles, setProfiles] = useState<AiProviderProfile[]>([]);
  const [featureRouting, setFeatureRouting] = useState<Record<string, string>>({});
  const [isSavingAdvanced, setIsSavingAdvanced] = useState<boolean>(false);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestAiConnectionResult>>({});

  const applyConfigToState = useCallback((cfg: AiProviderConfigResponse) => {
    setActiveConfig(cfg);
    const prov = cfg.provider || 'Gemini';
    const resolvedBase = cfg.baseUrl || getDefaultBaseUrl(prov);
    const resolvedModel = cfg.model || PROVIDER_DEFAULTS[prov]?.defaultModel || 'gemini-2.5-flash';

    setProvider(prov);
    setBaseUrl(resolvedBase);
    setModel(resolvedModel);
    setCustomModelMode(!isPresetModel(prov, resolvedModel));
    setApiKey('');

    const mappedProfiles: AiProviderProfile[] =
      Array.isArray(cfg.providers) && cfg.providers.length > 0
        ? cfg.providers.map((p) => ({ ...p, apiKey: '' }))
        : [
            {
              id: 'default',
              name: `${prov} (Mặc định)`,
              provider: prov,
              baseUrl: resolvedBase,
              model: resolvedModel,
              apiKeyMasked: cfg.apiKeyMasked || '',
              hasApiKey: cfg.hasApiKey,
              protocol: prov === 'OpenAI' ? 'OpenAI-Compatible' : 'Gemini REST',
              serviceType: 'LLM',
              isEnabled: true,
              timeoutSeconds: 30,
              dailyLimit: 0,
              apiKey: '',
            },
          ];

    const primaryProf = mappedProfiles.find((p) => p.id === 'default') || mappedProfiles[0];
    setTimeoutSeconds(primaryProf?.timeoutSeconds || 30);
    setDailyLimit(primaryProf?.dailyLimit || 0);
    setProfiles(mappedProfiles);
    setFeatureRouting(cfg.featureRouting || {});

    if (!cfg.hasApiKey) {
      setConnectionState('UNCONFIGURED');
    } else if (cfg.connectionStatus === 'CONNECTED') {
      setConnectionState('CONNECTED');
    } else {
      setConnectionState('CONFIGURED');
    }
  }, []);

  const fetchAll = useCallback(async () => {
    const [statsData, cfg] = await Promise.all([
      adminOperationsService.getAIOperationsStats(),
      adminOperationsService.getAiProviderConfig().catch(() => null),
    ]);
    if (statsData) {
      setAiStats(statsData);
    }
    if (cfg) {
      applyConfigToState(cfg);
    }
    setIsLoading(false);
  }, [applyConfigToState]);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  const handleRefreshStats = async () => {
    setIsLoading(true);
    await fetchAll();
  };

  const handleProviderChange = (nextProvider: string) => {
    const prevDefaultBase = getDefaultBaseUrl(provider);
    setProvider(nextProvider);
    setApiKey('');

    // Auto-fill Base URL when switching provider unless user customized a different URL
    if (!baseUrl || baseUrl === prevDefaultBase) {
      setBaseUrl(getDefaultBaseUrl(nextProvider));
    }

    const nextPreset = PROVIDER_DEFAULTS[nextProvider]?.defaultModel || '';
    if (!customModelMode && nextPreset) {
      setModel(nextPreset);
    }
  };

  const handleModelSelectChange = (val: string) => {
    if (val === CUSTOM_MODEL_OPTION) {
      setCustomModelMode(true);
    } else {
      setCustomModelMode(false);
      setModel(val);
    }
  };

  const handleVerifyAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isVerifyingAndSaving) return;

    const trimmedModel = model.trim();
    if (!trimmedModel) {
      setStatusFeedback({ type: 'error', text: 'Vui lòng chọn hoặc nhập Model ID.' });
      return;
    }

    setIsVerifyingAndSaving(true);
    setStatusFeedback(null);
    try {
      const result = await adminOperationsService.verifyAndSaveAiProviderConfig({
        provider,
        baseUrl: baseUrl.trim() || getDefaultBaseUrl(provider),
        model: trimmedModel,
        apiKey: apiKey.trim() || undefined,
        timeoutSeconds,
        dailyLimit,
      });

      if (result.saved && result.config) {
        applyConfigToState(result.config);
        setConnectionState('CONNECTED');
        setStatusFeedback({
          type: 'success',
          text: `Đã kết nối & lưu cấu hình ${result.config.provider} (${result.config.model}) thành công.`,
          latencyMs: result.testResult.latencyMs,
          models: result.testResult.availableModels,
        });
      } else {
        // Test failed -> keep currently active config untouched
        setConnectionState('FAILED');
        const activeNote = activeConfig?.hasApiKey
          ? ` Cấu hình đang hoạt động (${activeConfig.provider} · ${activeConfig.model}) vẫn được giữ nguyên.`
          : '';
        setStatusFeedback({
          type: 'error',
          text: `${result.testResult.message}${activeNote}`,
        });
      }
    } catch (err: unknown) {
      setConnectionState('FAILED');
      const msg = err instanceof Error ? err.message : 'Kiểm tra kết nối thất bại.';
      const activeNote = activeConfig?.hasApiKey
        ? ` Cấu hình đang hoạt động (${activeConfig.provider} · ${activeConfig.model}) vẫn được giữ nguyên.`
        : '';
      setStatusFeedback({ type: 'error', text: `${msg}${activeNote}` });
    } finally {
      setIsVerifyingAndSaving(false);
    }
  };

  const handleAddProfile = () => {
    const newId = `prov-${Date.now().toString(36)}`;
    setProfiles((prev) => [
      ...prev,
      {
        id: newId,
        name: 'OpenAI-Compatible Provider',
        provider: 'OpenAI',
        baseUrl: 'https://api.openai.com/v1',
        model: 'gpt-4o-mini',
        apiKeyMasked: '',
        hasApiKey: false,
        protocol: 'OpenAI-Compatible',
        serviceType: 'LLM',
        isEnabled: true,
        timeoutSeconds: 30,
        dailyLimit: 0,
        apiKey: '',
      },
    ]);
  };

  const updateProfile = (id: string, patch: Partial<AiProviderProfile>) => {
    setProfiles((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const removeProfile = (id: string) => {
    if (profiles.length <= 1) return;
    setProfiles((prev) => prev.filter((p) => p.id !== id));
  };

  const handleSaveAdvanced = async () => {
    setIsSavingAdvanced(true);
    setStatusFeedback(null);
    try {
      const syncedProfiles = profiles.map((p, idx) =>
        idx === 0 || p.id === 'default'
          ? {
              ...p,
              provider,
              baseUrl: baseUrl.trim() || getDefaultBaseUrl(provider),
              model: model.trim(),
              timeoutSeconds,
              dailyLimit,
              apiKey: apiKey.trim() || p.apiKey?.trim() || undefined,
            }
          : {
              ...p,
              baseUrl: p.baseUrl.trim() || getDefaultBaseUrl(p.provider),
              apiKey: p.apiKey?.trim() || undefined,
            }
      );

      const saved = await adminOperationsService.updateAiProviderConfig({
        provider,
        baseUrl: baseUrl.trim() || getDefaultBaseUrl(provider),
        model: model.trim(),
        apiKey: apiKey.trim() || undefined,
        timeoutSeconds,
        dailyLimit,
        providers: syncedProfiles,
        featureRouting,
      });
      applyConfigToState(saved);
      setStatusFeedback({
        type: 'success',
        text: `Đã lưu cấu hình nâng cao (${saved.providers.length} provider & định tuyến tính năng).`,
      });
    } catch (err: unknown) {
      setStatusFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu cấu hình nâng cao.',
      });
    } finally {
      setIsSavingAdvanced(false);
    }
  };

  const handleTestProfile = async (prof: AiProviderProfile) => {
    setTestingId(prof.id);
    try {
      const res = await adminOperationsService.testAiProviderConnection({
        profileId: prof.id,
        provider: prof.provider,
        baseUrl: prof.baseUrl.trim() || getDefaultBaseUrl(prof.provider),
        model: prof.model,
        apiKey: prof.apiKey?.trim() || undefined,
        timeoutSeconds: prof.timeoutSeconds,
      });
      setTestResults((prev) => ({ ...prev, [prof.id]: res }));
    } catch (err: unknown) {
      setTestResults((prev) => ({
        ...prev,
        [prof.id]: {
          success: false,
          statusCode: 500,
          errorType: 'CLIENT_ERROR',
          message: err instanceof Error ? err.message : 'Không thể kiểm tra kết nối.',
          latencyMs: 0,
          availableModels: [],
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const normalizeEndpoint = (prov: string, url: string) =>
    (url.trim() || getDefaultBaseUrl(prov)).replace(/\/+$/, '').toLowerCase();
  const isSameEndpointAsActive = Boolean(
    activeConfig?.hasApiKey &&
      activeConfig.provider.toLowerCase() === provider.toLowerCase() &&
      normalizeEndpoint(activeConfig.provider, activeConfig.baseUrl) === normalizeEndpoint(provider, baseUrl)
  );
  const presetModels = PROVIDER_DEFAULTS[provider]?.models ?? [];
  const statusBadge =
    connectionState === 'CONNECTED'
      ? { label: 'Đã kết nối', bg: '#ecfdf5', border: '#a7f3d0', color: '#065f46' }
      : connectionState === 'FAILED'
        ? { label: 'Kết nối thất bại', bg: '#f7edf0', border: '#d9b5be', color: '#641c2b' }
        : connectionState === 'CONFIGURED'
          ? { label: 'Đã cấu hình', bg: '#f7edf0', border: '#e8e2e4', color: '#641c2b' }
          : { label: 'Chưa cấu hình', bg: '#faf9f7', border: '#e8e2e4', color: '#777176' };

  return (
    <div className="ai-management ao-page" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* Security Notice (Burgundy Design System) */}
      <div
        className="ai-security-notice"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: 'var(--accent, #F7EDF0)',
          border: '1px solid var(--border, #E8E2E4)',
          color: 'var(--foreground, #292527)',
          fontSize: '12.5px',
          lineHeight: 1.5,
        }}
      >
        <Shield size={18} style={{ flexShrink: 0, marginTop: '2px', color: 'var(--primary, #641C2B)' }} />
        <div>
          <strong>Bảo mật API Key:</strong> API Key được mã hóa ở tầng Backend và chỉ hiển thị dạng che (<code>****</code>). Trình duyệt không bao giờ nhận raw key và hệ thống không ghi key vào nhật ký.
        </div>
      </div>

      {statusFeedback && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: statusFeedback.type === 'success' ? '#ecfdf5' : '#f7edf0',
            border: `1px solid ${statusFeedback.type === 'success' ? '#a7f3d0' : '#d9b5be'}`,
            color: statusFeedback.type === 'success' ? '#065f46' : '#641c2b',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            fontSize: '13px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {statusFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>
              {statusFeedback.text}
              {statusFeedback.latencyMs ? ` (${statusFeedback.latencyMs} ms)` : ''}
            </span>
          </div>
          {statusFeedback.models && statusFeedback.models.length > 0 && (
            <div style={{ fontSize: '12px', paddingLeft: '24px', opacity: 0.9 }}>
              Models khả dụng: {statusFeedback.models.slice(0, 6).join(', ')}
            </div>
          )}
        </div>
      )}

      {/* Primary Simple AI Configuration Card */}
      <form
        className="ai-provider-workspace"
        onSubmit={handleVerifyAndSave}
        style={{
          padding: '20px',
          backgroundColor: 'var(--surface, #FFFFFF)',
          border: '1px solid var(--border, #E8E2E4)',
          borderRadius: 'var(--radius-xl)',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--foreground, #292527)' }}>
              <Cpu size={18} style={{ color: 'var(--primary, #641C2B)' }} />
              Cấu hình Trợ lý AI mặc định
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--muted, #777176)' }}>
              Chọn Provider, nhập API Key và chọn Model. Provider mặc định được áp dụng cho toàn bộ chức năng AI chưa có định tuyến riêng.
            </p>
          </div>

          <span
            data-testid="ai-connection-status"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: '999px',
              fontSize: '12px',
              fontWeight: 700,
              backgroundColor: statusBadge.bg,
              border: `1px solid ${statusBadge.border}`,
              color: statusBadge.color,
            }}
          >
            {connectionState === 'CONNECTED' ? <CheckCircle2 size={13} /> : connectionState === 'FAILED' ? <AlertCircle size={13} /> : null}
            {statusBadge.label}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: 600 }}>
            Provider
            <select
              aria-label="Provider AI mặc định"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value)}
              className="ds-input"
            >
              <option value="Gemini">Google Gemini</option>
              <option value="OpenAI">OpenAI-Compatible</option>
            </select>
          </label>

          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: 600 }}>
            API Key {isSameEndpointAsActive ? `(đã lưu: ${activeConfig?.apiKeyMasked})` : activeConfig?.hasApiKey ? '(cần key cho endpoint mới)' : '(chưa có)'}
            <input
              type="password"
              aria-label="API Key AI mặc định"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={isSameEndpointAsActive ? 'Để trống để giữ key hiện tại' : 'Nhập API Key của bạn'}
              autoComplete="new-password"
              className="ds-input"
            />
          </label>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', fontWeight: 600 }}>
            <label htmlFor="ai-primary-model-select">Model</label>
            <select
              id="ai-primary-model-select"
              aria-label="Chọn Model AI"
              value={customModelMode ? CUSTOM_MODEL_OPTION : model}
              onChange={(e) => handleModelSelectChange(e.target.value)}
              className="ds-input"
            >
              {presetModels.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
              <option value={CUSTOM_MODEL_OPTION}>Nhập Model ID thủ công…</option>
            </select>
            {customModelMode && (
              <input
                type="text"
                aria-label="Nhập Model ID thủ công"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={provider === 'OpenAI' ? 'VD: gpt-4.1 / deepseek-chat' : 'VD: gemini-2.5-flash'}
                className="ds-input"
              />
            )}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingTop: '4px' }}>
          <span style={{ fontSize: '12px', color: 'var(--muted, #777176)' }}>
            Endpoint: <code>{baseUrl || getDefaultBaseUrl(provider)}</code>
          </span>

          <button
            type="submit"
            disabled={isVerifyingAndSaving}
            className="ds-btn ds-btn-primary"
            style={{ gap: '8px' }}
          >
            <PlugZap size={15} />
            {isVerifyingAndSaving ? 'Đang kiểm tra & lưu…' : 'Kiểm tra kết nối & Lưu cấu hình'}
          </button>
        </div>

        {/* Collapsible Advanced Configuration */}
        <div style={{ borderTop: '1px solid var(--border, #E8E2E4)', paddingTop: '12px' }}>
          <button
            type="button"
            aria-expanded={showAdvanced}
            onClick={() => setShowAdvanced((prev) => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              border: 0,
              background: 'transparent',
              padding: '4px 0',
              color: 'var(--primary, #641C2B)',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {showAdvanced ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
            <SlidersHorizontal size={14} />
            Cấu hình nâng cao (Base URL, Timeout, nhiều Provider & Feature Routing)
          </button>

          {showAdvanced && (
            <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Base URL (Provider mặc định)
                  <input
                    type="text"
                    value={baseUrl}
                    onChange={(e) => setBaseUrl(e.target.value)}
                    placeholder={getDefaultBaseUrl(provider)}
                    className="ds-input"
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Timeout (giây)
                  <input
                    type="number"
                    min={5}
                    max={120}
                    value={timeoutSeconds}
                    onChange={(e) => setTimeoutSeconds(Number(e.target.value) || 30)}
                    className="ds-input"
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                  Giới hạn/ngày (0 = không giới hạn)
                  <input
                    type="number"
                    min={0}
                    value={dailyLimit}
                    onChange={(e) => setDailyLimit(Number(e.target.value) || 0)}
                    className="ds-input"
                  />
                </label>
              </div>

              {/* Multi-Provider Profiles */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <strong style={{ fontSize: '13.5px' }}>Danh sách Provider ({profiles.length})</strong>
                  <button type="button" onClick={handleAddProfile} className="ds-btn ds-btn-secondary ds-btn-sm" style={{ gap: '6px' }}>
                    <Plus size={14} />
                    Thêm Provider
                  </button>
                </div>

                {profiles.map((prof) => {
                  const testRes = testResults[prof.id];
                  return (
                    <div
                      key={prof.id}
                      className="ai-provider-profile"
                      style={{
                        padding: '14px',
                        backgroundColor: 'var(--background, #FAF9F7)',
                        border: '1px solid var(--border, #E8E2E4)',
                        borderRadius: '10px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <input
                            type="text"
                            aria-label="Tên cấu hình provider"
                            value={prof.name}
                            onChange={(e) => updateProfile(prof.id, { name: e.target.value })}
                            className="ds-input"
                            style={{ fontWeight: 700, fontSize: '13px', width: '220px' }}
                          />
                          <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600 }}>
                            <input
                              type="checkbox"
                              checked={prof.isEnabled}
                              onChange={(e) => updateProfile(prof.id, { isEnabled: e.target.checked })}
                            />
                            Kích hoạt
                          </label>
                        </div>

                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button
                            type="button"
                            disabled={testingId === prof.id}
                            onClick={() => void handleTestProfile(prof)}
                            className="ds-btn ds-btn-secondary ds-btn-sm"
                            style={{ gap: '6px' }}
                          >
                            <PlugZap size={13} />
                            {testingId === prof.id ? 'Đang kiểm tra…' : 'Kiểm tra kết nối'}
                          </button>
                          {profiles.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeProfile(prof.id)}
                              className="ds-btn ds-btn-secondary ds-btn-sm"
                              aria-label="Xóa provider"
                              style={{ color: 'var(--primary, #641C2B)' }}
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
                        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                          Provider
                          <select
                            value={prof.provider}
                            onChange={(e) => {
                              const nextProv = e.target.value;
                              updateProfile(prof.id, {
                                provider: nextProv,
                                protocol: nextProv === 'OpenAI' ? 'OpenAI-Compatible' : 'Gemini REST',
                                baseUrl: getDefaultBaseUrl(nextProv),
                              });
                            }}
                            className="ds-input"
                          >
                            <option value="Gemini">Google Gemini</option>
                            <option value="OpenAI">OpenAI-Compatible</option>
                          </select>
                        </label>

                        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                          Base URL
                          <input
                            type="text"
                            value={prof.baseUrl}
                            onChange={(e) => updateProfile(prof.id, { baseUrl: e.target.value })}
                            className="ds-input"
                          />
                        </label>

                        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                          Model ID
                          <input
                            type="text"
                            value={prof.model}
                            onChange={(e) => updateProfile(prof.id, { model: e.target.value })}
                            className="ds-input"
                          />
                        </label>

                        <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                          API Key {prof.hasApiKey ? `(${prof.apiKeyMasked})` : '(chưa có)'}
                          <input
                            type="password"
                            value={prof.apiKey || ''}
                            onChange={(e) => updateProfile(prof.id, { apiKey: e.target.value })}
                            placeholder={prof.hasApiKey ? 'Để trống nếu giữ key' : 'Nhập API key'}
                            autoComplete="new-password"
                            className="ds-input"
                          />
                        </label>
                      </div>

                      {testRes && (
                        <div
                          style={{
                            padding: '8px 10px',
                            borderRadius: '8px',
                            backgroundColor: testRes.success ? '#ecfdf5' : '#f7edf0',
                            border: `1px solid ${testRes.success ? '#a7f3d0' : '#d9b5be'}`,
                            color: testRes.success ? '#065f46' : '#641c2b',
                            fontSize: '12px',
                          }}
                        >
                          <strong>{testRes.success ? 'Kết nối thành công' : `Thất bại (${testRes.errorType})`}:</strong> {testRes.message}
                          {testRes.latencyMs > 0 ? ` · ${testRes.latencyMs} ms` : ''}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Per-Feature Routing */}
              <section className="ai-routing-panel" aria-label="Định tuyến AI theo tính năng" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <strong style={{ fontSize: '13.5px' }}>Định tuyến Provider theo tính năng</strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '10px' }}>
                  {SUPPORTED_AI_FEATURES.map((feat) => (
                    <label key={feat.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                      {feat.label}
                      <select
                        value={featureRouting[feat.key] || ''}
                        onChange={(e) => setFeatureRouting((prev) => ({ ...prev, [feat.key]: e.target.value }))}
                        className="ds-input"
                      >
                        <option value="">Mặc định (Dùng Provider mặc định)</option>
                        {profiles.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.provider} · {p.model})
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </section>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  disabled={isSavingAdvanced}
                  onClick={() => void handleSaveAdvanced()}
                  className="ds-btn ds-btn-secondary"
                  style={{ gap: '6px' }}
                >
                  <Save size={14} />
                  {isSavingAdvanced ? 'Đang lưu…' : 'Lưu cấu hình nâng cao'}
                </button>
              </div>
            </div>
          )}
        </div>
      </form>

      {/* Simplified AI Usage & Error Log */}
      <section
        className="ai-monitoring-panel"
        aria-label="Giám sát AI Usage và nhật ký lỗi"
        style={{
          padding: '18px 20px',
          backgroundColor: 'var(--surface, #FFFFFF)',
          border: '1px solid var(--border, #E8E2E4)',
          borderRadius: 'var(--radius-xl)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} style={{ color: 'var(--primary, #641C2B)' }} />
            Giám sát AI Usage &amp; Nhật ký lỗi
          </h3>
          <button type="button" onClick={() => void handleRefreshStats()} className="ds-btn ds-btn-secondary ds-btn-sm" style={{ gap: '6px' }}>
            <RefreshCw size={14} />
            Làm mới
          </button>
        </div>

        {isLoading && !aiStats ? (
          <div style={{ color: 'var(--muted, #777176)', fontSize: '13px' }}>Đang tải dữ liệu AI Usage…</div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
              <div style={{ padding: '12px', border: '1px solid var(--border, #E8E2E4)', borderRadius: '10px', backgroundColor: 'var(--background, #FAF9F7)' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted, #777176)' }}>Tổng request</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>{aiStats?.totalRequests ?? 0}</div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border, #E8E2E4)', borderRadius: '10px', backgroundColor: 'var(--background, #FAF9F7)' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted, #777176)' }}>Thành công / Thất bại</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.successRequests ?? 0} / {aiStats?.failedRequests ?? 0}
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border, #E8E2E4)', borderRadius: '10px', backgroundColor: 'var(--background, #FAF9F7)' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted, #777176)' }}>Latency trung bình</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.averageLatencyMs != null ? `${aiStats.averageLatencyMs} ms` : '—'}
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border, #E8E2E4)', borderRadius: '10px', backgroundColor: 'var(--background, #FAF9F7)' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted, #777176)' }}>Tổng Token</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.totalTokens != null ? aiStats.totalTokens.toLocaleString('vi-VN') : '—'}
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 8px', fontSize: '13px', fontWeight: 700, color: 'var(--foreground, #292527)' }}>
                Nhật ký lỗi gần đây
              </h4>
              {aiStats?.recentErrors && aiStats.recentErrors.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {aiStats.recentErrors.slice(0, 8).map((err, i) => (
                    <div
                      key={i}
                      style={{
                        padding: '8px 12px',
                        border: '1px solid #d9b5be',
                        backgroundColor: 'var(--accent, #F7EDF0)',
                        color: 'var(--primary, #641C2B)',
                        borderRadius: '8px',
                        fontSize: '12px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span>
                        <strong>{err.feature}</strong> ({err.provider} · {err.model}): {err.errorCode}
                      </span>
                      <span style={{ color: 'var(--muted, #777176)' }}>{new Date(err.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ fontSize: '12.5px', color: 'var(--muted, #777176)' }}>
                  Chưa ghi nhận lỗi AI nào.
                </div>
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default AdminAIManagementView;
