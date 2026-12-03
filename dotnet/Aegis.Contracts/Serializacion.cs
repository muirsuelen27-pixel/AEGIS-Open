using System.Text.Json;

namespace Aegis.Contracts;

/// <summary>Conversión entre el contrato AEGIS y el JSON compartido con Python.</summary>
public static class Serializacion
{
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        WriteIndented = true
    };

    public static string Serialize(EventRecord evento)
    {
        EnsureValid(evento);
        return JsonSerializer.Serialize(evento, JsonOptions);
    }

    public static EventRecord Deserialize(string json)
    {
        var evento = JsonSerializer.Deserialize<EventRecord>(json, JsonOptions)
            ?? throw new JsonException("El evento no puede ser null.");
        EnsureValid(evento);
        return evento;
    }

    public static string SerializeBatch(IEnumerable<EventRecord> eventos)
    {
        var batch = eventos.ToArray();
        foreach (var evento in batch)
            EnsureValid(evento);
        return JsonSerializer.Serialize(batch, JsonOptions);
    }

    public static IReadOnlyList<EventRecord> DeserializeBatch(string json)
    {
        ArgumentNullException.ThrowIfNull(json);
        var elements = JsonSerializer.Deserialize<JsonElement[]>(json, JsonOptions)
            ?? throw new JsonException("El lote debe ser una lista JSON, no null.");
        var events = new List<EventRecord>(elements.Length);
        for (var index = 0; index < elements.Length; index++)
        {
            try
            {
                var item = elements[index].Deserialize<EventRecord>(JsonOptions)
                    ?? throw new JsonException("El evento no puede ser null.");
                EnsureValid(item);
                events.Add(item);
            }
            catch (Exception error) when (error is JsonException or ArgumentException)
            {
                throw new JsonException($"Evento en posición {index}: {error.Message}", error);
            }
        }
        return events;
    }

    private static void EnsureValid(EventRecord evento)
    {
        ArgumentNullException.ThrowIfNull(evento);
        var errors = evento.Validate().ToList();
        if (errors.Count > 0)
            throw new ArgumentException(string.Join("; ", errors), nameof(evento));
    }
}
