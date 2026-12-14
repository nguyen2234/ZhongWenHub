using Microsoft.Extensions.Options;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayPollingWorker(IServiceScopeFactory scopes, IOptionsMonitor<SePayOptions> options, ILogger<SePayPollingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var interval = Math.Clamp(options.CurrentValue.PollIntervalSeconds, 30, 3600);
            try
            {
                if (options.CurrentValue.IsReady)
                {
                    using var scope = scopes.CreateScope();
                    await scope.ServiceProvider.GetRequiredService<ISePayPollingService>().PollOnceAsync(stoppingToken);
                }
                await Task.Delay(TimeSpan.FromSeconds(interval), stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                logger.LogWarning("SePay polling failed ({FailureType}); retrying after backoff.", ex.GetType().Name);
                var backoff = Math.Min(interval, 300);
                try { await Task.Delay(TimeSpan.FromSeconds(backoff), stoppingToken); }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            }
        }
    }
}
