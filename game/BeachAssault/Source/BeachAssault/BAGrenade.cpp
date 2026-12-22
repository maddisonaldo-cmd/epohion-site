#include "BAGrenade.h"
#include "BAEnemy.h"
#include "BAFx.h"
#include "BAGameMode.h"
#include "BAHelpers.h"
#include "BASoldier.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "EngineUtils.h"

ABAGrenade::ABAGrenade()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABAGrenade::BeginPlay()
{
	Super::BeginPlay();
	BA::AddPart(this, RootComponent, EBAShape::Sphere, FVector::ZeroVector, FVector(11, 11, 14), FLinearColor(0.05f, 0.07f, 0.03f));
	BA::AddPart(this, RootComponent, EBAShape::Cube, FVector(0, 0, 8), FVector(4, 4, 6), FLinearColor(0.2f, 0.2f, 0.2f));
}

void ABAGrenade::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	Fuse -= DeltaSeconds;
	if (Fuse <= 0.f)
	{
		Explode();
		return;
	}

	Velocity.Z -= 980.0 * DeltaSeconds;
	const FVector From = GetActorLocation();
	const FVector To = From + Velocity * DeltaSeconds;
	FCollisionQueryParams Params;
	Params.AddIgnoredActor(this);
	FHitResult Bounce;
	if (GetWorld()->LineTraceSingleByChannel(Bounce, From, To, ECC_Visibility, Params))
	{
		const FVector Normal = Bounce.ImpactNormal;
		SetActorLocation(FVector(Bounce.ImpactPoint) + Normal * 6.0);
		Velocity = (Velocity - Normal * (2.0 * FVector::DotProduct(Velocity, Normal))) * 0.42;
	}
	else
	{
		SetActorLocation(To);
	}
	AddActorLocalRotation(FRotator(420.f * DeltaSeconds, 0.f, 0.f));
}

void ABAGrenade::Explode()
{
	const FVector Center = GetActorLocation();
	const float Radius = 650.f;
	ABAFx::Play(GetWorld(), EBAFx::Explosion, Center);
	BA::PlaySfx(GetWorld(), EBASfx::Explosion, Center);

	for (TActorIterator<ABAEnemy> It(GetWorld()); It; ++It)
	{
		const float Dist = (float)FVector::Dist(It->GetActorLocation(), Center);
		if (It->IsAlive() && Dist < Radius)
		{
			It->Hurt(190.f * (1.f - 0.6f * Dist / Radius), It->GetActorLocation() - Center);
		}
	}
	if (ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>())
	{
		if (ABASoldier* Soldier = Game->GetSoldier())
		{
			const float Dist = (float)FVector::Dist(Soldier->GetActorLocation(), Center);
			if (Dist < Radius * 0.6f)
			{
				Soldier->Hurt(70.f * (1.f - Dist / (Radius * 0.6f)));
			}
		}
	}
	Destroy();
}
