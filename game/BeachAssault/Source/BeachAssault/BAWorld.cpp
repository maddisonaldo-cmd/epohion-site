#include "BAWorld.h"
#include "BAConfig.h"
#include "BAFx.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/PostProcessComponent.h"
#include "Components/SceneComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "ProceduralMeshComponent.h"

static_assert(BACfg::NumZones == 6, "Если меняете NumZones, поправьте размеры массивов Covers и Barriers в BAWorld.h");

namespace BAPalette
{
	static const FLinearColor WetSand(0.21f, 0.16f, 0.10f);
	static const FLinearColor DrySand(0.42f, 0.33f, 0.20f);
	static const FLinearColor Grass(0.13f, 0.15f, 0.06f);
	static const FLinearColor Rock(0.17f, 0.15f, 0.13f);
	static const FLinearColor Sea(0.015f, 0.06f, 0.085f);
	static const FLinearColor Bag(0.33f, 0.27f, 0.17f);
	static const FLinearColor Steel(0.09f, 0.09f, 0.095f);
	static const FLinearColor Rust(0.16f, 0.07f, 0.035f);
	static const FLinearColor Concrete(0.27f, 0.27f, 0.25f);
	static const FLinearColor Dark(0.012f, 0.012f, 0.012f);
	static const FLinearColor Wood(0.19f, 0.11f, 0.055f);
	static const FLinearColor Burned(0.03f, 0.025f, 0.02f);
	static const FLinearColor Olive(0.10f, 0.12f, 0.05f);
	static const FLinearColor Red(0.7f, 0.03f, 0.02f);
	static const FLinearColor White(0.8f, 0.8f, 0.78f);
}

static constexpr int32 WaterCells = 80;
static constexpr float WaterStep = 400.f;

ABAWorld::ABAWorld()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

	Sun = CreateDefaultSubobject<UDirectionalLightComponent>(TEXT("Sun"));
	Sun->SetupAttachment(RootComponent);
	Sun->SetMobility(EComponentMobility::Movable);
	Sun->SetRelativeRotation(FRotator(-24.f, 35.f, 0.f));
	Sun->Intensity = 7.f;
	Sun->LightColor = FColor(255, 226, 190);
	Sun->bAtmosphereSunLight = true;
	Sun->DynamicShadowDistanceMovableLight = 9000.f;

	Atmosphere = CreateDefaultSubobject<USkyAtmosphereComponent>(TEXT("Atmosphere"));
	Atmosphere->SetupAttachment(RootComponent);

	Sky = CreateDefaultSubobject<USkyLightComponent>(TEXT("Sky"));
	Sky->SetupAttachment(RootComponent);
	Sky->SetMobility(EComponentMobility::Movable);
	Sky->bRealTimeCapture = true;
	Sky->Intensity = 1.4f;

	Fog = CreateDefaultSubobject<UExponentialHeightFogComponent>(TEXT("Fog"));
	Fog->SetupAttachment(RootComponent);
	Fog->FogDensity = 0.006f;
	Fog->FogHeightFalloff = 0.05f;

	Post = CreateDefaultSubobject<UPostProcessComponent>(TEXT("Post"));
	Post->SetupAttachment(RootComponent);
	Post->bUnbound = true;
	Post->Settings.bOverride_VignetteIntensity = true;
	Post->Settings.VignetteIntensity = 0.55f;
	Post->Settings.bOverride_ColorSaturation = true;
	Post->Settings.ColorSaturation = FVector4(0.8, 0.8, 0.8, 1.0);

	Land = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Land"));
	Land->SetupAttachment(RootComponent);
	Land->bUseComplexAsSimpleCollision = true;
	Land->SetCollisionProfileName(FName(TEXT("BlockAll")));

	Water = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Water"));
	Water->SetupAttachment(RootComponent);
	Water->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Water->SetCastShadow(false);
}

float ABAWorld::BarrierX(int32 Zone)
{
	return BACfg::ZoneStartX + (Zone + 1) * BACfg::ZoneLength;
}

