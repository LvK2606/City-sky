using System.Text.Json.Serialization;
using XCity;

namespace CitySky.Web;

internal sealed record CityInit(int Size, int StartX, int StartZ, MapStyle MapStyle, int MapSeed,
    BuildOption[] Catalog, CityStatus Status);

internal sealed record BuildOption(CellType Type, BuildingModel Model, string Name, int Cost, int Upkeep,
    int UnlockPopulation, bool NeedsShore, string Category);

internal sealed record CityStatus(int Money, int Population, int PeakPopulation, long Tick, long Day, double DayProgress,
    int LastTaxIncome, int LastNetIncome, int ResidentialDemand, int CommercialDemand, int IndustrialDemand,
    int AverageHappiness, int Jobs, int EmploymentPercent, int UnpoweredZones, bool CanUndo, bool IsBankrupt);

internal readonly record struct CellChange(int X, int Z, CellType Type, BuildingModel Model, int Level, float Height,
    RoadConnections BridgeAxis, RoadConnections Connections, float BridgeElevation);

internal sealed record CellInspection(int X, int Z, CellType Type, BuildingModel Model, string Name, int Level, float Height,
    int LandValue, bool Power, bool Water, bool Sewage, bool Garbage, bool RoadAccess, int Happiness, int Traffic,
    ServiceCoverage Coverage, ZoneStatus ZoneStatus, WaterKind WaterKind);

internal sealed record CityBudget(int[] TaxRates, int[] Funding, int Income, int Spending, int LoanBalance,
    bool CanTakeLoan, int LoanAmount, int[] TaxIncome, int[] SpendingLines);

internal readonly record struct BuildQuote(BridgeQuote Code, int Cost);
internal readonly record struct StrokeQuote(int Cost, bool[] Valid);
internal readonly record struct OverlayTile(int X, int Z, int Value);

[JsonSerializable(typeof(CityInit))]
[JsonSerializable(typeof(CityStatus))]
[JsonSerializable(typeof(List<CellChange>))]
[JsonSerializable(typeof(CellInspection))]
[JsonSerializable(typeof(CityBudget))]
[JsonSerializable(typeof(BuildQuote))]
[JsonSerializable(typeof(StrokeQuote))]
[JsonSerializable(typeof(List<OverlayTile>))]
[JsonSourceGenerationOptions(PropertyNamingPolicy = JsonKnownNamingPolicy.CamelCase)]
internal sealed partial class BridgeJsonContext : JsonSerializerContext;

[JsonSerializable(typeof(CitySnapshot))]
[JsonSourceGenerationOptions(IncludeFields = true, PropertyNameCaseInsensitive = true)]
internal sealed partial class SnapshotJsonContext : JsonSerializerContext;
