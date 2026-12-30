using BaseHmiTypes.Screens.Base;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.Json.Serialization.Metadata;

static class HmiContent
{
    // Automation XML only includes screen dimensions. Preserve concrete controls,
    // dynamic properties and event actions without embedding binary assets.
    static readonly JsonSerializerOptions Options = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
        ReferenceHandler = ReferenceHandler.IgnoreCycles,
        NumberHandling = JsonNumberHandling.AllowNamedFloatingPointLiterals,
        Converters = { new JsonStringEnumConverter(), new ConcreteModelConverter() },
        TypeInfoResolver = new DefaultJsonTypeInfoResolver().WithAddedModifier(info =>
        {
            if (info.Kind != JsonTypeInfoKind.Object || info.Type.Assembly != typeof(HmiScreenBase).Assembly) return;
            foreach (var property in info.Properties)
            {
                if (property.PropertyType == typeof(byte[]) || property.Name is "SourceData" or "SourceProperties")
                    property.ShouldSerialize = (_, _) => false;
            }
        })
    };

    sealed class ConcreteModelConverter : JsonConverter<object>
    {
        public override bool CanConvert(Type type) => type.IsAbstract && type.Assembly == typeof(HmiScreenBase).Assembly;

        public override object Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
            => throw new NotSupportedException();

        public override void Write(Utf8JsonWriter writer, object value, JsonSerializerOptions options)
            => JsonSerializer.Serialize(writer, value, value.GetType(), options);
    }

    public static string Screen(HmiScreenBase screen) => JsonSerializer.Serialize(new
    {
        screen.Name, screen.Number, screen.Kind, screen.Width, screen.Height, screen.Events,
        Layers = screen.Layers.Select(layer => new
        {
            layer.Name, Items = layer.Items.Select(item => new { type = item.GetType().Name, control = (object)item })
        })
    }, Options);
}
