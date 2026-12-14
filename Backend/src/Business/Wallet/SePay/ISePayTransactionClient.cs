namespace ZhongWenHub.Business.Wallet.SePay;

public interface ISePayTransactionClient
{
    Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default);
}
