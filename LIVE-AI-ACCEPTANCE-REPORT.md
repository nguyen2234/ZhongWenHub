# LIVE-AI-ACCEPTANCE-REPORT

- **Generated At**: 2026-11-27T19:13:00+07:00
- **Environment**: `Testing` (`http://127.0.0.1:5199`, `ZhongWenHub_Test`)
- **Active Provider**: `Gemini` (`https://generativelanguage.googleapis.com/v1beta`, `gemini-2.5-flash`, key `****_3Cw` from User Secrets)

## 1. AI Configuration Unification
- Unified `AdminOperationsService.GetAiProviderConfigAsync`, `AdminOperationsService.TestAiProviderConnectionAsync`, and `ConfigurableAIProvider.GenerateContentAsync` so all three resolve:
  1. Explicit request / routed profile override (`dto` or `SystemSettings.providers`)
  2. Root `SystemSettings` (`ai_provider_config_json`)
  3. `GeminiOptions` (`Gemini:BaseUrl`, `Gemini:Model`, `Gemini:ApiKey` from `appsettings` / User Secrets / `GEMINI_API_KEY`)
  4. Safe defaults (`https://generativelanguage.googleapis.com/v1beta`, `gemini-2.5-flash`)
- Verified `UpdateAiProviderConfigAsync` preserves existing `ApiKey` when `dto.ApiKey` is blank or masked (`****`).
- Verified no raw API key is returned in `GET /api/v1/admin/operations/ai-config` (`apiKeyMasked: "****_3Cw"`).

## 2. Live AI Functional Test Results

| Feature / Endpoint | Request | Observed Result | Classification |
|---|---|---|---|
| `GET /api/v1/admin/operations/ai-config` | Admin JWT | `200 OK`, `provider="Gemini"`, `model="gemini-2.5-flash"`, `hasApiKey=true`, `apiKeyMasked="****_3Cw"` | `LIVE_PROVIDER_SUCCESS` (config resolution) |
| `POST /api/v1/admin/operations/ai-config/test` | `{"provider":"Gemini","baseUrl":"","model":"","apiKey":""}` | `200 OK`, `success=false`, `statusCode=401`, `errorType="AUTH_ERROR"`, `latencyMs=548`, `"Lỗi xác thực API Key (401/403 Unauthorized)."` | `PROVIDER_ERROR_HANDLED` |
| `GET /api/v1/ai/recommendations/v2?availableMinutes=25&explain=true` | Student JWT | `200 OK` (deterministic learning plan returned, `aiExplanation` omitted on provider auth error) | `FALLBACK_SUCCESS` |
| `POST /api/v1/ai-tutor/chat` | `{"message":"你好是什么意思？","hskLevel":1}` | `502 Bad Gateway` (real upstream auth error propagated cleanly without fake AI response) | `PROVIDER_ERROR_HANDLED` |

## 3. Conclusion
- No silent fake AI response or hardcoded mock fallback is used in `Testing` / `Development` when calling Gemini.
- The currently configured User Secrets key (`****_3Cw`) is rejected by `generativelanguage.googleapis.com` with HTTP `401` (`AUTH_ERROR`). Providing a valid Gemini API key in Admin AI Settings or User Secrets will immediately enable `LIVE_PROVIDER_SUCCESS` across all AI features without code changes.
