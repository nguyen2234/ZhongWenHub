using ZhongWenHub.Business.Teacher.Services;

namespace ZhongWenHub.UnitTests;

public class AssignmentAnswerEvaluatorTests
{
    [Theory]
    [InlineData("true", null, "A", true)]
    [InlineData("Sai", null, "B", true)]
    [InlineData("Đúng", null, "B", false)]
    [InlineData("A", "[\"Sai\",\"Đúng\"]", "A", true)]
    [InlineData("true", "[\"Sai\",\"Đúng\"]", "B", true)]
    [InlineData("A", null, "A", false)]
    [InlineData("A", "[\"Một\",\"Hai\"]", "A", false)]
    public void TrueFalse_UsesExplicitAnswerAndChoiceOrder(string answer, string? options, string submitted, bool expected)
    {
        Assert.Equal(expected, AssignmentAnswerEvaluator.IsCorrect("TRUE_FALSE", answer, options, submitted));
    }

    [Fact]
    public void TrueFalse_RejectsMissingOrAmbiguousKeys()
    {
        Assert.False(AssignmentAnswerEvaluator.TryTrueFalseChoices("A", null, out _, out _));
        Assert.False(AssignmentAnswerEvaluator.TryTrueFalseChoices("true", "[\"Đúng\",\"true\"]", out _, out _));
        Assert.True(AssignmentAnswerEvaluator.TryTrueFalseChoices("false", null, out var choices, out var letter));
        Assert.Equal(new[] { "Đúng", "Sai" }, choices);
        Assert.Equal("B", letter);
    }
}
