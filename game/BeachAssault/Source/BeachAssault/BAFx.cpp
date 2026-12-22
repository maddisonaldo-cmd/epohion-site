#include "BAFx.h"
#include "BAHelpers.h"
#include "Components/PointLightComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"

ABAFx::ABAFx()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABAFx::AddPiece(const FLinearColor& Color, const FVector& Offset, const FVector& Velocity,
	float Gravity, float Life, float SizeFrom, float SizeTo, bool bCube)
{
	FPiece Piece;
	Piece.Mesh = BA::AddPart(this, RootComponent, bCube ? EBAShape::Cube : EBAShape::Sphere,
		Offset, FVector(FMath::Max(SizeFrom, 1.f)), Color);
	Piece.Mesh->SetCastShadow(false);
	Piece.Velocity = Velocity;
	Piece.Gravity = Gravity;
	Piece.Life = Life;
	Piece.SizeFrom = SizeFrom;
	Piece.SizeTo = SizeTo;
	Pieces.Add(Piece);
	MaxLife = FMath::Max(MaxLife, Life);
}

void ABAFx::AddFlash(const FLinearColor& Color, float Intensity, float Radius, float Life)
{
	Flash = NewObject<UPointLightComponent>(this);
	Flash->SetMobility(EComponentMobility::Movable);
	Flash->SetupAttachment(RootComponent);
	Flash->SetIntensity(Intensity);
	Flash->SetAttenuationRadius(Radius);
	Flash->SetLightColor(Color);
	Flash->SetCastShadows(false);
	Flash->RegisterComponent();
	FlashLife = Life;
	FlashIntensity = Intensity;
	MaxLife = FMath::Max(MaxLife, Life);
}

void ABAFx::Play(UWorld* World, EBAFx Type, const FVector& Loc)
{
	if (!World)
	{
		return;
	}
	ABAFx* Fx = World->SpawnActor<ABAFx>(ABAFx::StaticClass(), Loc, FRotator::ZeroRotator);
	if (!Fx)
	{
		return;
	}

	const FLinearColor Fire(1.f, 0.45f, 0.05f);
	const FLinearColor Yellow(1.f, 0.85f, 0.25f);
	const FLinearColor Soot(0.05f, 0.045f, 0.04f);
	const FLinearColor Sand(0.38f, 0.29f, 0.17f);
	const FLinearColor Foam(0.75f, 0.85f, 0.9f);

	switch (Type)
	{
	case EBAFx::Explosion:
		Fx->AddPiece(Yellow, FVector::ZeroVector, FVector::ZeroVector, 0.f, 0.16f, 120.f, 420.f);
		for (int32 i = 0; i < 7; ++i)
		{
			const FVector Dir = FMath::VRandCone(FVector::UpVector, 1.2f);
			Fx->AddPiece(Fire, Dir * 40.f, Dir * FMath::FRandRange(300.f, 700.f), 0.f, FMath::FRandRange(0.25f, 0.45f), 170.f, 10.f);
			Fx->AddPiece(Soot, Dir * 60.f, Dir * FMath::FRandRange(120.f, 380.f), -120.f, FMath::FRandRange(1.0f, 1.8f), 190.f, 5.f);
			Fx->AddPiece(Sand, Dir * 30.f, Dir * FMath::FRandRange(600.f, 1300.f), 1500.f, 1.3f, 26.f, 12.f, true);
		}
		Fx->AddFlash(Fire, 60000.f, 2500.f, 0.3f);
		break;

	case EBAFx::BigSplash:
		for (int32 i = 0; i < 16; ++i)
		{
			const FVector Dir = FMath::VRandCone(FVector::UpVector, 0.35f);
			Fx->AddPiece(Foam, Dir * 30.f, Dir * FMath::FRandRange(700.f, 1900.f), 1700.f, FMath::FRandRange(1.0f, 1.7f), 150.f, 40.f);
		}
		break;

	case EBAFx::Splash:
		for (int32 i = 0; i < 4; ++i)
		{
			const FVector Dir = FMath::VRandCone(FVector::UpVector, 0.4f);
			Fx->AddPiece(Foam, FVector::ZeroVector, Dir * FMath::FRandRange(250.f, 600.f), 1300.f, 0.6f, 34.f, 8.f);
		}
		break;

	case EBAFx::Dirt:
		for (int32 i = 0; i < 4; ++i)
		{
			const FVector Dir = FMath::VRandCone(FVector::UpVector, 0.8f);
			Fx->AddPiece(Sand, FVector::ZeroVector, Dir * FMath::FRandRange(120.f, 320.f), 900.f, 0.4f, 10.f, 2.f, true);
		}
		break;

	case EBAFx::Blood:
		for (int32 i = 0; i < 3; ++i)
		{
			Fx->AddPiece(FLinearColor(0.25f, 0.02f, 0.02f), FVector::ZeroVector,
				FMath::VRand() * FMath::FRandRange(60.f, 160.f), 700.f, 0.3f, 7.f, 2.f);
		}
		break;

	case EBAFx::Muzzle:
		Fx->AddPiece(Yellow, FVector::ZeroVector, FVector::ZeroVector, 0.f, 0.05f, 16.f, 5.f);
		Fx->AddFlash(Fire, 4000.f, 700.f, 0.06f);
		break;

	case EBAFx::Smoke:
		Fx->AddPiece(Soot, FVector(FMath::FRandRange(-60.f, 60.f), FMath::FRandRange(-60.f, 60.f), 0.f),
			FVector(60.f, 90.f, FMath::FRandRange(180.f, 280.f)), 0.f, 5.f, 90.f, 330.f);
		break;

	case EBAFx::Wake:
		for (int32 i = 0; i < 2; ++i)
		{
			Fx->AddPiece(Foam, FVector(FMath::FRandRange(-70.f, 70.f), FMath::FRandRange(-70.f, 70.f), 0.f),
				FVector(0.f, 0.f, 25.f), 45.f, 1.2f, 60.f, 5.f);
		}
		break;
	}
}

