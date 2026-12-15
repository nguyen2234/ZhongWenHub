using System.Text.Json;
using Xunit;
using ZhongWenHub.Business.Content;

namespace ZhongWenHub.UnitTests;

public sealed class YouTubeTranscriptImportTests
{
    [Fact]
    public void ParseDraft_MapsMillisecondsAndAllowsMissingTranslation()
    {
        var result = YouTubeTranscriptImportService.ParseDraft("""
            [{"order":0,"startMs":1250,"endMs":2410,"chineseText":"你好","pinyin":"nǐ hǎo","vietnameseText":null}]
            """, 3);
        var segment = Assert.Single(result);
        Assert.Equal(1250, segment.StartMs);
        Assert.Equal(2410, segment.EndMs);
        Assert.Equal("你好", segment.ChineseText);
        Assert.Null(segment.VietnameseText);
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("""[{"order":0,"startMs":1,"endMs":4000,"chineseText":"你好"}]""")]
    [InlineData("""[{"order":0,"startMs":1,"endMs":1,"chineseText":"你好"}]""")]
    [InlineData("""[{"order":0,"startMs":1,"endMs":2,"chineseText":""}]""")]
    [InlineData("""[{"order":0,"startMs":1,"endMs":2,"chineseText":"你"},{"order":0,"startMs":2,"endMs":3,"chineseText":"好"}]""")]
    public void ParseDraft_RejectsInvalidSegments(string json) =>
        Assert.Throws<JsonException>(() => YouTubeTranscriptImportService.ParseDraft(json, 3));

    [Fact]
    public async Task ImportAsync_RejectsUrlBeforeStartingPython()
    {
        var service = new YouTubeTranscriptImportService(new Microsoft.Extensions.Configuration.ConfigurationBuilder().Build());
        var error = await Assert.ThrowsAsync<SubtitleGenerationException>(() => service.ImportAsync("https://example.com", 3, default));
        Assert.Equal(400, error.StatusCode);
    }
}
