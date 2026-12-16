using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ZhongWenHub.Business.QuestionBank.DTOs;
using ZhongWenHub.Data.Entities.Content;

namespace ZhongWenHub.Business.QuestionBank.Helpers;

public sealed record QuestionValidationResult(
    bool IsValid,
    List<string> Errors,
    List<string> Warnings,
    double QualityScore,
    string NormalizedType,
    string NormalizedSkill,
    string NormalizedDifficulty,
    string? NormalizedCorrectAnswer,
    int? NormalizedCorrectOptionIndex,
    string ContentHash);

/// <summary>
/// Shared normalization, deduplication hashing, quality scoring, validation, and
/// deterministic server-side grading helper aligned with Frontend answer-grading.ts.
/// </summary>
public static partial class QuestionValidationHelper
{
    private static readonly Regex PunctuationAndSpaceRegex = new(
        @"[\s\u3000\.,!\?。！？，、；：""'“”‘’（）\(\)【】\[\]—\-·…~`]+",
        RegexOptions.Compiled);

    private static readonly Regex ParentheticalNoteRegex = new(
        @"\s*\([^)]*\)\s*",
        RegexOptions.Compiled);

    private static readonly Regex BracketTokenRegex = new(
        @"\[([^\]]+)\]",
        RegexOptions.Compiled);

    private static readonly Regex ClozeMarkerRegex = new(
        @"_{2,}|\{\{(\d+)\}\}|【(\d+)】",
        RegexOptions.Compiled);

    private static readonly string[] PlaceholderMarkers =
    [
        "lorem ipsum",
        "placeholder",
        "tbd",
        "todo",
        "coming soon",
        "sample question",
        "???"
    ];

    public static string NormalizeAnswerText(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        var nfkc = value.Normalize(NormalizationForm.FormKC);
        return PunctuationAndSpaceRegex.Replace(nfkc, string.Empty).Trim().ToLowerInvariant();
    }

    public static string StripParentheticalNote(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return string.Empty;
        return ParentheticalNoteRegex.Replace(value, " ").Trim();
    }

    public static string NormalizeType(string? rawType)
    {
        var t = (rawType ?? "multiple-choice").Trim().ToLowerInvariant();
        return t switch
        {
            "fill-in-the-blank" or "fill_blank" or "fill_in_blank" or "fill-blank" => "fill-blank",
            "sentence-ordering" or "sentence_order" or "sentence-order" => "sentence-order",
            "listening" or "listen-choice" => "listen-choice",
            "listen_fill_blank" or "listen-fillblank" => "listen-fill-blank",
            "listen_order" or "listen-sentence-order" or "listen-sentence-ordering" => "listen-order",
            "reading_cloze" or "cloze" or "reading-fill-blank" => "reading-cloze",
            "listening_true_false" => "listening_true_false",
            "reading_comprehension" or "choice" => "multiple-choice",
            "multiple-choice" or "matching" or "listen-fill-blank" or "listen-order" or "reading-cloze" or "chinese-to-vietnamese" or "vietnamese-to-chinese"
                or "pronunciation" or "speaking" or "hanzi-writing" => t,
            _ => "multiple-choice"
        };
    }

    public static string NormalizeSkill(string? rawSkill)
    {
        var s = (rawSkill ?? "grammar").Trim().ToLowerInvariant();
        return s switch
        {
            "vocabulary" or "grammar" or "listening" or "reading" or "sentence" or "comprehensive" => s,
            "writing" => "sentence",
            _ => "grammar"
        };
    }

    public static string NormalizeDifficulty(string? rawDifficulty, int hskLevel = 1)
    {
        var d = (rawDifficulty ?? string.Empty).Trim().ToUpperInvariant();
        if (d is "EASY" or "DỄ" or "DE") return "EASY";
        if (d is "HARD" or "KHÓ" or "KHO") return "HARD";
        if (d is "MEDIUM" or "TRUNG BÌNH" or "TRUNG BINH") return "MEDIUM";
        if (hskLevel <= 1) return "EASY";
        if (hskLevel >= 4) return "HARD";
        return "MEDIUM";
    }

    public static string NormalizeStatus(string? rawStatus, string fallback = "DRAFT")
    {
        var s = (rawStatus ?? fallback).Trim().ToUpperInvariant();
        return s is "DRAFT" or "PENDING_REVIEW" or "PUBLISHED" or "ARCHIVED" ? s : fallback;
    }