FVector ABAWorld::ReinforcementSpot(int32 Zone) const
{
	// Подкрепление выходит из-за блокгауза в конце рубежа
	const float X = (Zone < BACfg::NumZones ? BarrierX(Zone) - 250.f : BACfg::PierX + 5200.f);
	return BA::OnGround(X + FMath::FRandRange(-60.f, 60.f), -3450.f + FMath::FRandRange(-110.f, 110.f), 130.f);
}

UStaticMeshComponent* ABAWorld::Prop(EBAShape Shape, const FVector& Loc, const FVector& Size,
	const FLinearColor& Color, const FRotator& Rot, EBACollision Collision)
{
	return BA::AddPart(this, RootComponent, Shape, Loc, Size, Color, Rot, Collision);
}

void ABAWorld::Build()
{
	if (bBuilt)
	{
		return;
	}
	bBuilt = true;

	using namespace BACfg;
	FRandomStream Rand(1944);

	BuildLand(0, -7000.f, PierX + 14000.f, -9500.f, 3600.f, 200.f, true);
	BuildLand(4, PierX - 18000.f, PierX + 18000.f, FarShoreY - 4000.f, FarShoreY + 15000.f, 400.f, false);
	BuildWater();

	// Невидимые границы побережья
	const float MidX = PierX * 0.5f;
	Prop(EBAShape::Cube, FVector(MidX, -5250.f, 1000.f), FVector(PierX + 30000.f, 100.f, 5000.f), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::PawnWall);
	Prop(EBAShape::Cube, FVector(MidX, 1000.f, 1000.f), FVector(PierX + 30000.f, 100.f, 5000.f), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::PawnWall);
	Prop(EBAShape::Cube, FVector(-1600.f, -2000.f, 1000.f), FVector(100.f, 9000.f, 5000.f), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::PawnWall);
	Prop(EBAShape::Cube, FVector(PierX + 6200.f, -2000.f, 1000.f), FVector(100.f, 9000.f, 5000.f), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::PawnWall);

	for (int32 Zone = 0; Zone < NumZones; ++Zone)
	{
		BuildZone(Zone, Rand);
	}
	BuildPier();
	BuildSea(Rand);
	BuildFarShore();
}

void ABAWorld::BuildLand(int32 FirstSection, float X0, float X1, float Y0, float Y1, float Step, bool bCollision)
{
	struct FSection
	{
		TArray<FVector> Verts;
		TArray<int32> Tris;
		TArray<FVector> Normals;
		TArray<FVector2D> UVs;
	};
	FSection Sections[4];
	const FLinearColor Colors[4] = { BAPalette::WetSand, BAPalette::DrySand, BAPalette::Grass, BAPalette::Rock };

	const int32 NX = FMath::CeilToInt32((X1 - X0) / Step);
	const int32 NY = FMath::CeilToInt32((Y1 - Y0) / Step);

	for (int32 IX = 0; IX < NX; ++IX)
	{
		for (int32 IY = 0; IY < NY; ++IY)
		{
			const float X = X0 + IX * Step;
			const float Y = Y0 + IY * Step;
			FVector Corner[4] =
			{
				BA::OnGround(X, Y),
				BA::OnGround(X, Y + Step),
				BA::OnGround(X + Step, Y),
				BA::OnGround(X + Step, Y + Step)
			};

			const FVector Slope = FVector::CrossProduct(Corner[2] - Corner[0], Corner[1] - Corner[0]).GetSafeNormal();
			const float Up = (float)FMath::Abs(Slope.Z);
			const float Height = (float)Corner[0].Z;
			const int32 Kind = Up < 0.8f ? 3 : (Height < 28.f ? 0 : (Height < 235.f ? 1 : 2));

			FSection& Part = Sections[Kind];
			const int32 First = Part.Verts.Num();
			for (const FVector& Point : Corner)
			{
				const float E = 60.f;
				const float PX = (float)Point.X;
				const float PY = (float)Point.Y;
				Part.Verts.Add(Point);
				Part.Normals.Add(FVector(
					BA::GroundHeight(PX - E, PY) - BA::GroundHeight(PX + E, PY),
					BA::GroundHeight(PX, PY - E) - BA::GroundHeight(PX, PY + E),
					2.f * E).GetSafeNormal());
				Part.UVs.Add(FVector2D(Point.X / 400.0, Point.Y / 400.0));
			}
			Part.Tris.Append({ First, First + 1, First + 2, First + 2, First + 1, First + 3 });
		}
	}

	const TArray<FColor> NoColors;
	const TArray<FProcMeshTangent> NoTangents;
	for (int32 i = 0; i < 4; ++i)
	{
		if (Sections[i].Verts.Num() > 0)
		{
			Land->CreateMeshSection(FirstSection + i, Sections[i].Verts, Sections[i].Tris, Sections[i].Normals,
				Sections[i].UVs, NoColors, NoTangents, bCollision);
			Land->SetMaterial(FirstSection + i, BA::Paint(Colors[i]));
		}
	}
}

