using ZhongWenHub.Business.QuestionBank.DTOs;
using ZhongWenHub.Business.QuestionBank.Helpers;
using ZhongWenHub.Data.Entities.Content;

namespace ZhongWenHub.UnitTests;

public class StructuredPracticeValidationTests
{
    private static QuestionValidationResult Validate(
        string type, string prompt = "我___去学校。", string? answer = null,
        IReadOnlyCollection<string>? tokens = null,
        IReadOnlyCollection<(string Id, string Hanzi, string Meaning)>? pairs = null,
        string? passage = null,
        IReadOnlyCollection<(string Answer, IReadOnlyCollection<string>? Options)>? blanks = null,
        string? options = null) => QuestionValidationHelper.ValidateQuestion(
            type, "listening", 1, "EASY", "Luyện tập HSK 1", "Hoàn thành câu hỏi.",
            prompt, null, null, "/audio/lesson.mp3", options, null, answer,
            "Từ chỉ thời gian thường đứng trước động từ trong câu tiếng Trung.", null,
            tokens, pairs, passage, blanks);

    [Fact]
    public void MatchingRequiresDistinctCompletePairsAndNoQuestionOptions()
    {
        var pairs = new[] { ("1", "学校", "trường học"), ("2", "老师", "giáo viên") };
        Assert.True(Validate("matching", pairs: pairs).IsValid);
        Assert.False(Validate("matching", answer: "学校", pairs: [pairs[0]]).IsValid);
        Assert.False(Validate("matching", pairs: [("1", "学校", "trường học"), ("2", "老师", "trường học")]).IsValid);
        Assert.False(Validate("matching", pairs: pairs, options: "[\"A\",\"B\"]").IsValid);
    }

    [Fact]
    public void ListenOrderChecksTokensAndRejectsInventedSubmissionTokens()
    {
        Assert.True(Validate("listen-order", answer: "我去学校。", tokens: ["我", "去", "学校"]).IsValid);
        Assert.False(Validate("listen-order", answer: "我去学校。", tokens: ["学校", "我", "去"]).IsValid);
        Assert.False(Validate("listen-order", answer: "我去学校。", tokens: ["学校", "你", "去"]).IsValid);
        var exercise = new ExerciseEntity { Type = "listen-order", CorrectAnswer = "我去学校。" };
        var expected = new[] { "学校", "我", "去" };
        Assert.True(QuestionValidationHelper.GradeSubmission(exercise, null, ["我", "去", "学校"], null, null,
            expectedSentenceTokens: expected).IsCorrect);
        Assert.False(QuestionValidationHelper.GradeSubmission(exercise, null, ["我去学校"], null, null,
            expectedSentenceTokens: expected).IsCorrect);
        Assert.False(QuestionValidationHelper.GradeSubmission(exercise, null, null, null, "我去学校").IsCorrect);
    }

    [Fact]
    public void ClozeRequiresMatchingMarkersAndValidOptions()
    {
        (string Answer, IReadOnlyCollection<string>? Options)[] blanks = [("今天", null), ("学校", null)];
        Assert.True(Validate("reading-cloze", passage: "{{1}}我去【2】。", blanks: blanks).IsValid);
        Assert.False(Validate("reading-cloze", passage: "{{1}}我去{{1}}。", blanks: blanks).IsValid);
        Assert.False(Validate("reading-cloze", passage: "我去___。", blanks: blanks).IsValid);
        Assert.True(Validate("listen-fill-blank", prompt: "我___去学校。", blanks: [("今天", null)]).IsValid);
        Assert.False(Validate("listen-fill-blank", prompt: "我___去学校。", blanks: [("今天", new[] { "明天", "昨天" })]).IsValid);
    }

    [Theory]
    [InlineData("reading-cloze")]
    [InlineData("listen-fill-blank")]
    public void ClozeGradingRequiresServerAnswerKeys(string type)
    {
        var exercise = new ExerciseEntity { Type = type, CorrectAnswer = "今天" };
        Assert.False(QuestionValidationHelper.GradeSubmission(exercise, null, null, null, "今天").IsCorrect);
        Assert.True(QuestionValidationHelper.GradeSubmission(exercise, null, null, null, null,
            ["今天", "学校。"], ["今天", "学校"]).IsCorrect);
        Assert.False(QuestionValidationHelper.GradeSubmission(exercise, null, null, null, null,
            ["学校", "今天"], ["今天", "学校"]).IsCorrect);
    }
}
