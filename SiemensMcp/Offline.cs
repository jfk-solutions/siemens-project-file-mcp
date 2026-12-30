using DotNetSiemensPLCToolBoxLibrary.DataTypes.Blocks.Step5;
using DotNetSiemensPLCToolBoxLibrary.DataTypes.Blocks.Step7V5;
using System.Reflection;
using TiaFileFormat.Database.StorageTypes.SystemObjects.Enums;
using BaseHmiTypes.Cycles;
using BaseHmiTypes.Screens.Base;
using BaseHmiTypes.Scripts;
using BaseHmiTypes.Tags;
using BaseHmiTypes.TextGraphicLists;
using DotNetSiemensPLCToolBoxLibrary.DataTypes.Projectfolders;
using DotNetSiemensPLCToolBoxLibrary.Projectfiles;
using TiaFileFormat;
using TiaFileFormat.Project;
using TiaFileFormat.Wrappers;
using TiaFileFormat.Wrappers.Converters.AutomationXml;
using System.Text.Json;

static class Offline
{
    sealed class Resources(IDisposable provider) : IDisposable
    {
        public IDisposable? Database;
        public void Dispose()
        {
            try { Database?.Dispose(); }
            finally { provider.Dispose(); }
        }
    }

    public static List<Entry> Open(Session session, CancellationToken ct)
    {
        var file = session.Source.File!;
        if (session.Source.Kind == "tia") return Tia(session, file, ct);
        Project project = session.Source.Kind == "step5" ? new Step5Project(file, false) : new Step7ProjectV5(file, false);
        session.Project = project as IDisposable;
        List<Entry> entries = [];
        var pending = new Stack<ProjectFolder>();
        pending.Push(project.ProjectStructure);
        if (project is Step5Project s5) pending.Push(s5.BlocksFolder);
        HashSet<ProjectFolder> seen = new(ReferenceEqualityComparer.Instance);
        while (pending.TryPop(out var folder))
        {
            ct.ThrowIfCancellationRequested();
            if (folder == null || !seen.Add(folder)) continue;
            foreach (var child in folder.SubItems ?? []) pending.Push(child);
            var path = folder.StructuredFolderName ?? "";
            if (folder is IBlocksFolder blocks)
                foreach (var block in blocks.BlockInfos.Where(b => !b.Deleted))
                    entries.Add(new(block.BlockType.ToString(), block.ToString(), path,
                        _ => Task.FromResult(blocks.GetBlock(block) switch
                        {
                            S5DataBlock data => data.BlockName + "\n" + string.Join("\n", data.Structure.Children.Cast<S7DataRow>()
                                .Select(row => $"{row.Name} {row.DataType} {row.Value} {row.Comment}")),
                            var other => other?.ToString() ?? throw new InvalidDataException()
                        })));
            if (folder is ISymbolTable symbols)
                foreach (var tag in symbols.SymbolTableEntrys)
                    entries.Add(new("Symbol", tag.Symbol, path, _ => Task.FromResult(
                        $"{tag.Symbol} {tag.Operand} {tag.OperandIEC} {tag.DataType} {tag.Comment}")));
        }
        return entries;
    }

    // Query only registered model types so PEData.idx can skip unrelated payloads.
    static readonly Lazy<string[]> ModelTypes = new(() => typeof(HighLevelObjectConverterWrapper).Assembly
        .GetExportedTypes().Where(t => typeof(IHighLevelObjectConverter).IsAssignableFrom(t))
        .SelectMany(t => t.GetCustomAttributes<ConvertableTypeNameAttribute>())
        .Select(a => a.Name).Distinct().ToArray());

    static List<Entry> Tia(Session session, string file, CancellationToken ct)
    {
        var provider = Directory.Exists(file) ? TiaFileProvider.CreateFromProjectPath(file)
            : TiaFileProvider.CreateFromSingleFile(file);
        var resources = new Resources(provider);
        session.Project = resources;
        var db = TiaProject.Load(provider, useIndex: !provider.IsArchive).Database;
        resources.Database = db;
        var converter = new HighLevelObjectConverterWrapper();
        var options = new ConvertOptions();
        List<Entry> entries = [];
        var candidates = session.Source.IncludeMetadata ? db.BusinessObjects : db.FindStorageBusinessOfTypes(ModelTypes.Value);
        foreach (var item in candidates)
        {
            ct.ThrowIfCancellationRequested();
            if ((item.Header.ObjectStates & (ObjectStates.Deleted | ObjectStates.TRef)) != 0 || string.IsNullOrEmpty(item.TiaTypeName)) continue;
            var kind = converter.GetHighLevelObjectType(item);
            if (kind is HighLevelObjectType.User or HighLevelObjectType.Role or HighLevelObjectType.SecurityInformation) continue;
            var metadataOnly = kind is HighLevelObjectType.NotConvertible or HighLevelObjectType.Image or HighLevelObjectType.OnlineBackup;
            if (metadataOnly && string.IsNullOrWhiteSpace(item.Name)) continue;
            entries.Add(new(kind == HighLevelObjectType.NotConvertible ? item.TiaTypeName.Split('.').Last() : kind.ToString(),
                item.Name ?? "", item.Path ?? "", _ =>
                {
                    var metadata = $"{item.TiaTypeName} {item.Name} {item.Comment}";
                    if (metadataOnly) return Task.FromResult(metadata);
                    var model = converter.Convert(item, options);
                    var content = model switch
                    {
                        IAutomationXmlObject xml => xml.ToAutomationXml(),
                        HmiScreenBase screen => HmiContent.Screen(screen),
                        HmiScript script => $"{script.Language} {script.ModuleName} {script.Name}\n{script.PreCode}\n{script.SourceCode}",
                        HmiTextList list => list.ToAutomationXml(),
                        HmiCycle cycle => cycle.ToAutomationXml(),
                        HmiTagTable table => JsonSerializer.Serialize(table.Tags.Select(t =>
                            new { t.Name, t.DataType, t.Address, t.PlcTag, t.Connection, t.InitialValue })),
                        _ => metadata + "\n" + string.Join("\n", item.GetAllRelationsResolved()
                            .Where(r => r != null).Select(r => $"{r.TiaTypeName} {r.Name} {r.Comment}"))
                    };
                    return Task.FromResult(content);
                }));
        }
        return entries;
    }
}