void ABAWorld::BuildWater()
{
	const int32 Side = WaterCells + 1;
	WaterVerts.SetNum(Side * Side);
	WaterNormals.Init(FVector::UpVector, Side * Side);
	WaterUVs.Init(FVector2D::ZeroVector, Side * Side);

	TArray<int32> Tris;
	for (int32 IX = 0; IX < WaterCells; ++IX)
	{
		for (int32 IY = 0; IY < WaterCells; ++IY)
		{
			const int32 A = IX * Side + IY;
			Tris.Append({ A, A + 1, A + Side, A + Side, A + 1, A + Side + 1 });
		}
	}
	UpdateWater();
	Water->CreateMeshSection(0, WaterVerts, Tris, WaterNormals, WaterUVs, TArray<FColor>(), TArray<FProcMeshTangent>(), false);
	Water->SetMaterial(0, BA::Paint(BAPalette::Sea));

	// Плоское море до горизонта, лежит чуть ниже волн
	FarWater = Prop(EBAShape::Cube, FVector(BACfg::PierX * 0.7f, 215000.f, -75.f), FVector(900000.f, 430000.f, 20.f),
		BAPalette::Sea, FRotator::ZeroRotator, EBACollision::None);
	FarWater->SetCastShadow(false);
}

void ABAWorld::UpdateWater()
{
	FVector Eye = FVector::ZeroVector;
	if (const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0))
	{
		Eye = Cam->GetCameraLocation();
	}
	const float Half = WaterCells * WaterStep * 0.5f;
	const float X0 = FMath::RoundToFloat((float)Eye.X / WaterStep) * WaterStep - Half;
	// У берега сетка начинается от линии прибоя, чтобы не тратить её на сушу
	const float Y0 = FMath::Max(FMath::RoundToFloat((float)Eye.Y / WaterStep) * WaterStep - Half, -800.f);
	const float Time = GetWorld()->GetTimeSeconds();
	const int32 Side = WaterCells + 1;

	for (int32 IX = 0; IX < Side; ++IX)
	{
		for (int32 IY = 0; IY < Side; ++IY)
		{
			const int32 Index = IX * Side + IY;
			const float X = X0 + IX * WaterStep;
			const float Y = Y0 + IY * WaterStep;
			WaterVerts[Index] = FVector(X, Y, BA::WaveHeight(X, Y, Time));
			WaterUVs[Index] = FVector2D(X / 800.0, Y / 800.0);
		}
	}
	for (int32 IX = 0; IX < Side; ++IX)
	{
		for (int32 IY = 0; IY < Side; ++IY)
		{
			const int32 XA = FMath::Max(IX - 1, 0) * Side + IY;
			const int32 XB = FMath::Min(IX + 1, WaterCells) * Side + IY;
			const int32 YA = IX * Side + FMath::Max(IY - 1, 0);
			const int32 YB = IX * Side + FMath::Min(IY + 1, WaterCells);
			WaterNormals[IX * Side + IY] = FVector(
				(WaterVerts[XA].Z - WaterVerts[XB].Z) * 3.0,
				(WaterVerts[YA].Z - WaterVerts[YB].Z) * 3.0,
				WaterStep * 2.0).GetSafeNormal();
		}
	}
}

// ------------------------------------------------------------------ Предметы

