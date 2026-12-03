using System.Text.Json;
using Aegis.Contracts;

namespace Aegis.Contracts.Tests;

public sealed class DemoScenarioGeneratorTests
{
    private static readonly DateTimeOffset Start =
        DateTimeOffset.Parse("2026-11-09T12:00:00Z");

    [Fact]
    public void Normal_generates_successful_authentication_events()
    {
        var events = DemoScenarioGenerator.Generate("normal", "lab-host", Start);

        Assert.Equal(2, events.Count);
        Assert.All(events, eventRecord =>
        {
            Assert.Equal("login_success", ActionOf(eventRecord));
            Assert.Equal("lab-host", eventRecord.Host);
            Assert.Equal("authentication", eventRecord.Category);
            Assert.Equal("demo-csharp", eventRecord.Source);
            Assert.Equal(1, eventRecord.SchemaVersion);
        });
        AssertUniqueIds(events);
        Assert.All(events, eventRecord => Assert.Empty(eventRecord.Validate()));
    }

    [Fact]
    public void Failed_logins_are_inside_the_five_minute_window_and_export_as_json_array()
    {
        var events = DemoScenarioGenerator.Generate("failed-logins", "lab-host", Start);
        using var document = JsonDocument.Parse(Serializacion.SerializeBatch(events));

        Assert.Equal(3, events.Count);
        Assert.All(events, eventRecord => Assert.Equal("login_failed", ActionOf(eventRecord)));
        Assert.InRange(events[^1].Timestamp - events[0].Timestamp, TimeSpan.Zero, TimeSpan.FromMinutes(5));
        Assert.Equal(JsonValueKind.Array, document.RootElement.ValueKind);
        Assert.Equal(3, document.RootElement.GetArrayLength());
        AssertUniqueIds(events);
    }

    [Fact]
    public void Outside_window_failures_are_more_than_five_minutes_apart()
    {
        var events = DemoScenarioGenerator.Generate("outside-window", "lab-host", Start);

        Assert.Equal(3, events.Count);
        Assert.All(events, eventRecord => Assert.Equal("login_failed", ActionOf(eventRecord)));
        Assert.All(events.Zip(events.Skip(1)), pair =>
            Assert.True(pair.Second.Timestamp - pair.First.Timestamp > TimeSpan.FromMinutes(5)));
        AssertUniqueIds(events);
    }

    [Theory]
    [InlineData("")]
    [InlineData("unknown")]
    public void Unknown_scenarios_are_rejected(string scenario)
    {
        Assert.ThrowsAny<ArgumentException>(() =>
            DemoScenarioGenerator.Generate(scenario, "lab-host", Start));
    }

    [Fact]
    public void Missing_host_is_rejected()
    {
        Assert.Throws<ArgumentException>(() =>
            DemoScenarioGenerator.Generate("normal", " ", Start));
    }

    [Fact]
    public void Default_start_is_rejected()
    {
        Assert.Throws<ArgumentException>(() =>
            DemoScenarioGenerator.Generate("normal", "lab-host", default));
    }

    [Fact]
    public void Scenario_and_host_are_normalized()
    {
        var events = DemoScenarioGenerator.Generate(" NORMAL ", " lab-host ", Start);

        Assert.All(events, item => Assert.Equal("lab-host", item.Host));
    }

    [Fact]
    public void Same_input_is_reproducible_and_timestamps_are_utc()
    {
        var offsetStart = DateTimeOffset.Parse("2026-11-09T06:00:00-06:00");
        var first = DemoScenarioGenerator.Generate("failed-logins", "lab-host", offsetStart);
        var second = DemoScenarioGenerator.Generate("failed-logins", "lab-host", offsetStart);

        Assert.Equal(first.Select(item => item.EventId), second.Select(item => item.EventId));
        Assert.All(first, item => Assert.Equal(TimeSpan.Zero, item.Timestamp.Offset));
        Assert.Equal(Start, first[0].Timestamp);
    }

    private static string? ActionOf(EventRecord eventRecord) =>
        eventRecord.Payload.GetProperty("action").GetString();

    private static void AssertUniqueIds(IReadOnlyList<EventRecord> events) =>
        Assert.Equal(events.Count, events.Select(eventRecord => eventRecord.EventId).Distinct().Count());
}
