#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BAGrenade.generated.h"

/** Граната: отскакивает от земли и взрывается через 2,4 секунды. */
UCLASS()
class ABAGrenade : public AActor
{
	GENERATED_BODY()

public:
	ABAGrenade();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	FVector Velocity = FVector::ZeroVector;

private:
	void Explode();
	float Fuse = 2.4f;
};