void ABAWorld::Sandbags(const FVector& Ground, float Yaw, float Length)
{
	const FRotator Rot(0.f, Yaw, 0.f);
	UStaticMeshComponent* Block = Prop(EBAShape::Cube, Ground + FVector(0.f, 0.f, 45.f), FVector(60.f, Length, 140.f),
		BAPalette::Bag, Rot, EBACollision::Solid);
	Block->SetHiddenInGame(true);

	const int32 PerRow = FMath::Max(2, FMath::RoundToInt32(Length / 75.f));
	for (int32 Row = 0; Row < 3; ++Row)
	{
		for (int32 i = 0; i < PerRow; ++i)
		{
			const float Along = ((float)i + 0.5f) / PerRow * Length - Length * 0.5f + (Row % 2 ? 18.f : -10.f);
			Prop(EBAShape::Sphere, Ground + Rot.RotateVector(FVector(0.f, Along, 12.f + Row * 38.f)),
				FVector(78.f, 108.f, 56.f), Row == 1 ? BAPalette::Bag * 0.85f : BAPalette::Bag, Rot, EBACollision::None);
		}
	}
}

void ABAWorld::Hedgehog(const FVector& Ground, float Yaw, TArray<USceneComponent*>* Out)
{
	const FRotator Tilts[3] = { FRotator(45.f, Yaw, 0.f), FRotator(45.f, Yaw + 120.f, 0.f), FRotator(45.f, Yaw + 240.f, 0.f) };
	for (const FRotator& Tilt : Tilts)
	{
		UStaticMeshComponent* Beam = Prop(EBAShape::Cube, Ground + FVector(0.f, 0.f, 62.f), FVector(210.f, 17.f, 17.f), BAPalette::Rust, Tilt);
		if (Out)
		{
			Out->Add(Beam);
		}
	}
}

void ABAWorld::BurnedTank(const FVector& Ground, float Yaw)
{
	const FRotator Rot(0.f, Yaw, 0.f);
	auto Part = [&](EBAShape Shape, const FVector& Offset, const FVector& Size, const FLinearColor& Color, const FRotator& Tilt)
	{
		Prop(Shape, Ground + Rot.RotateVector(Offset), Size, Color, (Rot.Quaternion() * Tilt.Quaternion()).Rotator());
	};
	Part(EBAShape::Cube, FVector(0, 0, 95), FVector(560, 230, 90), BAPalette::Burned, FRotator::ZeroRotator);
	Part(EBAShape::Cube, FVector(0, 150, 60), FVector(620, 70, 110), BAPalette::Steel, FRotator::ZeroRotator);
	Part(EBAShape::Cube, FVector(0, -150, 60), FVector(620, 70, 110), BAPalette::Steel, FRotator::ZeroRotator);
	Part(EBAShape::Cylinder, FVector(-30, 0, 180), FVector(240, 240, 90), BAPalette::Rust, FRotator(0, 0, 6));
	Part(EBAShape::Cylinder, FVector(230, 40, 175), FVector(22, 22, 380), BAPalette::Steel, FRotator(80, 10, 0));
	Fires.Add(Ground + FVector(0, 0, 240));
}

void ABAWorld::Blockhouse(const FVector& Ground, float Yaw)
{
	const FRotator Rot(0.f, Yaw, 0.f);
	Prop(EBAShape::Cube, Ground + FVector(0, 0, 130), FVector(420, 760, 380), BAPalette::Concrete, Rot);
	Prop(EBAShape::Cube, Ground + FVector(0, 0, 340), FVector(500, 840, 50), BAPalette::Concrete * 0.8f, Rot);
	Prop(EBAShape::Cube, Ground + Rot.RotateVector(FVector(-205, 0, 190)), FVector(20, 480, 45), BAPalette::Dark, Rot, EBACollision::None);
}

void ABAWorld::BurnedTree(const FVector& Ground, FRandomStream& Rand)
{
	const float Height = Rand.FRandRange(300.f, 620.f);
	Prop(EBAShape::Cylinder, Ground + FVector(0, 0, Height * 0.45f), FVector(34, 34, Height), BAPalette::Burned,
		FRotator(Rand.FRandRange(-7.f, 7.f), 0.f, Rand.FRandRange(-7.f, 7.f)));
	for (int32 i = 0; i < 3; ++i)
	{
		const FRotator Tilt(Rand.FRandRange(25.f, 55.f), Rand.FRandRange(0.f, 360.f), 0.f);
		Prop(EBAShape::Cube, Ground + FVector(0, 0, Height * Rand.FRandRange(0.55f, 0.85f)) + Tilt.Vector() * 65.0,
			FVector(140, 10, 10), BAPalette::Burned, Tilt, EBACollision::None);
	}
}

