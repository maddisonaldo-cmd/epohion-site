#include "BASupply.h"
#include "BAGameMode.h"
#include "BAHelpers.h"
#include "BASoldier.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"

ABASupply::ABASupply()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABASupply::BeginPlay()
{
	Super::BeginPlay();
	const FLinearColor Green(0.07f, 0.13f, 0.05f);
	const FLinearColor White(0.85f, 0.85f, 0.8f);
	const FLinearColor Red(0.7f, 0.03f, 0.02f);
	BA::AddPart(this, RootComponent, EBAShape::Cube, FVector(0, 0, 25), FVector(110, 65, 50), Green);
	BA::AddPart(this, RootComponent, EBAShape::Cube, FVector(0, 0, 51), FVector(50, 50, 3), White);
	BA::AddPart(this, RootComponent, EBAShape::Cube, FVector(0, 0, 53), FVector(36, 11, 2), Red);
	BA::AddPart(this, RootComponent, EBAShape::Cube, FVector(0, 0, 53), FVector(11, 36, 2), Red);
}

void ABASupply::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>();
	ABASoldier* Soldier = Game ? Game->GetSoldier() : nullptr;
	if (Soldier && Soldier->Health > 0.f && Soldier->NeedsSupplies()
		&& FVector::Dist2D(Soldier->GetActorLocation(), GetActorLocation()) < 170.0)
	{
		Soldier->Resupply();
		Game->ShowMessage(TEXT("Боезапас и здоровье пополнены"), 2.f);
		Destroy();
	}
}
