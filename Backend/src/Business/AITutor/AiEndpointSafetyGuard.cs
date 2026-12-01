using System.Net;
using System.Net.Sockets;

namespace ZhongWenHub.Business.AITutor;

/// <summary>
/// Shared SSRF protection for outbound AI provider HTTP calls (scheme, private/reserved IP, DNS, DNS rebinding, and redirect blocking).
/// </summary>
public static class AiEndpointSafetyGuard
{
    public static bool IsDisallowedIp(IPAddress ip)
    {
        if (ip.IsIPv4MappedToIPv6)
        {
            ip = ip.MapToIPv4();
        }

        if (IPAddress.IsLoopback(ip)
            || ip.Equals(IPAddress.Any)
            || ip.Equals(IPAddress.IPv6Any)
            || ip.Equals(IPAddress.None))
        {
            return true;
        }

        var bytes = ip.GetAddressBytes();
        if (ip.AddressFamily == AddressFamily.InterNetwork && bytes.Length == 4)
        {
            return bytes[0] == 0
                || bytes[0] == 10
                || (bytes[0] == 100 && bytes[1] >= 64 && bytes[1] <= 127)
                || bytes[0] == 127
                || (bytes[0] == 169 && bytes[1] == 254)
                || (bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31)
                || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 0)
                || (bytes[0] == 192 && bytes[1] == 0 && bytes[2] == 2)
                || (bytes[0] == 192 && bytes[1] == 168)
                || (bytes[0] == 198 && (bytes[1] == 18 || bytes[1] == 19))
                || (bytes[0] == 198 && bytes[1] == 51 && bytes[2] == 100)
                || (bytes[0] == 203 && bytes[1] == 0 && bytes[2] == 113)
                || bytes[0] >= 224;
        }

        if (ip.AddressFamily == AddressFamily.InterNetworkV6)
        {
            return ip.IsIPv6LinkLocal
                || ip.IsIPv6SiteLocal
                || ip.IsIPv6Multicast
                || ip.IsIPv6UniqueLocal
                || (bytes.Length >= 1 && (bytes[0] & 0xFE) == 0xFC);
        }

        return true;
    }

    public static Uri? ValidatePublicAiBaseUrl(string? baseUrl)
    {
        if (string.IsNullOrWhiteSpace(baseUrl)) return null;
        if (!Uri.TryCreate(baseUrl.Trim(), UriKind.Absolute, out var uri))
        {
            throw new ArgumentException("Base URL không hợp lệ.");
        }
        if (uri.Scheme is not ("https" or "http"))
        {
            throw new ArgumentException("Base URL chỉ hỗ trợ giao thức HTTP/HTTPS.");
        }

        var host = uri.DnsSafeHost.Trim('[', ']').ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(host)
            || host is "localhost" or "127.0.0.1" or "::1" or "0.0.0.0"
            || host.EndsWith(".local", StringComparison.Ordinal)
            || host.EndsWith(".internal", StringComparison.Ordinal))
        {
            throw new ArgumentException("Không cho phép trỏ Base URL tới địa chỉ nội bộ hoặc localhost.");
        }

        if (IPAddress.TryParse(host, out var ip) && IsDisallowedIp(ip))
        {
            throw new ArgumentException("Không cho phép trỏ Base URL tới dải IP nội bộ hoặc đặc biệt.");
        }

        return uri;
    }

    public static async Task ValidatePublicAiBaseUrlAsync(
        string? baseUrl,
        CancellationToken cancellationToken,
        Func<string, CancellationToken, Task<IPAddress[]>>? dnsResolver = null)
    {
        var uri = ValidatePublicAiBaseUrl(baseUrl);
        if (uri == null) return;

        var host = uri.DnsSafeHost.Trim('[', ']');
        if (IPAddress.TryParse(host, out _))
        {
            return;
        }

        IPAddress[] addresses;
        try
        {
            addresses = dnsResolver != null
                ? await dnsResolver(host, cancellationToken)
                : await Dns.GetHostAddressesAsync(host, cancellationToken);
        }
        catch (Exception ex) when (ex is SocketException or OperationCanceledException)
        {
            if (ex is OperationCanceledException) throw;
            throw new ArgumentException("Không thể phân giải tên miền Base URL.");
        }

        if (addresses.Length == 0 || addresses.Any(IsDisallowedIp))
        {
            throw new ArgumentException("Base URL phân giải tới địa chỉ IP nội bộ hoặc không hợp lệ.");
        }
    }

    public static SocketsHttpHandler CreatePinnedPublicHttpHandler(
        Func<string, CancellationToken, Task<IPAddress[]>>? dnsResolver = null)
    {
        return new SocketsHttpHandler
        {
            AllowAutoRedirect = false,
            ConnectCallback = async (context, cancellationToken) =>
            {
                var host = context.DnsEndPoint.Host.Trim('[', ']');
                IPAddress[] addresses;
                if (IPAddress.TryParse(host, out var parsedIp))
                {
                    addresses = [parsedIp];
                }
                else
                {
                    addresses = dnsResolver != null
                        ? await dnsResolver(host, cancellationToken)
                        : await Dns.GetHostAddressesAsync(host, cancellationToken);
                }

                if (addresses.Length == 0 || addresses.Any(IsDisallowedIp))
                {
                    throw new HttpRequestException("Blocked non-public IP address during connection.");
                }

                var targetIp = addresses[0];
                var socket = new Socket(targetIp.AddressFamily, SocketType.Stream, ProtocolType.Tcp)
                {
                    NoDelay = true
                };
                try
                {
                    await socket.ConnectAsync(targetIp, context.DnsEndPoint.Port, cancellationToken);
                    return new NetworkStream(socket, ownsSocket: true);
                }
                catch
                {
                    socket.Dispose();
                    throw;
                }
            }
        };
    }
}