void ABAWorld::Crates(const FVector& Ground, float Yaw)
{
	const FRotator Rot(0.f, Yaw, 0.f);
	Prop(EBAShape::Cube, Ground + FVector(0, 0, 50), FVector(120, 120, 120), BAPalette::Wood, Rot);
	Prop(EBAShape::Cube, Ground + Rot.RotateVector(FVector(15, 135, 40)), FVector(100, 130, 100), BAPalette::Wood * 0.8f, Rot);
	Prop(EBAShape::Cube, Ground + Rot.RotateVector(FVector(5, 50, 140)), FVector(90, 90, 70), BAPalette::Olive, FRotator(0.f, Yaw + 20.f, 0.f));
}

// ------------------------------------------------------------------- Рубежи

void ABAWorld::BuildZone(int32 Zone, FRandomStream& Rand)
{
	const float X0 = BACfg::ZoneStartX + Zone * BACfg::ZoneLength;

	// Укрытия игрока в начале рубежа
	const float PlayerRows[5][2] = { { 500, -1200 }, { 700, -3100 }, { 1900, -2200 }, { 2900, -900 }, { 3100, -3500 } };
	for (const auto& Row : PlayerRows)
	{
		Sandbags(BA::OnGround(X0 + Row[0] + Rand.FRandRange(-150.f, 150.f), Row[1] + Rand.FRandRange(-250.f, 250.f)),
			Rand.FRandRange(-12.f, 12.f), 330.f);
	}

	// Укрытия врага; враг стоит за мешками (дальше от игрока)
	const float EnemyRows[9][2] =
	{
		{ 4600, -700 }, { 4900, -2300 }, { 4700, -3900 },
		{ 6000, -1500 }, { 6200, -3200 }, { 6100, -300 },
		{ 7500, -900 }, { 7600, -2400 }, { 7400, -4000 }
	};
	for (const auto& Row : EnemyRows)
	{
		const float X = X0 + Row[0] + Rand.FRandRange(-120.f, 120.f);
		const float Y = Row[1] + Rand.FRandRange(-180.f, 180.f);
		Sandbags(BA::OnGround(X, Y), Rand.FRandRange(-10.f, 10.f), 260.f);
		FBACover Cover;
		Cover.Spot = BA::OnGround(X + 115.f, Y, 100.f);
		Covers[Zone].Add(Cover);
	}

	// Окружение
	Blockhouse(BA::OnGround(X0 + BACfg::ZoneLength - 700.f, -3700.f), 0.f);
	if (Zone % 2 == 0)
	{
		BurnedTank(BA::OnGround(X0 + 3900.f, -1900.f + Rand.FRandRange(-300.f, 300.f)), Rand.FRandRange(0.f, 360.f));
	}
	else
	{
		Crates(BA::OnGround(X0 + 3900.f, -2100.f), Rand.FRandRange(0.f, 90.f));
		Crates(BA::OnGround(X0 + 5400.f, -2900.f), Rand.FRandRange(0.f, 90.f));
	}
	for (int32 i = 0; i < 6; ++i)
	{
		Hedgehog(BA::OnGround(X0 + 700.f + i * 1400.f, Rand.FRandRange(-250.f, 500.f)), Rand.FRandRange(0.f, 120.f), nullptr);
	}
	for (int32 i = 0; i < 5; ++i)
	{
		BurnedTree(BA::OnGround(X0 + Rand.FRandRange(300.f, 8600.f), Rand.FRandRange(-5900.f, -4700.f)), Rand);
	}

	// Заграждение в конце рубежа: взрывается, когда рубеж зачищен
	const float BX = BarrierX(Zone);
	TArray<USceneComponent*>& Parts = Barriers[Zone];
	Parts.Add(Prop(EBAShape::Cube, FVector(BX, -2100.f, 1000.f), FVector(80.f, 6400.f, 4000.f), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::PawnWall));
	for (int32 i = 0; i < 17; ++i)
	{
		const float Y = -5100.f + i * 370.f;
		Hedgehog(BA::OnGround(BX, Y), i * 37.f, &Parts);
	}
	for (int32 Line = 0; Line < 3; ++Line)
	{
		for (int32 i = 0; i < 12; ++i)
		{
			const FVector A = BA::OnGround(BX - 70.f, -5200.f + i * 500.f, 40.f + Line * 40.f);
			const FVector B = BA::OnGround(BX - 70.f, -4700.f + i * 500.f, 40.f + Line * 40.f);
			Parts.Add(Prop(EBAShape::Cube, (A + B) * 0.5, FVector((B - A).Size(), 4.0, 4.0), BAPalette::Steel, (B - A).Rotation(), EBACollision::None));
		}
	}
}

