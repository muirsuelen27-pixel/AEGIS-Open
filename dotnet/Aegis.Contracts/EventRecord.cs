
using System.Text.Json;
using System.Text.Json.Serialization;
using System.ComponentModel.DataAnnotations;

namespace Aegis.Contracts;

/// <summary>
/// A normalized, local event exchanged between AEGIS components.
/// </summary>
public sealed record EventRecord(
    [property: JsonPropertyName("event_id")]
    [property: Required(ErrorMessage = "El ID del evento es obligatorio")]
    string EventId,

    [property: JsonPropertyName("timestamp")]
    [property: Required]
    DateTimeOffset Timestamp,

    [property: JsonPropertyName("source")]
    [property: MaxLength(50)]
    string Source,

    [property: JsonPropertyName("category")]
    string Category,

    [property: JsonPropertyName("host")]
    string Host,

    [property: JsonPropertyName("payload")]
    JsonElement Payload,

    [property: JsonPropertyName("schema_version")]
    [property: Range(1, 1)]
    int SchemaVersion)
{
    /// <summary>
    /// Returns human-readable validation problems without changing the event.
    /// </summary>
    public IReadOnlyList<string> Validate()
    {
        var errors = new List<string>();

        RequireText(EventId, "event_id", errors);
        RequireText(Source, "source", errors);
        RequireText(Category, "category", errors);
        RequireText(Host, "host", errors);
        if (Source is not null && Source.Length > 50)
        {
            errors.Add("source must be 50 characters or fewer.");
        }

        if (Timestamp == default)
        {
            errors.Add("timestamp is required.");
        }

        if (SchemaVersion != 1)
        {
            errors.Add("schema_version must be 1.");
        }

        if (Payload.ValueKind != JsonValueKind.Object || !Payload.EnumerateObject().Any())
        {
            errors.Add("payload must be a non-empty object.");
        }

        return errors;
    }

    private static void RequireText(string value, string fieldName, ICollection<string> errors)
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            errors.Add($"{fieldName} is required.");
        }
    }
}
