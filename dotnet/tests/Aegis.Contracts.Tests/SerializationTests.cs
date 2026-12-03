using System.Text.Json;
using Aegis.Contracts;

namespace Aegis.Contracts.Tests;

public class SerializationTests
{
    private static EventRecord Example() => new(
        "evt-test", DateTimeOffset.Parse("2026-11-10T13:30:00-06:00"),
        "fixture", "authentication", "fictional-host",
        JsonSerializer.SerializeToElement(new { action = "login_failed" }), 1);

    [Fact]
    public void Round_trip_preserves_the_shared_contract()
    {
        var original = Example();
        var json = Serializacion.Serialize(original);
        using var document = JsonDocument.Parse(json);
        Assert.Equal(
            new[] { "event_id", "timestamp", "source", "category", "host",
                "payload", "schema_version" },
            document.RootElement.EnumerateObject().Select(p => p.Name).ToArray());
        var restored = Serializacion.Deserialize(json);
        Assert.Equal(original.EventId, restored.EventId);
        Assert.Equal(original.Timestamp, restored.Timestamp);
        Assert.Equal("login_failed", restored.Payload.GetProperty("action").GetString());
        Assert.Empty(restored.Validate());
    }

    [Fact]
    public void Missing_source_is_rejected()
    {
        Assert.Throws<ArgumentException>(() => Serializacion.Deserialize(
            """{"event_id":"x","timestamp":"2026-11-10T19:30:00Z","category":"test","host":"demo","payload":{"action":"test"},"schema_version":1}"""));
    }

    [Fact]
    public void Unsupported_version_is_rejected_before_export()
    {
        Assert.Throws<ArgumentException>(() =>
            Serializacion.Serialize(Example() with { SchemaVersion = 2 }));
    }

    [Fact]
    public void Shared_python_fixture_is_accepted_by_the_csharp_contract()
    {
        var fixturePath = Path.Combine(
            AppContext.BaseDirectory, "Fixtures", "process_started.json");
        var eventRecord = Serializacion.Deserialize(File.ReadAllText(fixturePath));

        Assert.Equal("evt-001", eventRecord.EventId);
        Assert.Equal("fixture", eventRecord.Source);
        Assert.Equal("example.exe", eventRecord.Payload.GetProperty("process").GetString());
    }

    [Fact]
    public void Source_longer_than_shared_contract_limit_is_rejected()
    {
        var errors = (Example() with { Source = new string('s', 51) }).Validate();

        Assert.Contains("source must be 50 characters or fewer.", errors);
    }
}
