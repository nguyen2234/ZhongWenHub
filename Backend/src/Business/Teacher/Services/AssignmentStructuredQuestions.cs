using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using ZhongWenHub.Business.Teacher.DTOs;

namespace ZhongWenHub.Business.Teacher.Services;

// The assignment contract stores the source choices as a string list and the
// answer key as text. Matching keys are JSON maps of left text to right text.
public static class AssignmentStructuredQuestions
{
    private static string OpaqueId(Guid questionId, string side, string value) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{questionId:N}|{side}|{value}"))).ToLowerInvariant();

    private static bool TryOptions(string? json, out List<string> options)
    {
        options = [];
        try
        {
            options = JsonSerializer.Deserialize<List<string>>(json ?? "") ?? [];
            return options.Count is >= 2 and <= 80 && options.All(x => !string.IsNullOrWhiteSpace(x));
        }
        catch (JsonException) { return false; }
    }

    private static bool TryMap(string? json, out Dictionary<string, string> map)
    {
        map = new(StringComparer.Ordinal);
        try
        {
            using var document = JsonDocument.Parse(json ?? "");
            if (document.RootElement.ValueKind != JsonValueKind.Object) return false;
            foreach (var property in document.RootElement.EnumerateObject())
            {
                if (string.IsNullOrWhiteSpace(property.Name) || property.Value.ValueKind != JsonValueKind.String
                    || string.IsNullOrWhiteSpace(property.Value.GetString())
                    || !map.TryAdd(property.Name, property.Value.GetString()!)) return false;
            }
            return map.Count is >= 2 and <= 40 && map.Values.Distinct(StringComparer.Ordinal).Count() == map.Count;
        }
        catch (JsonException) { return false; }
    }

    private static string NormalizeSentence(string text) =>
        string.Concat(text.Where(c => !char.IsWhiteSpace(c)));

    // Match whole tokens, including repeated tokens. Bound the search for
    // ambiguous inputs so authoring validation cannot consume unbounded CPU.
    private static bool CanBuildSentence(List<string> options, string answer)
    {
        var tokens = options.Select(NormalizeSentence).ToArray();
        var target = NormalizeSentence(answer);
        if (tokens.Any(string.IsNullOrEmpty) || tokens.Sum(t => t.Length) != target.Length) return false;
        var visited = new HashSet<ulong>();
        bool Visit(ulong used, int offset, int count)
        {
            if (count == tokens.Length) return offset == target.Length;
            if (visited.Count >= 10000 || !visited.Add(used)) return false;
            var tried = new HashSet<string>(StringComparer.Ordinal);
            for (var i = 0; i < tokens.Length; i++)
            {
                var bit = 1UL << i;
                if ((used & bit) != 0 || !tried.Add(tokens[i])
                    || !target.AsSpan(offset).StartsWith(tokens[i].AsSpan(), StringComparison.Ordinal)) continue;
                if (Visit(used | bit, offset + tokens[i].Length, count + 1)) return true;
            }
            return false;
        }
        return Visit(0, 0, 0);
    }

    public static bool IsValid(string? type, string? answer, string? optionsJson)
    {
        if (optionsJson?.Length > 4000 || answer?.Length > 2000
            || !TryOptions(optionsJson, out var options) || string.IsNullOrWhiteSpace(answer)) return false;
        if (string.Equals(type, "SENTENCE_ORDER", StringComparison.OrdinalIgnoreCase))
            return options.Count <= 40 && options.Distinct(StringComparer.Ordinal).Count() > 1
                && CanBuildSentence(options, answer);
        if (!string.Equals(type, "MATCHING", StringComparison.OrdinalIgnoreCase) || !TryMap(answer, out var map)) return false;
        return options.Count == map.Count * 2
            && options.Distinct(StringComparer.Ordinal).Count() == options.Count
            && map.Keys.Concat(map.Values).ToHashSet(StringComparer.Ordinal).SetEquals(options);
    }

    public static List<string>? SentenceTokens(Guid questionId, string? answer, string? optionsJson)
    {
        if (!IsValid("SENTENCE_ORDER", answer, optionsJson) || !TryOptions(optionsJson, out var tokens)) return null;
        var shuffled = tokens.Select((text, i) => (text, key: OpaqueId(questionId, "token", $"{i}|{text}")))
            .OrderBy(x => x.key, StringComparer.Ordinal).Select(x => x.text).ToList();
        if (shuffled.SequenceEqual(tokens) && shuffled.Distinct(StringComparer.Ordinal).Count() > 1)
        {
            var other = shuffled.FindIndex(x => x != shuffled[0]);
            (shuffled[0], shuffled[other]) = (shuffled[other], shuffled[0]);
        }
        return shuffled;
    }

    public static StudentHomeworkMatchingDataDto? MatchingData(Guid questionId, string? answer, string? optionsJson)
    {
        if (!IsValid("MATCHING", answer, optionsJson) || !TryMap(answer, out var map)) return null;
        List<StudentHomeworkMatchingItemDto> Items(IEnumerable<string> values, string side) => values
            .Select(value => new StudentHomeworkMatchingItemDto(OpaqueId(questionId, side, value), value))
            .OrderBy(item => item.Id, StringComparer.Ordinal).ToList();
        return new(Items(map.Keys, "left"), Items(map.Values, "right"));
    }

    public static bool IsCorrect(string? type, string? answer, string? optionsJson, string? submitted, Guid questionId)
    {
        if (!IsValid(type, answer, optionsJson) || string.IsNullOrWhiteSpace(submitted)) return false;
        if (string.Equals(type, "SENTENCE_ORDER", StringComparison.OrdinalIgnoreCase))
        {
            if (!TryOptions(optionsJson, out var tokens)) return false;
            try
            {
                var ordered = JsonSerializer.Deserialize<List<string>>(submitted);
                return ordered != null && ordered.Count == tokens.Count
                    && ordered.OrderBy(x => x, StringComparer.Ordinal).SequenceEqual(tokens.OrderBy(x => x, StringComparer.Ordinal))
                    && NormalizeSentence(string.Concat(ordered)) == NormalizeSentence(answer!);
            }
            catch (JsonException) { return false; }
        }
        if (!TryMap(answer, out var expected)) return false;
        try
        {
            using var document = JsonDocument.Parse(submitted);
            if (document.RootElement.ValueKind != JsonValueKind.Object) return false;
            var pairs = document.RootElement.EnumerateObject().ToList();
            var expectedIds = expected.ToDictionary(p => OpaqueId(questionId, "left", p.Key),
                p => OpaqueId(questionId, "right", p.Value), StringComparer.Ordinal);
            return pairs.Count == expectedIds.Count && pairs.Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() == pairs.Count
                && pairs.All(p => p.Value.ValueKind == JsonValueKind.String
                    && expectedIds.TryGetValue(p.Name, out var right) && right == p.Value.GetString());
        }
        catch (JsonException) { return false; }
    }
}
