namespace ZhongWenHub.Business.Wallet;

public interface IPaymentProviderAdapter
{
    string ProviderName { get; }

    bool IsReady();

    bool VerifyWebhook(
        string rawBody,
        IReadOnlyDictionary<string, string> headers,
        PaymentWebhookConfirmationDto payload);
}
