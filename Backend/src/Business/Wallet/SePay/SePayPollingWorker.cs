using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayPollingWorker(IServiceScopeFactory scopes, ILogger<SePayPollingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var failureDelaySeconds = 30;
        while (!stoppingToken.IsCancellationRequested)
        {
            var delaySeconds = 30;
            try
            {
                using var scope = scopes.CreateScope();
                var service = scope.ServiceProvider.GetRequiredService<ISePayPollingService>();
                await service.PollOnceAsync(stoppingToken);
                failureDelaySeconds = 30;
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (SePayRateLimitException ex)
            {
                delaySeconds = Math.Max(ex.RetryAfterSeconds, failureDelaySeconds);
                failureDelaySeconds = Math.Min(failureDelaySeconds * 2, 300);
                logger.LogWarning("SePay rate limit reached; retrying after {DelaySeconds} seconds.", delaySeconds);
            }
            catch (Exception ex)
            {
                logger.LogWarning("SePay polling failed ({FailureType}); retrying after backoff.", ex.GetType().Name);
                delaySeconds = failureDelaySeconds;
                failureDelaySeconds = Math.Min(failureDelaySeconds * 2, 300);
            }
            try { await Task.Delay(TimeSpan.FromSeconds(delaySeconds), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
}
