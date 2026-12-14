namespace ZhongWenHub.Business.Wallet.SePay;

public interface ISePayTransactionClient
{
    Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default);
    Task<IReadOnlyList<SePayBankAccount>> GetBankAccountsAsync(string apiToken, CancellationToken cancellationToken = default) => throw new NotSupportedException("SePay bank-account discovery is not supported by this client.");
}
