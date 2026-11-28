using System.Buffers.Binary;
using System.Text.Json;
using Microsoft.JSInterop;
using XCity;

namespace CitySky.Web;

public static class SimulationBridge
{
    private const int GridSize = CitySimulation.GridSize;
    private const int BytesPerTerrainCell = 4;
    private const int HeightScale = 256;
    private const double InitialDayProgress = 0.43;
    private const double TicksPerDay = 400;
    private static readonly HashSet<int> Dirty = new();
    private static readonly BuildOption[] Catalog = CreateCatalog();
    private static CitySimulation _city;
    private static CitySimulation City => _city ?? throw new InvalidOperationException("No city is active.");

    [JSInvokable]
    public static string Init(int style, int seed, string saveJson)
    {
        CitySimulation next;
        if (string.IsNullOrWhiteSpace(saveJson))
        {
            if (style < (int)MapStyle.Classic || style > (int)MapStyle.Islands)
                throw new ArgumentOutOfRangeException(nameof(style));
            WorldTerrain.Use(new MapSpec((MapStyle)style, seed));
            next = new CitySimulation();
        }
        else
        {
            // Accept both a raw snapshot and the native save file containing summary and city.
            MapSpec previousMap = WorldTerrain.Current;
            using JsonDocument document = JsonDocument.Parse(saveJson);
            JsonElement snapshot = document.RootElement.TryGetProperty("city", out JsonElement nested)
                ? nested : document.RootElement;
            if (!CitySimulation.TryRestore(snapshot.Deserialize(SnapshotJsonContext.Default.CitySnapshot), out next))
            {
                WorldTerrain.Use(previousMap);
                throw new InvalidOperationException("The city save is invalid or has an unsupported version.");
            }
        }

        if (_city != null) _city.CellChanged -= TrackChange;
        _city = next;
        _city.CellChanged += TrackChange;
        Dirty.Clear();
        Dirty.UnionWith(_city.OccupiedIndices);
        var (startX, startZ) = WorldTerrain.Start;
        return JsonSerializer.Serialize(new CityInit(GridSize, startX, startZ, _city.Map.Style, _city.Map.Seed, Catalog,
            ReadStatus()), BridgeJsonContext.Default.CityInit);
    }

    [JSInvokable]
    public static byte[] Terrain()
    {
        var data = new byte[GridSize * GridSize * BytesPerTerrainCell];
        int offset = 0;
        for (int z = 0; z < GridSize; z++)
        for (int x = 0; x < GridSize; x++, offset += BytesPerTerrainCell)
        {
            int height = (int)MathF.Round(WorldTerrain.LandHeight(x, z) * HeightScale);
            BinaryPrimitives.WriteInt16LittleEndian(data.AsSpan(offset, 2), (short)Math.Clamp(height, short.MinValue, short.MaxValue));
            data[offset + 2] = (byte)WorldTerrain.WaterKind(x, z);
            data[offset + 3] = (byte)Math.Clamp((int)(WorldTerrain.Vegetation(x, z) * 255), 0, 255);
        }
        return data;
    }

    [JSInvokable]
    public static string Changes()
    {
        CitySimulation city = City;
        var changes = new List<CellChange>(Dirty.Count);
        foreach (int index in Dirty)
        {
            int x = index / GridSize;
            int z = index % GridSize;
            CityCell cell = city.GetCell(x, z);
            float elevation = city.TryGetBridgeProfile(x, z, out BridgeProfile bridge) ? bridge.Middle : 0;
            changes.Add(new CellChange(x, z, cell.Type, cell.Model, cell.Level, cell.Height, cell.BridgeAxis,
                city.Roads.GetConnections(x, z), elevation));
        }
        Dirty.Clear();
        return JsonSerializer.Serialize(changes, BridgeJsonContext.Default.ListCellChange);
    }

    [JSInvokable]
    public static bool Build(int type, int model, int[] coordinates) =>
        City.TryApplyBuild(BuildPoints(coordinates), (CellType)type, (BuildingModel)model);

    [JSInvokable]
    public static string Quote(int type, int model, int[] coordinates)
    {
        CitySimulation city = City;
        var valid = new bool[coordinates.Length / 2];
        var uniqueTiles = new HashSet<int>();
        var uniqueBridges = new HashSet<int>();
        int cost = 0;
        int i = 0;
        foreach (var (x, z) in BuildPoints(coordinates))
        {
            if (InBounds(x, z) && uniqueTiles.Add(CitySimulation.CellIndex(x, z)) &&
                city.TryQuoteCell(x, z, (CellType)type, (BuildingModel)model, out int amount, out int bridgeGroup,
                    city.Money - cost) && (bridgeGroup < 0 || uniqueBridges.Add(bridgeGroup)))
            {
                valid[i] = amount == 0 || amount <= city.Money - cost;
                cost += amount;
            }
            i++;
        }
        return JsonSerializer.Serialize(new StrokeQuote(cost, valid), BridgeJsonContext.Default.StrokeQuote);
    }