void ABAWorld::OpenBarrier(int32 Zone)
{
	if (Zone < 0 || Zone >= BACfg::NumZones || Barriers[Zone].Num() == 0)
	{
		return;
	}
	for (USceneComponent* Part : Barriers[Zone])
	{
		if (Part)
		{
			Part->DestroyComponent();
		}
	}
	Barriers[Zone].Empty();
	for (int32 i = 0; i < 6; ++i)
	{
		ABAFx::Play(GetWorld(), EBAFx::Explosion, BA::OnGround(BarrierX(Zone), -4600.f + i * 950.f, 60.f));
	}
	BA::PlaySfx(GetWorld(), EBASfx::Explosion, BA::OnGround(BarrierX(Zone), -2000.f));
}

void ABAWorld::BuildPier()
{
	const float X = BACfg::PierX;

	// Настил от пляжа до лодки; пологий въезд, чтобы не прыгать
	const float DeckTop = 62.f;
	Prop(EBAShape::Cube, FVector(X, 150.f, DeckTop - 10.f), FVector(420.f, 1700.f, 20.f), BAPalette::Wood);
	const FVector RampTop(X, -690.f, DeckTop - 10.f);
	const FVector RampLow = BA::OnGround(X, -1500.f, -12.f);
	if (RampLow.Z < RampTop.Z)
	{
		Prop(EBAShape::Cube, (RampTop + RampLow) * 0.5, FVector((RampTop - RampLow).Size(), 420.0, 20.0), BAPalette::Wood, (RampTop - RampLow).Rotation());
	}
	for (int32 i = 0; i < 6; ++i)
	{
		const float Y = -560.f + i * 290.f;
		Prop(EBAShape::Cylinder, FVector(X - 200.f, Y, -10.f), FVector(26.f, 26.f, 260.f), BAPalette::Burned, FRotator::ZeroRotator, EBACollision::None);
		Prop(EBAShape::Cylinder, FVector(X + 200.f, Y, -10.f), FVector(26.f, 26.f, 260.f), BAPalette::Burned, FRotator::ZeroRotator, EBACollision::None);
	}

	// Флаг, чтобы причал было видно издалека
	Prop(EBAShape::Cylinder, FVector(X - 260.f, -700.f, 380.f), FVector(14.f, 14.f, 760.f), BAPalette::White);
	Prop(EBAShape::Cube, FVector(X - 260.f, -580.f, 680.f), FVector(5.f, 230.f, 130.f), BAPalette::Red, FRotator::ZeroRotator, EBACollision::None);

	// Укрытия игрока вокруг причала
	Sandbags(BA::OnGround(X + 650.f, -900.f), 0.f, 420.f);
	Sandbags(BA::OnGround(X + 500.f, -2100.f), 15.f, 420.f);
	Sandbags(BA::OnGround(X + 1500.f, -1500.f), 0.f, 330.f);
	Crates(BA::OnGround(X - 600.f, -1300.f), 25.f);

	// Укрытия атакующих
	const float Rows[7][2] = { { 3200, -600 }, { 3300, -2000 }, { 3100, -3500 }, { 4100, -1300 }, { 4200, -2800 }, { 4000, -200 }, { 4300, -4000 } };
	for (const auto& Row : Rows)
	{
		Sandbags(BA::OnGround(X + Row[0], Row[1]), 0.f, 260.f);
		FBACover Cover;
		Cover.Spot = BA::OnGround(X + Row[0] + 115.f, Row[1], 100.f);
		Covers[BACfg::NumZones].Add(Cover);
	}
	Blockhouse(BA::OnGround(X + 4800.f, -3700.f), 0.f);
}

