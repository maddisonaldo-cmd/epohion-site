#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BAShell.generated.h"

class ABABoat;

/** Выстрел с берега: тяжёлый снаряд по дуге или пулемётный трассер по прямой. */
UCLASS()
class ABAShell : public AActor
{
	GENERATED_BODY()

public:
	ABAShell();
	virtual void Tick(float DeltaSeconds) override;

	static void FireShell(UWorld* World, ABABoat* InTarget, const FVector& From, const FVector& Impact);
	static void FireBullet(UWorld* World, ABABoat* InTarget, const FVector& From, const FVector& Aim);

private:
	void Land();

	UPROPERTY() TObjectPtr<ABABoat> Target;
	UPROPERTY() TObjectPtr<USceneComponent> Marker;

	FVector Velocity = FVector::ZeroVector;
	FVector ImpactPoint = FVector::ZeroVector;
	float TimeLeft = 1.f;
	bool bBullet = false;
	bool bWhistled = false;
};
