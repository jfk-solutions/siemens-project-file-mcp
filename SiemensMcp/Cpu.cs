using DotNetSiemensPLCToolBoxLibrary.Communication;
using DotNetSiemensPLCToolBoxLibrary.DataTypes;
using DotNetSiemensPLCToolBoxLibrary.PLCs.S7_xxx.MC7;
using ModelContextProtocol;
using S7CommPlusDriver;
using TiaFileFormat.S7CommPlus;
using TiaFileFormat.Wrappers.Converters.AutomationXml;
using System.Globalization;

sealed class Cpu : IAsyncDisposable
{
    S7CommPlusClient? plus;
    PLCConnection? classic;
    public S7CommPlusClient Plus => plus ?? throw new McpException("Requires S7-1500.");

    public static async Task<Cpu> Open(Source s, CancellationToken ct)
    {
        var cpu = new Cpu();
        try
        {
            if (s.Kind == "s71500")
            {
                var options = new S7CommPlusClientOptions
                {
                    Address = s.Address!,
                    SecurityMode = S7CommPlusSecurityMode.Tls,
                    WriteEnabled = s.Writes.Count > 0,
                    AutoReconnect = false
                };
                if (s.CertificateSha256 != null) options.ServerCertificateSha256Pin = Convert.FromHexString(s.CertificateSha256);
                if (s.Username != null) options.Username = s.Username;
                if (s.PasswordEnv != null) options.Password = Environment.GetEnvironmentVariable(s.PasswordEnv)
                    ?? throw new McpException("CPU password environment variable missing.");
                cpu.plus = new(options);
                await cpu.plus.ConnectAsync(ct);
            }
            else
            {
                cpu.classic = new(new PLCConnectionConfiguration("MCP", LibNodaveConnectionConfigurationType.ObjectSavedConfiguration)
                {
                    CpuIP = s.Address,
                    CpuRack = s.Rack,
                    CpuSlot = s.Slot,
                    ConnectionType = LibNodaveConnectionTypes.ISO_over_TCP
                });
                cpu.classic.Connect();
            }
            return cpu;
        }
        catch { await cpu.DisposeAsync(); throw; }
    }

    public async Task<List<Entry>> Blocks(CancellationToken ct)
    {
        if (plus != null)
            return (await plus.BrowseBlocksAsync(ct)).Select(b =>
                new Entry(b.Type.ToString(), $"{b.Type}{b.Number} {b.Name}", b.Language.ToString(), async token =>
                    OnlineBlockConverter.GetOnlineBlock(await plus.GetBlockContentAsync(b.RelationId, token)).ToAutomationXml())).ToList();
        return classic!.PLCListBlocks(PLCBlockType.AllEditableBlocks).Select(name =>
            new Entry(new string(name.TakeWhile(char.IsLetter).ToArray()), name, "MC7", _ =>
                Task.FromResult(MC7Converter.GetAWLBlock(classic.PLCGetBlockInMC7(name), MnemonicLanguage.German).ToString() ?? throw new InvalidDataException()))).ToList();
    }

    public async Task<Dictionary<string, object>> Read(string[] names, CancellationToken ct)
    {
        if (plus != null)
        {
            var tags = await plus.GetTagsBySymbolsAsync(names, ct);
            if (names.Any(n => !tags.ContainsKey(n)))
                throw new McpException("Unknown symbol. Use browse_signals and match case exactly.");
            var batch = await plus.ReadAsync(names.Select(n => tags[n]), ct);
            if (batch.Items.Count != names.Length || batch.Items.Any(i => !i.IsSuccess)) throw new IOException("PLC read failed");
            return names.ToDictionary(n => n, n => tags[n].GetValue() ?? throw new InvalidDataException());
        }
        var items = names.ToDictionary(n => n, n => new PLCTag(n));
        classic!.ReadValues(items.Values);
        return items.ToDictionary(i => i.Key, i => !i.Value.ItemDoesNotExist && i.Value.Value != null
            ? i.Value.Value : throw new InvalidDataException());
    }

    public static string Format(object value) => Convert.ToString(value, CultureInfo.InvariantCulture)!;

    public async Task<object> Write(string name, string expected, string value, CancellationToken ct)
    {
        var before = (await Read([name], ct))[name];
        if (Format(before) != expected) throw new McpException("Value changed. Read again before writing.");
        if (before is not (bool or byte or sbyte or short or ushort or int or uint or long or ulong or float or double))
            throw new McpException("Only scalar Boolean and numeric writes supported.");
        var target = Convert.ChangeType(value, before.GetType(), CultureInfo.InvariantCulture);
        if (Format(target) != value || target is float f && !float.IsFinite(f) || target is double d && !double.IsFinite(d))
            throw new McpException("Use canonical finite values, e.g. True, False or 12.5.");
        ct.ThrowIfCancellationRequested();
        if (plus != null)
        {
            var tag = await plus.GetTagBySymbolAsync(name, ct);
            tag.SetValue(target);
            if (!(await plus.WriteAsync([tag], ct)).Items.Single().IsSuccess) throw new IOException("PLC write failed");
        }
        else
        {
            var tag = new PLCTag(name) { Controlvalue = target };
            classic!.WriteValue(tag);
        }
        var after = (await Read([name], ct))[name];
        return new { name, before, requested = target, after, verified = Equals(after, target) };
    }

    public async ValueTask DisposeAsync()
    {
        classic?.Dispose();
        if (plus != null) await plus.DisposeAsync();
    }
}
