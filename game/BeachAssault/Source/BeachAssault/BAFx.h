#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BAFx.generated.h"

class UPointLightComponent;
class UStaticMeshComponent;

enum class EBAFx : uint8 { Explosion, Splash, BigSplash, Dirt, Blood, Muzzle, Smoke, Wake };

/** Простой эффект из разлетающихся частиц. */
UCLASS()
class ABAFx : public AActor
{
	GENERATED_BODY()

public:
	ABAFx();
	virtual void Tick(float DeltaSeconds) override;

	static void Play(UWorld* World, EBAFx Type, const FVector& Loc);
	static void Tracer(UWorld* World, const FVector& From, const FVector& To, const FLinearColor& Color);

private:
	struct FPiece
	{
		UStaticMeshComponent* Mesh = nullptr;
		FVector Velocity = FVector::ZeroVector;
		float Gravity = 0.f;
		float Life = 1.f;
		float SizeFrom = 10.f;
		float SizeTo = 0.f;
	};

	void AddPiece(const FLinearColor& Color, const FVector& Offset, const FVector& Velocity,
		float Gravity, float Life, float SizeFrom, float SizeTo, bool bCube = false);
	void AddFlash(const FLinearColor& Color, float Intensity, float Radius, float Life);

	TArray<FPiece> Pieces;
	float Age = 0.f;
	float MaxLife = 0.05f;
	float FlashLife = 0.f;
	float FlashIntensity = 0.f;
	bool bTracer = false;

	UPROPERTY()
	TObjectPtr<UPointLightComponent> Flash;
};
