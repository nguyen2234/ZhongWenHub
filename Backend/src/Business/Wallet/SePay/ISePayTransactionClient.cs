namespace ZhongWenHub.Business.Wallet.SePay;

public interface ISePayTransactionClient
{
    Task<SePayTransactionPage> GetTransactionsAsync(string? cursor, CancellationToken cancellationToken = default);
    Task<SePayTransactionPage> GetTransactionsBeforeAsync(string? cursor, DateTime maxTransactionDate, CancellationToken cancellationToken = default) => throw new NotSupportedException();
    Task<IReadOnlyList<SePayBankAccount>> GetBankAccountsAsync(string apiToken, CancellationToken cancellationToken = default) => throw new NotSupportedException("SePay bank-account discovery is not supported by this client.");
}
