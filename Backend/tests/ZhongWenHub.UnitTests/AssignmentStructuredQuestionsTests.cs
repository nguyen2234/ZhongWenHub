using System;
using System.Collections.Generic;
using System.Text.Json;
using ZhongWenHub.Business.Teacher.Services;
using Xunit;

namespace ZhongWenHub.UnitTests;

public class AssignmentStructuredQuestionsTests
{
    [Fact]
    public void SentenceOrder_RequiresEveryTokenAndCorrectOrder()
    {
        const string tokens = """["我","喜欢","中文"]""";
        const string answer = "我喜欢中文";
        var id = Guid.NewGuid();
        Assert.True(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", answer, tokens));
        Assert.Equal(3, AssignmentStructuredQuestions.SentenceTokens(id, answer, tokens)!.Count);
        Assert.True(AssignmentAnswerEvaluator.IsCorrect("SENTENCE_ORDER", answer, tokens, """["我","喜欢","中文"]""", id));
        Assert.False(AssignmentAnswerEvaluator.IsCorrect("SENTENCE_ORDER", answer, tokens, """["中文","我","喜欢"]""", id));
        Assert.False(AssignmentAnswerEvaluator.IsCorrect("SENTENCE_ORDER", answer, tokens, """["我","喜欢","喜欢","中文"]""", id));
        Assert.False(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", "我喜欢苹果", tokens));
        Assert.False(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", "acbd", """["ab","cd"]"""));
        Assert.True(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", "ababc", """["ab","c","ab"]"""));
        Assert.False(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", new string('a', 2001), tokens));
        Assert.False(AssignmentStructuredQuestions.IsValid("SENTENCE_ORDER", answer, new string(' ', 4001) + tokens));
    }

    [Fact]
    public void Matching_OnlyAcceptsCompleteOpaquePairsForThisQuestion()
    {
        var id = Guid.NewGuid();
        const string options = """["你","好","bạn","tốt"]""";
        const string key = """{"你":"bạn","好":"tốt"}""";
        var data = AssignmentStructuredQuestions.MatchingData(id, key, options)!;
        Assert.Equal(2, data.LeftItems.Count);
        Assert.Equal(2, data.RightItems.Count);
        var left = new Dictionary<string, string>();
        foreach (var item in data.LeftItems)
        {
            var right = data.RightItems.Find(r => r.Text == (item.Text == "你" ? "bạn" : "tốt"))!;
            left[item.Id] = right.Id;
        }
        var submission = JsonSerializer.Serialize(left);
        Assert.True(AssignmentAnswerEvaluator.IsCorrect("MATCHING", key, options, submission, id));
        Assert.False(AssignmentAnswerEvaluator.IsCorrect("MATCHING", key, options, submission, Guid.NewGuid()));
        left.Remove(data.LeftItems[0].Id);
        Assert.False(AssignmentAnswerEvaluator.IsCorrect("MATCHING", key, options, JsonSerializer.Serialize(left), id));
        Assert.False(AssignmentAnswerEvaluator.IsCorrect("MATCHING", key, options, """{"你":"bạn","好":"tốt"}""", id));
        Assert.Null(AssignmentStructuredQuestions.MatchingData(id, """{"你":"bạn","好":"bạn"}""", options));
    }
}
