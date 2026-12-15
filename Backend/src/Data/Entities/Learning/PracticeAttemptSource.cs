namespace ZhongWenHub.Data.Entities.Learning;

/// <summary>Marks self-reported legacy attempts without changing the database schema.</summary>
public static class PracticeAttemptSource
{
    public const string LegacyPrefix = "legacy_";
    public const int MaxExerciseIdLength = 100;
    public const int MaxLegacyExerciseIdLength = MaxExerciseIdLength - 7;

    public static string MarkLegacy(string exerciseId)
    {
        if (string.IsNullOrWhiteSpace(exerciseId) || exerciseId.Length > MaxLegacyExerciseIdLength)
            throw new ArgumentException("Mã bài luyện tập không hợp lệ.", nameof(exerciseId));
        return LegacyPrefix + exerciseId;
    }

    public static string RestoreLegacy(string exerciseId) =>
        exerciseId.StartsWith(LegacyPrefix, StringComparison.Ordinal)
            ? exerciseId[LegacyPrefix.Length..] : exerciseId;
}