// --------------------------------------------------------------------- Море

void ABAWorld::BuildSea(FRandomStream& Rand)
{
	using namespace BACfg;
	auto Place = [&](FBASeaObject::EKind Kind, int32 Count, float Radius, float MinGap)
	{
		for (int32 i = 0; i < Count; ++i)
		{
			FVector2D Pos = FVector2D::ZeroVector;
			for (int32 Try = 0; Try < 30; ++Try)
			{
				const float Lane = ((float)i + Rand.FRand()) / Count;
				Pos = FVector2D(PierX + Rand.FRandRange(-SeaHalfWidth * 0.95f, SeaHalfWidth * 0.95f),
					FMath::Lerp(14000.f, FarShoreY - 9000.f, Lane));
				bool bFree = true;
				for (const FBASeaObject& Other : SeaObjects)
				{
					bFree = bFree && FVector2D::Distance(Other.Pos, Pos) > MinGap + Other.Radius;
				}
				if (bFree)
				{
					break;
				}
			}

			FBASeaObject Item;
			Item.Kind = Kind;
			Item.Pos = Pos;
			Item.Radius = Radius;
			Item.Root = NewObject<USceneComponent>(this);
			Item.Root->SetMobility(EComponentMobility::Movable);
			Item.Root->SetupAttachment(RootComponent);
			Item.Root->SetRelativeLocation(FVector(Pos.X, Pos.Y, 0.0));
			Item.Root->RegisterComponent();
			auto Add = [&](EBAShape Shape, const FVector& Loc, const FVector& Size, const FLinearColor& Color, const FRotator& Rot)
			{
				BA::AddPart(this, Item.Root, Shape, Loc, Size, Color, Rot);
			};

			if (Kind == FBASeaObject::EKind::Mine)
			{
				Add(EBAShape::Sphere, FVector(0, 0, 15), FVector(150, 150, 150), BAPalette::Dark, FRotator::ZeroRotator);
				for (int32 Spike = 0; Spike < 6; ++Spike)
				{
					const FRotator Dir(35.f, Spike * 60.f, 0.f);
					Add(EBAShape::Cube, FVector(0, 0, 15) + Dir.Vector() * 85.0, FVector(40, 13, 13), BAPalette::Red, Dir);
				}
				Add(EBAShape::Cylinder, FVector(0, 0, 100), FVector(14, 14, 50), BAPalette::Red, FRotator::ZeroRotator);
			}
			else if (Kind == FBASeaObject::EKind::Wreck)
			{
				const float Yaw = Rand.FRandRange(0.f, 360.f);
				Add(EBAShape::Cube, FVector(0, 0, 60), FVector(1000, 330, 380), BAPalette::Rust, FRotator(17.f, Yaw, 14.f));
				Add(EBAShape::Cube, FVector(0, 0, 290), FVector(270, 230, 240), BAPalette::Burned, FRotator(17.f, Yaw, 14.f));
				Add(EBAShape::Cylinder, FVector(0, 0, 480), FVector(26, 26, 430), BAPalette::Steel, FRotator(17.f, Yaw, 14.f));
				Fires.Add(FVector(Pos.X, Pos.Y, 420.0));
			}
			else
			{
				Add(EBAShape::Cube, FVector(0, 0, 35), FVector(170, 170, 110), BAPalette::White, FRotator::ZeroRotator);
				Add(EBAShape::Cube, FVector(0, 0, 92), FVector(120, 34, 8), BAPalette::Red, FRotator::ZeroRotator);
				Add(EBAShape::Cube, FVector(0, 0, 92), FVector(34, 120, 8), BAPalette::Red, FRotator::ZeroRotator);
				Add(EBAShape::Cylinder, FVector(0, 0, 230), FVector(10, 10, 280), BAPalette::White, FRotator::ZeroRotator);
				Add(EBAShape::Cube, FVector(45, 0, 340), FVector(90, 5, 60), BAPalette::Red, FRotator::ZeroRotator);
			}
			SeaObjects.Add(Item);
		}
	};
	Place(FBASeaObject::EKind::Wreck, NumWrecks, 520.f, 1500.f);
	Place(FBASeaObject::EKind::Repair, NumRepairKits, 330.f, 900.f);
	Place(FBASeaObject::EKind::Mine, NumMines, 270.f, 700.f);
}