    public static string NormalizeReviewStatus(string? rawReviewStatus, string fallback = "DRAFT")
    {
        var s = (rawReviewStatus ?? fallback).Trim().ToUpperInvariant();
        return s is "DRAFT" or "PENDING_REVIEW" or "VALIDATED" or "NEEDS_ACADEMIC_REVIEW" or "APPROVED" or "REJECTED"
            ? s
            : fallback;
    }

    public static string NormalizeAdministrativeApprovalStatus(string? rawStatus, string fallback = "NONE")
    {
        var s = (rawStatus ?? fallback).Trim().ToUpperInvariant();
        return s is "NONE" or "APPROVED" or "REVOKED" ? s : fallback;
    }

    public static bool HasSubstantiveExplanation(string? explanation, string? correctAnswer)
    {
        if (string.IsNullOrWhiteSpace(explanation)) return false;
        var exp = explanation.Trim();
        if (exp.Length < 24) return false;

        var normExp = NormalizeAnswerText(exp);
        var normAns = NormalizeAnswerText(StripParentheticalNote(correctAnswer));
        if (string.IsNullOrEmpty(normExp)) return false;
        if (!string.IsNullOrEmpty(normAns) && normExp == normAns) return false;

        // Reject trivial tautologies like "Đáp án đúng là 'X' (nguồn ...)." without actual explanation
        if ((exp.StartsWith("Đáp án đúng là", StringComparison.OrdinalIgnoreCase) ||
             exp.StartsWith("Đáp án đúng:", StringComparison.OrdinalIgnoreCase) ||
             exp.StartsWith("Chữ Hán đúng là", StringComparison.OrdinalIgnoreCase)) &&
            exp.Length < 70 &&
            !exp.Contains("ngữ pháp", StringComparison.OrdinalIgnoreCase) &&
            !exp.Contains("Phân biệt", StringComparison.OrdinalIgnoreCase) &&
            !exp.Contains("Nghĩa", StringComparison.OrdinalIgnoreCase) &&
            !exp.Contains("Ví dụ", StringComparison.OrdinalIgnoreCase))
        {
            return false;
        }

        // Reject if removing answer and source boilerplate leaves almost nothing meaningful
        if (!string.IsNullOrEmpty(normAns) && normExp.StartsWith("đápánđúng" + normAns, StringComparison.Ordinal) &&
            normExp.Length - ("đápánđúng" + normAns).Length < 14)
        {
            return false;
        }

        return true;
    }

    public static bool IsPublishQualified(
        QuestionValidationResult validation,
        string? explanation,
        string? correctAnswer,
        out string failureReason)
    {
        if (!validation.IsValid)
        {
            failureReason = string.Join(" ", validation.Errors);
            return false;
        }

        if (!HasSubstantiveExplanation(explanation, correctAnswer))
        {
            failureReason = "Cần bổ sung giải thích đáp án bằng tiếng Việt đủ chi tiết (>= 24 ký tự, nêu lý do/ngữ pháp/phân biệt, không chỉ lặp lại đáp án) trước khi xuất bản.";
            return false;
        }

        failureReason = string.Empty;
        return true;
    }

    public static List<string> ParseOptions(string? optionsJson)
    {
        if (string.IsNullOrWhiteSpace(optionsJson)) return [];
        try
        {
            var list = JsonSerializer.Deserialize<List<string>>(optionsJson);
            return list?
                .Select(x => x?.Trim() ?? string.Empty)
                .ToList() ?? [];
        }
        catch
        {
            return [];
        }
    }

    public static List<string> ParseBracketedTokens(string? promptHanzi)
    {
        if (string.IsNullOrWhiteSpace(promptHanzi)) return [];
        var matches = BracketTokenRegex.Matches(promptHanzi)
            .Select(m => m.Groups[1].Value.Trim())
            .Where(s => !string.IsNullOrEmpty(s))
            .ToList();
        return matches.Count >= 2 ? matches : [];
    }

