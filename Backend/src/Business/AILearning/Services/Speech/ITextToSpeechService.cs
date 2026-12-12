namespace ZhongWenHub.Business.AILearning.Services.Speech;

public sealed record SpeechSynthesisResult(bool IsSuccess, byte[]? Audio, string Provider, string Model, string? ErrorCode = null);
public interface ITextToSpeechService
{
    Task<SpeechSynthesisResult> SynthesizeChineseAsync(string text, CancellationToken ct = default);
}
