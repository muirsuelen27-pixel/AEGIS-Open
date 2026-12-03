using System.Globalization;
using Aegis.Contracts;

if (args.Length is < 1 or > 4)
{
    Console.Error.WriteLine(
        "Usage: Aegis.Demo <output.json> [normal|failed-logins|outside-window] [host] [start-iso8601]");
    return 2;
}

var scenario = args.Length > 1 ? args[1] : "normal";
var host = args.Length > 2 ? args[2] : "fictional-host";
var start = DateTimeOffset.UtcNow;
if (args.Length > 3 && !DateTimeOffset.TryParse(
        args[3], CultureInfo.InvariantCulture, DateTimeStyles.RoundtripKind, out start))
{
    Console.Error.WriteLine("start-iso8601 debe ser una fecha ISO 8601 válida.");
    return 2;
}

IReadOnlyList<EventRecord> events;
try
{
    events = DemoScenarioGenerator.Generate(scenario, host, start);
}
catch (ArgumentException error)
{
    Console.Error.WriteLine(error.Message);
    return 2;
}

var outputPath = Path.GetFullPath(args[0]);
var outputDirectory = Path.GetDirectoryName(outputPath);
if (outputDirectory is not null)
    Directory.CreateDirectory(outputDirectory);

File.WriteAllText(outputPath, Serializacion.SerializeBatch(events));
Console.WriteLine($"Exported {events.Count} fictional events for '{scenario}'.");
return 0;