void ABAWorld::HideSeaObject(FBASeaObject& Item)
{
	Item.bActive = false;
	if (Item.Root)
	{
		Item.Root->SetHiddenInGame(true, true);
	}
}

void ABAWorld::ResetSea()
{
	for (FBASeaObject& Item : SeaObjects)
	{
		Item.bActive = true;
		if (Item.Root)
		{
			Item.Root->SetHiddenInGame(false, true);
		}
	}
}

void ABAWorld::BuildFarShore()
{
	using namespace BACfg;
	for (int32 i = 0; i < 8; ++i)
	{
		const float X = PierX - 9100.f + i * 2600.f;
		const FVector Ground = BA::OnGround(X, FarShoreY + 4300.f);
		// Амбразура смотрит на море
		Prop(EBAShape::Cube, Ground + FVector(0, 0, 200), FVector(900, 700, 560), BAPalette::Concrete, FRotator::ZeroRotator, EBACollision::None);
		Prop(EBAShape::Cube, Ground + FVector(0, -20, 510), FVector(1050, 850, 80), BAPalette::Concrete * 0.8f, FRotator::ZeroRotator, EBACollision::None);
		Prop(EBAShape::Cube, Ground + FVector(0, -345, 300), FVector(560, 30, 90), BAPalette::Dark, FRotator::ZeroRotator, EBACollision::None);
		const FVector Barrel(0.0, -600.0, 330.0);
		Prop(EBAShape::Cylinder, Ground + Barrel, FVector(55, 55, 620), BAPalette::Steel, FRotator(0.f, 0.f, 78.f), EBACollision::None);
		ShoreGuns.Add(Ground + FVector(0, -950, 400));
	}
	for (int32 i = 0; i < 26; ++i)
	{
		Hedgehog(BA::OnGround(PierX - 9000.f + i * 720.f, FarShoreY + 350.f), i * 41.f, nullptr);
	}
}

void ABAWorld::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!bBuilt)
	{
		return;
	}

	UpdateWater();
	Water->UpdateMeshSection(0, WaterVerts, WaterNormals, WaterUVs, TArray<FColor>(), TArray<FProcMeshTangent>());

	const float Time = GetWorld()->GetTimeSeconds();
	for (const FBASeaObject& Item : SeaObjects)
	{
		if (Item.bActive && Item.Root && Item.Kind != FBASeaObject::EKind::Wreck)
		{
			Item.Root->SetRelativeLocation(FVector(Item.Pos.X, Item.Pos.Y, BA::WaveHeight((float)Item.Pos.X, (float)Item.Pos.Y, Time)));
		}
	}

	const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0);
	if (!Cam)
	{
		return;
	}
	const FVector Eye = Cam->GetCameraLocation();

	SmokeTimer -= DeltaSeconds;
	if (SmokeTimer <= 0.f)
	{
		SmokeTimer = 0.45f;
		for (const FVector& Fire : Fires)
		{
			if (FVector::Dist(Fire, Eye) < 17000.0)
			{
				ABAFx::Play(GetWorld(), EBAFx::Smoke, Fire);
			}
		}
	}

	// Далёкие разрывы в море для атмосферы
	AmbientTimer -= DeltaSeconds;
	if (AmbientTimer <= 0.f && Eye.Y < 3000.0)
	{
		AmbientTimer = FMath::FRandRange(3.f, 7.f);
		const FVector Loc(Eye.X + FMath::FRandRange(-3000.f, 9000.f), FMath::FRandRange(3500.f, 9000.f), 0.0);
		ABAFx::Play(GetWorld(), EBAFx::BigSplash, Loc);
		BA::PlaySfx(GetWorld(), EBASfx::Explosion, Loc, 0.6f);
	}
}
