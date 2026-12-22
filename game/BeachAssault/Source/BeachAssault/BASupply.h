#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BASupply.generated.h"

/** Ящик снабжения: патроны, гранаты и аптечка. Срабатывает, когда игрок подходит. */
UCLASS()
class ABASupply : public AActor
{
	GENERATED_BODY()

public:
	ABASupply();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
};