    [JSInvokable]
    public static bool BuildBridge(int x, int z, int endX, int endZ) => City.TryBuildBridge(x, z, endX, endZ);

    [JSInvokable]
    public static string QuoteBridge(int x, int z, int endX, int endZ)
    {
        BridgeQuote code = City.QuoteBridge(x, z, endX, endZ, out int cost);
        return JsonSerializer.Serialize(new BuildQuote(code, cost), BridgeJsonContext.Default.BuildQuote);
    }

    [JSInvokable]
    public static bool Undo() => City.TryUndoBuild();

    [JSInvokable]
    public static string Tick(int count)
    {
        CitySimulation city = City;
        for (int i = 0; i < Math.Clamp(count, 0, 20); i++) city.Tick();
        return Status();
    }

    [JSInvokable]
    public static string Status() => JsonSerializer.Serialize(ReadStatus(), BridgeJsonContext.Default.CityStatus);

    [JSInvokable]
    public static string Inspect(int x, int z)
    {
        if (!InBounds(x, z)) return "null";
        CitySimulation city = City;
        CityCell cell = city.GetCell(x, z);
        ZoneStatus status = city.GetZoneStatus(x, z);
        bool roadAccess = cell.Type == CellType.Road || city.Roads.HasRoadAccess(x, z);
        string name = cell.IsBridge ? UiText.Bridge : cell.Model == BuildingModel.Default ? DefaultName(cell.Type) :
            BuildingCatalog.Get(cell.Model).Name;
        var inspection = new CellInspection(x, z, cell.Type, cell.Model, name, cell.Level, cell.Height,
            city.GetLandValue(x, z), HasPower(cell, status), city.HasWater(x, z), city.HasSewage(x, z),
            city.HasGarbageService(x, z), roadAccess, city.GetHappiness(x, z), city.GetTrafficLoad(x, z),
            city.GetCoverage(x, z), status, WorldTerrain.WaterKind(x, z));
        return JsonSerializer.Serialize(inspection, BridgeJsonContext.Default.CellInspection);
    }

    [JSInvokable]
    public static string Overlay(string kind)
    {
        CitySimulation city = City;
        var tiles = new List<OverlayTile>();
        foreach (int index in city.OccupiedIndices)
        {
            int x = index / GridSize;
            int z = index % GridSize;
            CityCell cell = city.GetCell(x, z);
            int value = kind switch
            {
                "power" when cell.Type != CellType.Road => HasPower(cell, city.GetZoneStatus(x, z)) ? 1 : 0,
                "water" when cell.Type != CellType.Road => cell.Model == BuildingModel.WaterPump || city.HasWater(x, z) ? 1 : 0,
                "garbage" when cell.Type != CellType.Road => city.HasGarbageService(x, z) ? 1 : 0,
                "land" when cell.Type != CellType.Road => city.GetLandValue(x, z),
                "happiness" when cell.Type == CellType.Residential => city.GetHappiness(x, z),
                "traffic" => city.GetTrafficLoad(x, z),
                "services" when cell.Type != CellType.Road => (int)city.GetCoverage(x, z),
                _ => -1
            };
            if (value >= 0) tiles.Add(new OverlayTile(x, z, value));
        }
        return JsonSerializer.Serialize(tiles, BridgeJsonContext.Default.ListOverlayTile);
    }

    [JSInvokable]
    public static string Save() => JsonSerializer.Serialize(City.CreateSnapshot(), SnapshotJsonContext.Default.CitySnapshot);

    [JSInvokable]
    public static string Budget()
    {
        CitySimulation city = City;
        BudgetReport report = city.LastBudget;
        var budget = new CityBudget(Enum.GetValues<TaxZone>().Select(city.GetTaxRate).ToArray(),
            Enum.GetValues<BudgetService>().Select(city.GetFunding).ToArray(), report.Income, report.Spending,
            city.LoanBalance, city.CanTakeLoan, CitySimulation.LoanAmount,
            new[] { report.ResidentialTax, report.CommercialTax, report.IndustrialTax },
            new[] { report.Roads, report.Power, report.Education, report.Health, report.Police, report.Fire,
                report.Garbage, report.Other, report.Admin, report.Loan });
        return JsonSerializer.Serialize(budget, BridgeJsonContext.Default.CityBudget);
    }

    [JSInvokable]
    public static void SetTax(int zone, int rate)
    {
        if (Enum.IsDefined((TaxZone)zone)) City.SetTaxRate((TaxZone)zone, rate);
    }

