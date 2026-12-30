using System.ComponentModel;
using TiaFileFormat;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

// Reserve the standard output stream for MCP, including during driver initialization.
Console.SetOut(Console.Error);
Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
// LicenseManager accepts types without providers by default. Require the protected NuGet build.
if (!await HasLicenseAsync())
{
    Console.Error.WriteLine("A valid TiaFileFormat license is required. Install tiafileformat.license beside SiemensMcp.dll.");
    Environment.ExitCode = 3;
    return;
}

var path = Path.GetFullPath(Environment.GetEnvironmentVariable("SIEMENS_MCP_CONFIG") ?? "settings.json");
var sources = JsonSerializer.Deserialize<Dictionary<string, Source>>(File.ReadAllText(path),
    new JsonSerializerOptions(JsonSerializerDefaults.Web) { UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow })!;
foreach (var source in sources.Values)
    source.Validate(Path.GetDirectoryName(path)!);

var builder = Host.CreateEmptyApplicationBuilder(null);
builder.Services.AddLogging(l => l.AddConsole(o => o.LogToStandardErrorThreshold = LogLevel.Trace)
    .SetMinimumLevel(LogLevel.Critical));
builder.Services.AddSingleton(_ => new Workspace(sources));
builder.Services.AddMcpServer().WithStdioServerTransport().WithTools<Tools>();
await builder.Build().RunAsync();

static async Task<bool> HasLicenseAsync()
{
    try
    {
        var file = new FileInfo(Path.Combine(AppContext.BaseDirectory, "tiafileformat.license"));
        if (!file.Exists || file.Length == 0) return false;
        // Bound provider startup on unattended hosts, including Windows services.
        var type = typeof(TiaFileProvider);
        return Attribute.GetCustomAttribute(type, typeof(LicenseProviderAttribute)) is LicenseProviderAttribute { LicenseProvider: not null }
            && await Task.Run(() => LicenseManager.IsValid(type)).WaitAsync(TimeSpan.FromSeconds(10));
    }
    catch (Exception)
    {
        // A provider error must never grant access or reveal license details.
        return false;
    }
}
