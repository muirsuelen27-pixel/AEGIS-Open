using System.Text.Json;
using System.Security.Cryptography;
using System.Text;

namespace Aegis.Contracts;

public static class DemoScenarioGenerator
{
    public static IReadOnlyList<EventRecord> Generate(
        string scenario,
        string host,
        DateTimeOffset start)
    {
        if (string.IsNullOrWhiteSpace(scenario))
            throw new ArgumentException("El escenario es obligatorio.", nameof(scenario));
        if (string.IsNullOrWhiteSpace(host))
            throw new ArgumentException("El host es obligatorio.", nameof(host));
        if (start == default)
            throw new ArgumentException("La fecha inicial es obligatoria.", nameof(start));

        var normalizedScenario = scenario.Trim().ToLowerInvariant();
        var normalizedHost = host.Trim();

        var (actions, minuteOffsets) = normalizedScenario switch
        {
            "normal" => (
                new[] { "login_success", "login_success" },
                new[] { 0, 1 }),
            "failed-logins" => (
                new[] { "login_failed", "login_failed", "login_failed" },
                new[] { 0, 2, 4 }),
            "outside-window" => (
                new[] { "login_failed", "login_failed", "login_failed" },
                new[] { 0, 6, 12 }),
            _ => throw new ArgumentOutOfRangeException(
                nameof(scenario), scenario,
                "Usa normal, failed-logins u outside-window.")
        };

        var utcStart = start.ToUniversalTime();
        return actions
            .Select((action, index) => new EventRecord(
                EventId(normalizedScenario, normalizedHost, utcStart, index),
                utcStart.AddMinutes(minuteOffsets[index]),
                "demo-csharp",
                "authentication",
                normalizedHost,
                JsonSerializer.SerializeToElement(new { action }),
                1))
            .ToArray();
    }

    private static string EventId(
        string scenario,
        string host,
        DateTimeOffset start,
        int index)
    {
        var input = $"{scenario.Trim().ToLowerInvariant()}\0{host}\0{start:O}\0{index}";
        var digest = SHA256.HashData(Encoding.UTF8.GetBytes(input));
        return $"demo-csharp-{Convert.ToHexString(digest)[..24].ToLowerInvariant()}";
    }
}
