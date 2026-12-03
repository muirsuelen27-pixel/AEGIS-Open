using System.Text.Json;
using Aegis.Contracts;

namespace Aegis.Contracts.Tests;

public sealed class DeserializeBatchTests
{
    [Fact]
    public void Round_trip_preserves_events()
    {
        var original = DemoScenarioGenerator.Generate("failed-logins", "lab", DateTimeOffset.UtcNow);
        var result = Serializacion.DeserializeBatch(Serializacion.SerializeBatch(original));
        Assert.Equal(original.Select(item => item.EventId), result.Select(item => item.EventId));
    }

    [Theory]
    [InlineData("null")]
    [InlineData("{}")]
    [InlineData("[null]")]
    [InlineData("[{}]")]
    public void Rejects_invalid_batch_or_event(string json)
    {
        Assert.Throws<JsonException>(() => Serializacion.DeserializeBatch(json));
    }
}
