import React, { useState, useEffect, useCallback } from 'react';
import {
  Bot,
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
} from 'lucide-react';
import {
  adminOperationsService,
  type AIServiceModel,
  type AIOperationsStats,
  type AiProviderProfile,
  type TestAiConnectionResult,
} from '../../services/admin-operations.service';

const SUPPORTED_AI_FEATURES: { key: string; label: string }[] = [
  { key: 'AI_TUTOR', label: 'AI Tutor (Hỏi đáp ngữ pháp & từ vựng)' },
  { key: 'AI_CONVERSATION', label: 'Hội thoại AI (Luyện giao tiếp)' },
  { key: 'AI_EXERCISE_GEN', label: 'Bài tập AI cá nhân hóa & Chấm bài' },
  { key: 'AI_LEARNING_EXPLAIN', label: 'Phân tích lỗi sai & Giải thích' },
];

export const AdminAIManagementView: React.FC = () => {
  const [services, setServices] = useState<AIServiceModel[]>([]);
  const [aiStats, setAiStats] = useState<AIOperationsStats | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [profiles, setProfiles] = useState<AiProviderProfile[]>([]);
  const [featureRouting, setFeatureRouting] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [testingId, setTestingId] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, TestAiConnectionResult>>({});

  const loadAll = useCallback(async () => {
    setIsLoading(true);
    try {
      const [statsData, cfg] = await Promise.all([
        adminOperationsService.getAIOperationsStats(),
        adminOperationsService.getAiProviderConfig().catch(() => null),
      ]);
      if (statsData) {
        setAiStats(statsData);
        setServices(Array.isArray(statsData.services) ? statsData.services : []);
      }
      if (cfg) {
        setProfiles(
          Array.isArray(cfg.providers) && cfg.providers.length > 0
            ? cfg.providers.map((p) => ({ ...p, apiKey: '' }))
            : [
                {
                  id: 'default',
                  name: `${cfg.provider || 'Gemini'} (Mặc định)`,
                  provider: cfg.provider || 'Gemini',
                  baseUrl: cfg.baseUrl || '',
                  model: cfg.model || 'gemini-2.5-flash',
                  apiKeyMasked: cfg.apiKeyMasked || '',
                  hasApiKey: cfg.hasApiKey,
                  protocol: cfg.provider === 'OpenAI' ? 'OpenAI-Compatible' : 'Gemini REST',
                  serviceType: 'LLM',
                  isEnabled: true,
                  timeoutSeconds: 30,
                  dailyLimit: 0,
                  apiKey: '',
                },
              ]
        );
        setFeatureRouting(cfg.featureRouting || {});
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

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

  const handleSaveAll = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setSaveMsg(null);
    try {
      const primary = profiles.find((p) => p.isEnabled) || profiles[0];
      const saved = await adminOperationsService.updateAiProviderConfig({
        provider: primary.provider,
        baseUrl: primary.baseUrl,
        model: primary.model,
        apiKey: primary.apiKey?.trim() || undefined,
        providers: profiles.map((p) => ({
          id: p.id,
          name: p.name,
          provider: p.provider,
          baseUrl: p.baseUrl,
          model: p.model,
          protocol: p.protocol,
          serviceType: p.serviceType,
          isEnabled: p.isEnabled,
          timeoutSeconds: p.timeoutSeconds,
          dailyLimit: p.dailyLimit,
          apiKey: p.apiKey?.trim() || undefined,
        })),
        featureRouting,
      });
      setProfiles(saved.providers.map((p) => ({ ...p, apiKey: '' })));
      setFeatureRouting(saved.featureRouting || {});
      setSaveMsg({ type: 'success', text: `Đã lưu ${saved.providers.length} cấu hình AI Provider & bảng định tuyến tính năng.` });
    } catch (err: any) {
      setSaveMsg({ type: 'error', text: err?.message || 'Không thể lưu cấu hình AI.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleTestConnection = async (prof: AiProviderProfile) => {
    setTestingId(prof.id);
    try {
      const res = await adminOperationsService.testAiProviderConnection({
        profileId: prof.id,
        provider: prof.provider,
        baseUrl: prof.baseUrl,
        model: prof.model,
        apiKey: prof.apiKey?.trim() || undefined,
        timeoutSeconds: prof.timeoutSeconds,
      });
      setTestResults((prev) => ({ ...prev, [prof.id]: res }));
    } catch (err: any) {
      setTestResults((prev) => ({
        ...prev,
        [prof.id]: {
          success: false,
          statusCode: 500,
          errorType: 'CLIENT_ERROR',
          message: err?.message || 'Không thể kiểm tra kết nối.',
          latencyMs: 0,
          availableModels: [],
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  return (
    <div className="ai-management ao-page">
      {/* Security Notice */}
      <div className="ai-security-notice"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          gap: '10px',
          padding: '12px 16px',
          borderRadius: 'var(--radius-lg)',
          backgroundColor: '#eff6ff',
          border: '1px solid #bfdbfe',
          color: '#1e40af',
          fontSize: '12.5px',
          lineHeight: 1.5,
        }}
      >
        <Shield size={18} style={{ flexShrink: 0, marginTop: '2px', color: '#2563eb' }} />
        <div>
          <strong>Bảo mật API Key:</strong> API Key được lưu trữ và mã hóa ở tầng Backend. API GET chỉ trả về chuỗi che (<code>****</code>), không bao giờ trả raw key xuống trình duyệt và không ghi vào nhật ký.
        </div>
      </div>

      {saveMsg && (
        <div
          role="alert"
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            backgroundColor: saveMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${saveMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            color: saveMsg.type === 'success' ? '#065f46' : '#991b1b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px',
          }}
        >
          {saveMsg.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{saveMsg.text}</span>
        </div>
      )}

      {/* Provider Profiles Form */}
      <form className="ai-provider-workspace" onSubmit={handleSaveAll} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
          <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Cpu size={18} />
            Cấu hình AI Providers ({profiles.length})
          </h3>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button type="button" onClick={handleAddProfile} className="ds-btn ds-btn-secondary" style={{ gap: '6px' }}>
              <Plus size={14} />
              Thêm Provider
            </button>
            <button type="submit" disabled={isSaving} className="ds-btn ds-btn-primary" style={{ gap: '6px' }}>
              <Save size={14} />
              {isSaving ? 'Đang lưu...' : 'Lưu cấu hình AI'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {profiles.map((prof) => {
            const testRes = testResults[prof.id];
            return (
              <div className="ai-provider-profile"
                key={prof.id}
                style={{
                  padding: '16px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-xl)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px',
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
                      style={{ fontWeight: 700, fontSize: '13.5px', width: '240px' }}
                    />
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: 600 }}>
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
                      onClick={() => void handleTestConnection(prof)}
                      className="ds-btn ds-btn-secondary"
                      style={{ gap: '6px', fontSize: '12.5px' }}
                    >
                      <PlugZap size={14} />
                      {testingId === prof.id ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}
                    </button>
                    {profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeProfile(prof.id)}
                        className="ds-btn ds-btn-secondary"
                        aria-label="Xóa provider"
                        style={{ color: '#dc2626' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px' }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                    Provider
                    <select
                      value={prof.provider}
                      onChange={(e) =>
                        updateProfile(prof.id, {
                          provider: e.target.value,
                          protocol: e.target.value === 'OpenAI' ? 'OpenAI-Compatible' : 'Gemini REST',
                        })
                      }
                      className="ds-input"
                    >
                      <option value="Gemini">Google Gemini</option>
                      <option value="OpenAI">OpenAI-Compatible</option>
                    </select>
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600, minWidth: 0 }}>
                    Base URL
                    <input
                      type="text"
                      value={prof.baseUrl}
                      onChange={(e) => updateProfile(prof.id, { baseUrl: e.target.value })}
                      placeholder="https://api.openai.com/v1"
                      className="ds-input"
                      style={{ width: '100%', minWidth: 0 }}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                    Model ID
                    <input
                      type="text"
                      value={prof.model}
                      onChange={(e) => updateProfile(prof.id, { model: e.target.value })}
                      placeholder="gpt-4o-mini / gemini-2.5-flash"
                      className="ds-input"
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                    API Key {prof.hasApiKey ? `(đã lưu: ${prof.apiKeyMasked})` : '(chưa có)'}
                    <input
                      type="password"
                      value={prof.apiKey || ''}
                      onChange={(e) => updateProfile(prof.id, { apiKey: e.target.value })}
                      placeholder={prof.hasApiKey ? 'Để trống nếu giữ key hiện tại' : 'Nhập API key mới'}
                      autoComplete="new-password"
                      className="ds-input"
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                    Timeout (giây)
                    <input
                      type="number"
                      min={5}
                      max={120}
                      value={prof.timeoutSeconds}
                      onChange={(e) => updateProfile(prof.id, { timeoutSeconds: Number(e.target.value) || 30 })}
                      className="ds-input"
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12px', fontWeight: 600 }}>
                    Giới hạn/ngày (0 = ∞)
                    <input
                      type="number"
                      min={0}
                      value={prof.dailyLimit}
                      onChange={(e) => updateProfile(prof.id, { dailyLimit: Number(e.target.value) || 0 })}
                      className="ds-input"
                    />
                  </label>
                </div>

                {testRes && (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: testRes.success ? '#ecfdf5' : '#fef2f2',
                      border: `1px solid ${testRes.success ? '#a7f3d0' : '#fecaca'}`,
                      color: testRes.success ? '#065f46' : '#991b1b',
                      fontSize: '12.5px',
                    }}
                  >
                    <div>
                      <strong>{testRes.success ? 'Kết nối thành công' : `Thất bại (${testRes.errorType})`}:</strong> {testRes.message}
                      {testRes.latencyMs > 0 ? ` · ${testRes.latencyMs} ms` : ''}
                    </div>
                    {testRes.availableModels && testRes.availableModels.length > 0 && (
                      <div style={{ marginTop: '4px', fontSize: '12px' }}>
                        Models khả dụng: {testRes.availableModels.slice(0, 8).join(', ')}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Per-Feature Routing */}
        <section className="ai-routing-panel"
          aria-label="Định tuyến AI theo tính năng"
          style={{
            padding: '16px',
            backgroundColor: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--radius-xl)',
          }}
        >
          <h3 style={{ margin: '0 0 10px', fontSize: '14.5px', fontWeight: 700 }}>
            Định tuyến Provider/Model theo tính năng
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
            {SUPPORTED_AI_FEATURES.map((feat) => (
              <label key={feat.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '12.5px', fontWeight: 600 }}>
                {feat.label}
                <select
                  value={featureRouting[feat.key] || ''}
                  onChange={(e) => setFeatureRouting((prev) => ({ ...prev, [feat.key]: e.target.value }))}
                  className="ds-input"
                  style={{ width: '100%', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  <option value="">Mặc định (Provider đầu tiên đang bật)</option>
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
      </form>

      {/* Real AI Monitoring */}
      <section className="ai-monitoring-panel"
        aria-label="Giám sát AI Usage thực tế"
        style={{
          padding: '16px',
          backgroundColor: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-xl)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Activity size={18} />
            Giám sát AI Usage thực tế
          </h3>
          <button type="button" onClick={() => void loadAll()} className="ds-btn ds-btn-secondary" style={{ gap: '6px' }}>
            <RefreshCw size={14} />
            Làm mới
          </button>
        </div>

        {isLoading && !aiStats ? (
          <div style={{ color: 'var(--muted)', fontSize: '13px' }}>Đang tải dữ liệu giám sát AI...</div>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
              <div style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '10px' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Tổng request</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>{aiStats?.totalRequests ?? 0}</div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '10px' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Thành công / Thất bại</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.successRequests ?? 0} / {aiStats?.failedRequests ?? 0}
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '10px' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Latency trung bình</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.averageLatencyMs != null ? `${aiStats.averageLatencyMs} ms` : '—'}
                </div>
              </div>
              <div style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '10px' }}>
                <div style={{ fontSize: '12px', color: 'var(--muted)' }}>Tổng Token</div>
                <div style={{ fontSize: '20px', fontWeight: 800 }}>
                  {aiStats?.totalTokens != null ? aiStats.totalTokens.toLocaleString('vi-VN') : '—'}
                </div>
              </div>
            </div>

            {services.length > 0 && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '10px' }}>
                {services.map((s) => (
                  <div key={s.id} style={{ padding: '12px', border: '1px solid var(--border)', borderRadius: '10px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Bot size={14} /> {s.name}
                      </strong>
                      <span style={{ fontSize: '11px', fontWeight: 700 }}>{s.status}</span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--muted)' }}>{s.description}</div>
                    <div style={{ fontSize: '12px', marginTop: '6px' }}>
                      Latency: {s.latencyMs != null ? `${s.latencyMs} ms` : '—'} · Events: {s.totalEvents ?? 0}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {aiStats?.recentErrors && aiStats.recentErrors.length > 0 && (
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: '13.5px', fontWeight: 700 }}>Lỗi AI gần đây</h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {aiStats.recentErrors.map((err, i) => (
                    <div key={i} style={{ padding: '8px 10px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', borderRadius: '8px', fontSize: '12px', display: 'flex', justifyContent: 'space-between' }}>
                      <span><strong>{err.feature}</strong> ({err.provider} · {err.model}): {err.errorCode}</span>
                      <span>{new Date(err.createdAt).toLocaleString('vi-VN')}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
};

export default AdminAIManagementView;