void ABAFx::Tracer(UWorld* World, const FVector& From, const FVector& To, const FLinearColor& Color)
{
	const FVector Path = To - From;
	const float Dist = (float)Path.Size();
	if (!World || Dist < 300.f)
	{
		return;
	}
	ABAFx* Fx = World->SpawnActor<ABAFx>(ABAFx::StaticClass(), From, Path.Rotation());
	if (!Fx)
	{
		return;
	}
	const float Speed = 28000.f;
	const float Length = FMath::Min(260.f, Dist * 0.5f);
	FPiece Piece;
	Piece.Mesh = BA::AddPart(Fx, Fx->RootComponent, EBAShape::Cube, FVector(Length * 0.5f, 0.f, 0.f), FVector(Length, 2.5f, 2.5f), Color);
	Piece.Mesh->SetCastShadow(false);
	Piece.Velocity = FVector(Speed, 0.f, 0.f);
	Piece.Life = (Dist - Length) / Speed;
	Fx->bTracer = true;
	Fx->MaxLife = Piece.Life;
	Fx->Pieces.Add(Piece);
}

void ABAFx::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	Age += DeltaSeconds;

	for (FPiece& Piece : Pieces)
	{
		if (!Piece.Mesh)
		{
			continue;
		}
		if (Age >= Piece.Life)
		{
			Piece.Mesh->DestroyComponent();
			Piece.Mesh = nullptr;
			continue;
		}
		Piece.Velocity.Z -= Piece.Gravity * DeltaSeconds;
		Piece.Mesh->AddRelativeLocation(Piece.Velocity * DeltaSeconds);
		if (!bTracer)
		{
			const float Size = FMath::Lerp(Piece.SizeFrom, Piece.SizeTo, Age / Piece.Life);
			Piece.Mesh->SetRelativeScale3D(FVector(FMath::Max(Size, 1.f) / 100.f));
		}
	}

	if (Flash)
	{
		Flash->SetIntensity(FlashIntensity * FMath::Max(0.f, 1.f - Age / FlashLife));
	}
	if (Age >= MaxLife)
	{
		Destroy();
	}
}
