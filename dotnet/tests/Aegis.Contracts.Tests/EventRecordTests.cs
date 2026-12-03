using System.Text.Json;
using Aegis.Contracts;

namespace Aegis.Contracts.Tests;

public sealed class EventRecordTests
{
    [Fact]
    public void Validate_returns_no_errors_for_a_complete_event()
    {
        using var document = JsonDocument.Parse("""{"process":"example.exe"}""");
        var eventRecord = new EventRecord(
            EventId: "evt-001",
            Timestamp: DateTimeOffset.Parse("2026-11-09T12:00:00Z"),
            Source: "fixture",
            Category: "process",
            Host: "example-host",
            Payload: document.RootElement.Clone(),
            SchemaVersion: 1);

        var errors = eventRecord.Validate();

        Assert.Empty(errors);
    }

    [Fact]
    public void Validate_reports_missing_required_values()
    {
        var eventRecord = new EventRecord(
            EventId: "",
            Timestamp: default,
            Source: "",
            Category: "",
            Host: "",
            Payload: default,
            SchemaVersion: 0);

        var errors = eventRecord.Validate();

        Assert.Contains("event_id is required.", errors);
        Assert.Contains("timestamp is required.", errors);
        Assert.Contains("schema_version must be 1.", errors);
        Assert.Contains("payload must be a non-empty object.", errors);
    }
}
