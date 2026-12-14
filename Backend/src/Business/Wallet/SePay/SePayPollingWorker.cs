using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace ZhongWenHub.Business.Wallet.SePay;

public sealed class SePayPollingWorker(IServiceScopeFactory scopes, ILogger<SePayPollingWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            var delaySeconds = 30;
            try
            {
                using var scope = scopes.CreateScope();
                var service = scope.ServiceProvider.GetRequiredService<ISePayPollingService>();
                var config = await service.GetAdminConfigAsync(stoppingToken);
                delaySeconds = Math.Clamp(config.PollIntervalSeconds, 30, 3600);
                await service.PollOnceAsync(stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
            catch (Exception ex)
            {
                logger.LogWarning("SePay polling failed ({FailureType}); retrying after backoff.", ex.GetType().Name);
                delaySeconds = Math.Min(delaySeconds, 300);
            }
            try { await Task.Delay(TimeSpan.FromSeconds(delaySeconds), stoppingToken); }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested) { break; }
        }
    }
}