    [JSInvokable]
    public static void SetFunding(int service, int rate)
    {
        if (Enum.IsDefined((BudgetService)service)) City.SetFunding((BudgetService)service, rate);
    }

    [JSInvokable]
    public static bool TakeLoan() => City.TryTakeLoan();

    private static IEnumerable<(int X, int Z)> BuildPoints(int[] coordinates)
    {
        for (int i = 0; i + 1 < coordinates.Length; i += 2)
            yield return (coordinates[i], coordinates[i + 1]);
    }

    private static bool InBounds(int x, int z) => (uint)x < GridSize && (uint)z < GridSize;

    private static void TrackChange(int x, int z)
    {
        Dirty.Add(CitySimulation.CellIndex(x, z));
        // A road edit changes the geometry of neighboring roads even when their cells remain occupied.
        TrackRoadNeighbor(x - 1, z);
        TrackRoadNeighbor(x + 1, z);
        TrackRoadNeighbor(x, z - 1);
        TrackRoadNeighbor(x, z + 1);
    }

    private static void TrackRoadNeighbor(int x, int z)
    {
        if (InBounds(x, z) && City.GetCell(x, z).Type == CellType.Road) Dirty.Add(CitySimulation.CellIndex(x, z));
    }

    private static CityStatus ReadStatus()
    {
        CitySimulation city = City;
        double days = InitialDayProgress + city.TickCount / TicksPerDay;
        return new CityStatus(city.Money, city.Population, city.PeakPopulation, city.TickCount,
            (long)Math.Floor(days) + 1, days % 1, city.LastTaxIncome, city.LastNetIncome,
            city.ResidentialDemand, city.CommercialDemand, city.IndustrialDemand, city.AverageHappiness,
            city.Jobs, city.EmploymentPercent, city.UnpoweredZones, city.CanUndoBuild, city.IsBankrupt);
    }

    private static bool HasPower(CityCell cell, ZoneStatus status) => cell.Type == CellType.PowerPlant ||
        (!ParkCatalog.IsPark(cell.Model) && cell.Model != BuildingModel.Landfill &&
         status is ZoneStatus.Developed or ZoneStatus.WaitingForDevelopment);

    private static string DefaultName(CellType type) => type switch
    {
        CellType.Road => UiText.Road,
        CellType.Residential => UiText.Residential,
        CellType.Commercial => UiText.Commercial,
        CellType.Industrial => UiText.Industrial,
        CellType.PowerPlant => UiText.PowerPlant,
        _ => "Ô trống"
    };

    private static BuildOption[] CreateCatalog()
    {
        var catalog = new List<BuildOption>
        {
            new(CellType.Empty, BuildingModel.Default, UiText.Bulldoze, 10, 0, 0, false, "demolition"),
            new(CellType.Road, BuildingModel.Default, UiText.Road, CitySimulation.RoadCost, CitySimulation.RoadUpkeep, 0, false, "roads"),
            new(CellType.Residential, BuildingModel.Default, UiText.Residential, CitySimulation.ZoneCost, 0, 0, false, "housing"),
            new(CellType.Commercial, BuildingModel.Default, UiText.Commercial, CitySimulation.ZoneCost, 0, 0, false, "commerce"),
            new(CellType.Industrial, BuildingModel.Default, UiText.Industrial, CitySimulation.ZoneCost, 0, 0, false, "industry"),
            new(CellType.PowerPlant, BuildingModel.Default, UiText.PowerPlant, CitySimulation.PowerPlantCost,
                CitySimulation.PowerUpkeep(BuildingModel.Default), 0, false, "utilities")
        };
        foreach (BuildingModel model in Enum.GetValues<BuildingModel>())
        {
            if (model == BuildingModel.Default) continue;
            var (type, name, cost, _, _) = BuildingCatalog.Get(model);
            string category = type switch
            {
                CellType.Residential => "housing",
                CellType.Commercial => "commerce",
                CellType.Industrial => "industry",
                CellType.School => "education",
                CellType.PowerPlant => "utilities",
                _ when ParkCatalog.IsPark(model) => "parks",
                _ when model is BuildingModel.WaterPump or BuildingModel.SewagePlant || GarbageCatalog.IsFacility(model) => "utilities",
                _ => "services"
            };
            int upkeep = type == CellType.PowerPlant ? CitySimulation.PowerUpkeep(model) : BuildingCatalog.ServiceUpkeep(model);
            catalog.Add(new BuildOption(type, model, name, cost, upkeep, BuildingCatalog.UnlockPopulation(model),
                BuildingCatalog.NeedsShore(model), category));
        }
        return catalog.ToArray();
    }
}
