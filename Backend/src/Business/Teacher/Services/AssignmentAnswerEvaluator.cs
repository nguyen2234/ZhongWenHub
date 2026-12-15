using System;
using System.Collections.Generic;
using System.Text.Json;

namespace ZhongWenHub.Business.Teacher.Services;

public static class AssignmentAnswerEvaluator
{
    private static bool TryBoolean(string? value, out bool result)
    {
        switch (value?.Trim().ToLowerInvariant())
        {
            case "true": case "đúng": result = true; return true;
            case "false": case "sai": result = false; return true;
            default: result = false; return false;
        }
    }

    public static bool TryTrueFalseChoices(string? correctAnswer, string? optionsJson, out List<string> choices, out string correctLetter)
    {
        choices = [];
        correctLetter = string.Empty;
        List<string>? original = null;
        if (!string.IsNullOrWhiteSpace(optionsJson))
        {
            try { original = JsonSerializer.Deserialize<List<string>>(optionsJson); }
            catch (JsonException) { return false; }
        }
        if (original is { Count: > 0 })
        {
            if (original.Count != 2 || !TryBoolean(original[0], out var first) ||
                !TryBoolean(original[1], out var second) || first == second) return false;
            choices = original;
        }
        else
        {
            choices = ["Đúng", "Sai"];
        }

        var answer = correctAnswer?.Trim();
        if (TryBoolean(answer, out var expected))
        {
            correctLetter = TryBoolean(choices[0], out var first) && first == expected ? "A" : "B";
            return true;
        }
        // A/B are meaningful only when the original choices establish their order.
        if (original is { Count: 2 } && (string.Equals(answer, "A", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(answer, "B", StringComparison.OrdinalIgnoreCase)))
        {
            correctLetter = answer!.ToUpperInvariant();
            return true;
        }
        choices = [];
        return false;
    }

    public static bool IsCorrect(string? questionType, string? correctAnswer, string? optionsJson, string? submitted, Guid questionId = default)
    {
        if (string.Equals(questionType, "SENTENCE_ORDER", StringComparison.OrdinalIgnoreCase)
            || string.Equals(questionType, "MATCHING", StringComparison.OrdinalIgnoreCase))
            return AssignmentStructuredQuestions.IsCorrect(questionType, correctAnswer, optionsJson, submitted, questionId);
        if (string.Equals(questionType, "TRUE_FALSE", StringComparison.OrdinalIgnoreCase))
        {
            if (!TryTrueFalseChoices(correctAnswer, optionsJson, out var choices, out var letter)) return false;
            var answer = submitted?.Trim();
            if (string.Equals(answer, letter, StringComparison.OrdinalIgnoreCase)) return true;
            return TryBoolean(answer, out var given) && TryBoolean(choices[letter == "A" ? 0 : 1], out var expected) && given == expected;
        }
        return !string.IsNullOrWhiteSpace(submitted) && !string.IsNullOrWhiteSpace(correctAnswer) &&
            string.Equals(submitted.Trim(), correctAnswer.Trim(), StringComparison.OrdinalIgnoreCase);
    }
}