    public static string ComputeContentHash(
        int hskLevel,
        string? type,
        string? promptHanzi,
        string? promptVietnamese,
        string? correctAnswer)
    {
        var canonicalType = NormalizeType(type);
        var pHanzi = NormalizeAnswerText(promptHanzi);
        var pVi = NormalizeAnswerText(promptVietnamese);
        var ans = NormalizeAnswerText(StripParentheticalNote(correctAnswer));
        var payload = $"{hskLevel}|{canonicalType}|{pHanzi}|{pVi}|{ans}";
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(payload));
        return Convert.ToHexString(bytes).ToLowerInvariant();
    }

    public static QuestionValidationResult ValidateQuestion(
        string? type,
        string? skill,
        int hskLevel,
        string? difficulty,
        string? title,
        string? instruction,
        string? promptHanzi,
        string? promptPinyin,
        string? promptVietnamese,
        string? audioUrl,
        string? optionsJson,
        int? correctOptionIndex,
        string? correctAnswer,
        string? explanation,
        string? tags,
        IReadOnlyCollection<string>? sentenceTokens = null,
        IReadOnlyCollection<(string Id, string Hanzi, string Meaning)>? matchingPairs = null,
        string? readingPassage = null,
        IReadOnlyCollection<(string Answer, IReadOnlyCollection<string>? Options)>? clozeBlanks = null)
    {
        var errors = new List<string>();
        var warnings = new List<string>();

        var normalizedType = NormalizeType(type);
        var normalizedSkill = NormalizeSkill(skill);
        var normalizedDifficulty = NormalizeDifficulty(difficulty, hskLevel);

        if (hskLevel < 1 || hskLevel > 6)
        {
            errors.Add("HskLevel phải nằm trong khoảng 1..6.");
        }

        if ((normalizedType is "listen-fill-blank" or "listen-order" or "reading-cloze") && (hskLevel is < 1 or > 4))
        {
            errors.Add($"Bài tập {normalizedType} chỉ hỗ trợ HSK 1–4.");
        }

        if (string.IsNullOrWhiteSpace(title))
        {
            errors.Add("Tiêu đề câu hỏi không được để trống.");
        }

        if (string.IsNullOrWhiteSpace(instruction))
        {
            errors.Add("Hướng dẫn làm bài không được để trống.");
        }

        var combinedPrompt = string.Join(" ", new[] { title, promptHanzi, promptVietnamese, correctAnswer }
            .Where(s => !string.IsNullOrWhiteSpace(s))).ToLowerInvariant();

        if (string.IsNullOrWhiteSpace(promptHanzi) && string.IsNullOrWhiteSpace(promptVietnamese))
        {
            errors.Add("Câu hỏi phải có ít nhất PromptHanzi hoặc PromptVietnamese.");
        }

        foreach (var marker in PlaceholderMarkers)
        {
            if (combinedPrompt.Contains(marker, StringComparison.OrdinalIgnoreCase))
            {
                errors.Add($"Phát hiện nội dung giữ chỗ (placeholder): '{marker}'.");
                break;
            }
        }

        if (!string.IsNullOrWhiteSpace(audioUrl) &&
            (audioUrl.Contains("placeholder", StringComparison.OrdinalIgnoreCase) ||
             audioUrl.Contains("example.com", StringComparison.OrdinalIgnoreCase)))
        {
            errors.Add("AudioUrl trỏ tới placeholder hoặc domain không hợp lệ.");
        }

        var options = ParseOptions(optionsJson);
        int? resolvedCorrectIdx = correctOptionIndex;
        var resolvedCorrectAns = correctAnswer?.Trim();

        // Structured questions use their own pairs, tokens or per-blank options.
        if (normalizedType is "matching" or "listen-order" or "listen-fill-blank" or "reading-cloze" && options.Count > 0)
            errors.Add("Dạng bài có cấu trúc không sử dụng Options cấp câu hỏi.");

        if (options.Count > 0)
        {
            if (options.Count < 2)
            {
                errors.Add("Câu hỏi trắc nghiệm phải có ít nhất 2 phương án.");
            }

            if (options.Any(string.IsNullOrWhiteSpace))
            {
                errors.Add("Có phương án trả lời bị rỗng.");
            }

            var distinctNormalized = options
                .Select(NormalizeAnswerText)
                .Where(s => !string.IsNullOrEmpty(s))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Count();

            if (distinctNormalized < options.Count)
            {
                errors.Add("Các phương án trả lời bị trùng lặp sau khi chuẩn hóa.");
            }

            if (!resolvedCorrectIdx.HasValue || resolvedCorrectIdx.Value < 0 || resolvedCorrectIdx.Value >= options.Count)
            {
                // Recover index cleanly only if CorrectAnswer matches exactly one option
                if (!string.IsNullOrWhiteSpace(resolvedCorrectAns))
                {
                    var normAns = NormalizeAnswerText(resolvedCorrectAns);
                    var idx = options.FindIndex(o => NormalizeAnswerText(o) == normAns);
                    if (idx >= 0)
                    {
                        resolvedCorrectIdx = idx;
                    }
                }
            }

            if (!resolvedCorrectIdx.HasValue || resolvedCorrectIdx.Value < 0 || resolvedCorrectIdx.Value >= options.Count)
            {
                errors.Add("CorrectOptionIndex nằm ngoài phạm vi Options.");
            }
            else if (string.IsNullOrWhiteSpace(resolvedCorrectAns))
            {
                resolvedCorrectAns = options[resolvedCorrectIdx.Value];
            }
        }
        else if (normalizedType == "matching")
        {
            if ((matchingPairs?.Count ?? 0) < 2)
            {
                errors.Add("Bài tập nối cặp cần ít nhất 2 cặp.");
            }
            if (matchingPairs is { Count: > 0 } &&
                (matchingPairs.Any(p => string.IsNullOrWhiteSpace(p.Id) || string.IsNullOrWhiteSpace(p.Hanzi) || string.IsNullOrWhiteSpace(p.Meaning)) ||
                 matchingPairs.Select(p => p.Id.Trim()).Distinct(StringComparer.Ordinal).Count() != matchingPairs.Count ||
                 matchingPairs.Select(p => NormalizeAnswerText(p.Hanzi)).Distinct().Count() != matchingPairs.Count ||
                 matchingPairs.Select(p => NormalizeAnswerText(p.Meaning)).Distinct().Count() != matchingPairs.Count))
            {
                errors.Add("Mỗi cặp nối cần ID, chữ Hán, nghĩa và các giá trị không được trùng.");
            }
        }
        else if (normalizedType == "listen-order")
        {
            if (string.IsNullOrWhiteSpace(audioUrl)) errors.Add("Bài nghe sắp xếp cần AudioUrl.");
            var tokens = sentenceTokens?.ToList() ?? ParseBracketedTokens(promptHanzi);
            if (tokens.Count < 2 || tokens.Any(string.IsNullOrWhiteSpace))
                errors.Add("Bài nghe sắp xếp cần ít nhất 2 sentenceTokens.");
            if (string.IsNullOrWhiteSpace(resolvedCorrectAns)) errors.Add("Bài nghe sắp xếp thiếu CorrectAnswer.");
            else if (NormalizeAnswerText(string.Concat(tokens)) != NormalizeAnswerText(resolvedCorrectAns))
                errors.Add("Các sentenceTokens phải ghép thành CorrectAnswer.");
        }
        else if (normalizedType is "listen-fill-blank" or "reading-cloze")
        {
            if (normalizedType == "listen-fill-blank" && string.IsNullOrWhiteSpace(audioUrl))
                errors.Add("Bài nghe điền khuyết cần AudioUrl.");
            if (normalizedType == "reading-cloze" && string.IsNullOrWhiteSpace(readingPassage))
                errors.Add("Bài đọc điền khuyết cần ReadingPassage.");
            if ((clozeBlanks?.Count ?? 0) < 1 || clozeBlanks!.Any(b => NormalizeAnswerText(b.Answer).Length == 0))
                errors.Add("Bài điền khuyết cần ít nhất một clozeBlank có đáp án.");
            if (normalizedType == "reading-cloze" && (clozeBlanks?.Count ?? 0) < 2)
                errors.Add("Bài đọc nhiều chỗ trống cần ít nhất 2 clozeBlanks.");
            var passage = normalizedType == "reading-cloze" ? readingPassage : promptHanzi;
            var markers = ClozeMarkerRegex.Matches(passage ?? string.Empty).Cast<Match>().ToList();
            if (markers.Count != (clozeBlanks?.Count ?? 0))
                errors.Add("Số chỗ trống trong văn bản phải bằng số clozeBlanks.");
            var numbered = markers.Where(m => m.Groups[1].Success || m.Groups[2].Success)
                .Select(m => m.Groups[1].Success ? m.Groups[1].Value : m.Groups[2].Value).ToList();
            if (numbered.Count > 0 && (numbered.Count != markers.Count ||
                !numbered.SequenceEqual(Enumerable.Range(1, markers.Count).Select(i => i.ToString()))))
                errors.Add("Chỗ trống đánh số phải theo thứ tự từ 1.");
            if (clozeBlanks?.Any(b => b.Options is { Count: > 0 } &&
                (b.Options.Count < 2 || b.Options.Any(string.IsNullOrWhiteSpace) ||
                 b.Options.Select(NormalizeAnswerText).Distinct().Count() != b.Options.Count ||
                 !b.Options.Any(o => NormalizeAnswerText(o) == NormalizeAnswerText(b.Answer)))) == true)
                errors.Add("Phương án mỗi chỗ trống cần ít nhất 2 giá trị khác nhau và chứa đáp án đúng.");
        }
        else if (normalizedType == "sentence-order")
        {
            var tokens = sentenceTokens?.ToList() ?? ParseBracketedTokens(promptHanzi);
            if (tokens.Count < 2)
            {
                errors.Add("Bài tập sắp xếp câu không có Options cần ít nhất 2 token [..].");
            }
            if (string.IsNullOrWhiteSpace(resolvedCorrectAns))
            {
                errors.Add("Bài tập sắp xếp câu thiếu CorrectAnswer.");
            }
        }
        else
        {
            if (string.IsNullOrWhiteSpace(resolvedCorrectAns))
            {
                errors.Add("Câu hỏi tự luận / điền khuyết thiếu CorrectAnswer.");
            }
        }

        if (!HasSubstantiveExplanation(explanation, resolvedCorrectAns))
        {
            warnings.Add(string.IsNullOrWhiteSpace(explanation)
                ? "Thiếu giải thích chi tiết (Explanation)."
                : "Giải thích còn sơ sài hoặc chỉ lặp lại đáp án; nên bổ sung lý do ngữ pháp/ngữ nghĩa.");
        }
        if (string.IsNullOrWhiteSpace(promptPinyin) && !string.IsNullOrWhiteSpace(promptHanzi))
        {
            warnings.Add("Nên bổ sung PromptPinyin cho câu có Hanzi.");
        }

        // Compute deterministic 0..100 quality score
        double score = 0;
        if (errors.Count == 0) score += 55;
        if (HasSubstantiveExplanation(explanation, resolvedCorrectAns)) score += 20;
        else if (!string.IsNullOrWhiteSpace(explanation) && explanation.Trim().Length >= 10) score += 5;
        if (!string.IsNullOrWhiteSpace(promptPinyin)) score += 10;
        if (!string.IsNullOrWhiteSpace(promptVietnamese)) score += 5;
        if (options.Count >= 4 || normalizedType is "fill-blank" or "sentence-order") score += 5;
        if (!string.IsNullOrWhiteSpace(tags)) score += 5;

        var contentHash = ComputeContentHash(
            hskLevel,
            normalizedType,
            promptHanzi,
            promptVietnamese,
            resolvedCorrectAns);

        return new QuestionValidationResult(
            IsValid: errors.Count == 0,
            Errors: errors,
            Warnings: warnings,
            QualityScore: Math.Round(Math.Clamp(score, 0, 100), 1),
            NormalizedType: normalizedType,
            NormalizedSkill: normalizedSkill,
            NormalizedDifficulty: normalizedDifficulty,
            NormalizedCorrectAnswer: resolvedCorrectAns,
            NormalizedCorrectOptionIndex: resolvedCorrectIdx,
            ContentHash: contentHash);
    }

    public static (bool IsCorrect, string GivenAnswer) GradeSubmission(
        ExerciseEntity exercise,
        int? selectedOption,
        List<string>? orderedTokens,
        List<string>? matchedPairs,
        string? textAnswer,
        List<string>? clozeAnswers = null,
        IReadOnlyCollection<string>? expectedClozeAnswers = null,
        IReadOnlyCollection<string>? expectedSentenceTokens = null,
        IReadOnlyCollection<string>? expectedMatchingIds = null,
        IReadOnlyCollection<MatchingSelectionDto>? matchingSelections = null,
        IReadOnlyCollection<(string LeftId, string RightId)>? expectedMatchingSelections = null)
    {
        var normalizedType = NormalizeType(exercise.Type);
        var options = ParseOptions(exercise.OptionsJson);
        var sentenceTokens = expectedSentenceTokens?.ToList() ?? ParseBracketedTokens(exercise.PromptHanzi);

        if (normalizedType is "matching" or "listen-order" or "listen-fill-blank" or "reading-cloze" && options.Count > 0)
            return (false, string.Empty);

        var hasTokenBuilder = normalizedType is "sentence-order" or "listen-order"
            && sentenceTokens.Count > 0
            && options.Count == 0;

        if (hasTokenBuilder)
        {
            var submitted = orderedTokens ?? [];
            var expectedTokens = sentenceTokens.GroupBy(t => t.Trim(), StringComparer.Ordinal)
                .ToDictionary(g => g.Key, g => g.Count(), StringComparer.Ordinal);
            var submittedTokens = submitted.GroupBy(t => t.Trim(), StringComparer.Ordinal)
                .ToDictionary(g => g.Key, g => g.Count(), StringComparer.Ordinal);
            var sameTokens = expectedTokens.Count == submittedTokens.Count &&
                expectedTokens.All(p => submittedTokens.TryGetValue(p.Key, out var count) && count == p.Value);
            var assembled = string.Join(string.Empty, submitted);
            var normUser = NormalizeAnswerText(assembled);
            var targetRaw = NormalizeAnswerText(exercise.CorrectAnswer);
            var targetStripped = NormalizeAnswerText(StripParentheticalNote(exercise.CorrectAnswer));
            var isCorrect = sameTokens && normUser.Length > 0 && (normUser == targetRaw || normUser == targetStripped);
            return (isCorrect, assembled);
        }

        if (normalizedType == "listen-order") return (false, string.Empty);

        if (normalizedType == "matching" && options.Count == 0 && (expectedMatchingSelections?.Count ?? 0) > 0)
        {
            var expected = expectedMatchingSelections!.Select(x => $"{x.LeftId}\u001f{x.RightId}").ToHashSet(StringComparer.Ordinal);
            var submitted = matchingSelections ?? [];
            var submittedKeys = submitted.Select(x => $"{x.LeftId}\u001f{x.RightId}").ToList();
            var isCorrect = submittedKeys.Count == expected.Count
                && submittedKeys.Distinct(StringComparer.Ordinal).Count() == expected.Count
                && submittedKeys.All(expected.Contains)
                && submitted.Select(x => x.LeftId).Distinct(StringComparer.Ordinal).Count() == expected.Count
                && submitted.Select(x => x.RightId).Distinct(StringComparer.Ordinal).Count() == expected.Count;
            return (isCorrect, $"{submitted.Count}/{expected.Count} pairings");
        }

        if (normalizedType == "matching" && options.Count == 0 && (expectedMatchingIds?.Count ?? 0) > 0)
        {
            var expectedIds = expectedMatchingIds!.ToHashSet(StringComparer.Ordinal);
            var submittedIds = matchedPairs ?? [];
            var isCorrect = submittedIds.Count == expectedIds.Count
                && submittedIds.Distinct(StringComparer.Ordinal).Count() == expectedIds.Count
                && submittedIds.All(expectedIds.Contains);
            return (isCorrect, $"{submittedIds.Count}/{expectedIds.Count}");
        }

        // Missing matching keys cannot establish correctness.
        if (normalizedType == "matching" && options.Count == 0)
            return (false, string.Empty);

        if ((normalizedType is "reading-cloze" or "listen-fill-blank") && (expectedClozeAnswers?.Count ?? 0) > 0)
        {
            var expected = expectedClozeAnswers!.ToList();
            var given = clozeAnswers ?? [];
            var isCorrect = given.Count == expected.Count && given.Zip(expected)
                .All(pair => NormalizeAnswerText(pair.Second).Length > 0 &&
                    NormalizeAnswerText(pair.First) == NormalizeAnswerText(pair.Second));
            return (isCorrect, string.Join("|", given));
        }

        if (normalizedType is "reading-cloze" or "listen-fill-blank") return (false, string.Empty);

        if (options.Count > 0)
        {
            var isCorrect = selectedOption.HasValue
                && exercise.CorrectOptionIndex.HasValue
                && selectedOption.Value == exercise.CorrectOptionIndex.Value;
            var givenAnswer = selectedOption.HasValue && selectedOption.Value >= 0 && selectedOption.Value < options.Count
                ? options[selectedOption.Value]
                : string.Empty;
            return (isCorrect, givenAnswer);
        }

        var trimmed = (textAnswer ?? string.Empty).Trim();
        var userNorm = NormalizeAnswerText(trimmed);
        var cand1 = NormalizeAnswerText(exercise.CorrectAnswer);
        var cand2 = NormalizeAnswerText(StripParentheticalNote(exercise.CorrectAnswer));
        var ok = userNorm.Length > 0 && (userNorm == cand1 || (cand2.Length > 0 && userNorm == cand2));
        return (ok, trimmed);
    }
}

