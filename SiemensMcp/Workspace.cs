using ModelContextProtocol;

sealed class Source
{
    public required string Kind { get; init; }
    public bool IncludeMetadata { get; init; }
    public string? File { get; set; }
    public string? Address { get; init; }
    public int Rack { get; init; }
    public int Slot { get; init; } = 2;
    public string? Username { get; init; }
    public string? PasswordEnv { get; init; }
    public string? CertificateSha256 { get; init; }
    public Dictionary<string, string[]> Writes { get; init; } = [];
    public bool Online => Kind is "s71500" or "s7300" or "s7400";
    public bool Supported => Kind is not ("s7300" or "s7400") || OperatingSystem.IsWindows();

    public void Validate(string directory)
    {
        if (Online)
        {
            if (string.IsNullOrWhiteSpace(Address)) throw new InvalidDataException("CPU address required");
            if (Kind == "s71500" && CertificateSha256 == null && (PasswordEnv != null || Writes.Count > 0))
                throw new InvalidDataException("Configure certificateSha256 before using credentials or writes.");
            if (CertificateSha256 != null && Convert.FromHexString(CertificateSha256).Length != 32)
                throw new InvalidDataException("Expected SHA256 hex");
        }
        else if (Kind is "tia" or "step7" or "step5" && !string.IsNullOrWhiteSpace(File))
            File = Path.GetFullPath(File, directory);
        else throw new InvalidDataException("Unknown source kind or missing file");
    }
}

sealed record Entry(string Kind, string Name, string Path, Func<CancellationToken, Task<string>> Load)
{
    string? content;
    public async Task<string> Read(CancellationToken ct) => content ??= await Load(ct);
}

sealed class Session(Source source) : IAsyncDisposable
{
    public Source Source => source;
    public SemaphoreSlim Gate { get; } = new(1);
    public IDisposable? Project;
    public Cpu? Cpu;
    public List<Entry>? Entries;

    public async Task<Cpu> Connect(CancellationToken ct)
    {
        if (!source.Online || !source.Supported) throw new McpException("Select a supported CPU source.");
        return Cpu ??= await global::Cpu.Open(source, ct);
    }

    public async Task<List<Entry>> Index(CancellationToken ct)
        => Entries ??= source.Online ? await (await Connect(ct)).Blocks(ct) : Offline.Open(this, ct);

    public async ValueTask DisposeAsync()
    {
        Entries = null;
        Project?.Dispose();
        Project = null;
        var cpu = Cpu;
        Cpu = null;
        if (cpu != null) await cpu.DisposeAsync();
    }
}

sealed class Workspace(Dictionary<string, Source> sources) : IAsyncDisposable
{
    public readonly Dictionary<string, Session> Sessions = sources.ToDictionary(x => x.Key, x => new Session(x.Value));

    // Vendor model caches and PLC sessions are shared only within one source.
    public async Task<object> Run(string id, CancellationToken ct, Func<Session, Task<object>> action)
    {
        if (!Sessions.TryGetValue(id, out var session)) throw new McpException("Unknown source. Use list_sources.");
        await session.Gate.WaitAsync(ct);
        try { return await action(session); }
        catch (OperationCanceledException)
        {
            if (session.Entries == null || session.Source.Online) await session.DisposeAsync();
            throw;
        }
        catch (Exception ex) when (ex is not McpException)
        {
            if (session.Entries == null || session.Source.Online) await session.DisposeAsync();
            if (ex is InvalidDataException && !session.Source.Online)
                throw new McpException("Project data is invalid or unsupported. Check archive integrity, project files and version.");
            throw new McpException($"Source failed ({ex.GetType().Name}). Check file, license or CPU connection. Verify any attempted write independently.");
        }
        finally { session.Gate.Release(); }
    }

    public async ValueTask DisposeAsync()
    {
        foreach (var session in Sessions.Values) await session.DisposeAsync();
    }
}
