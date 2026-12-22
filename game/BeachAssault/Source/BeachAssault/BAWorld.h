#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BAHelpers.h"
#include "BAWorld.generated.h"

class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class UPostProcessComponent;
class UProceduralMeshComponent;
class USkyAtmosphereComponent;
class USkyLightComponent;

/** Место за укрытием, где может стоять враг. */
struct FBACover
{
	FVector Spot = FVector::ZeroVector;
	TWeakObjectPtr<AActor> User;
};

/** Предмет на воде: мина, остов корабля или ремкомплект. */
struct FBASeaObject
{
	enum class EKind : uint8 { Mine, Wreck, Repair };
	EKind Kind = EKind::Mine;
	FVector2D Pos = FVector2D::ZeroVector;
	float Radius = 100.f;
	bool bActive = true;
	USceneComponent* Root = nullptr;
};

/** Строит всю карту из кода: берега, море, небо, укрытия, мины. */
UCLASS()
class ABAWorld : public AActor
{
	GENERATED_BODY()

public:
	ABAWorld();
	virtual void Tick(float DeltaSeconds) override;

	void Build();
	void OpenBarrier(int32 Zone);
	void ResetSea();
	void HideSeaObject(FBASeaObject& Item);

	static float BarrierX(int32 Zone);
	FVector ReinforcementSpot(int32 Zone) const;

	/** Укрытия рубежей: индекс NumZones — оборона причала. */
	TArray<FBACover> Covers[7];
	TArray<FBASeaObject> SeaObjects;
	TArray<FVector> ShoreGuns;

private:
	void BuildLand(int32 FirstSection, float X0, float X1, float Y0, float Y1, float Step, bool bCollision);
	void BuildWater();
	void UpdateWater();
	void BuildZone(int32 Zone, FRandomStream& Rand);
	void BuildPier();
	void BuildSea(FRandomStream& Rand);
	void BuildFarShore();

	UStaticMeshComponent* Prop(EBAShape Shape, const FVector& Loc, const FVector& Size, const FLinearColor& Color,
		const FRotator& Rot = FRotator::ZeroRotator, EBACollision Collision = EBACollision::Solid);
	void Sandbags(const FVector& Ground, float Yaw, float Length);
	void Hedgehog(const FVector& Ground, float Yaw, TArray<USceneComponent*>* Out);
	void BurnedTank(const FVector& Ground, float Yaw);
	void Blockhouse(const FVector& Ground, float Yaw);
	void BurnedTree(const FVector& Ground, FRandomStream& Rand);
	void Crates(const FVector& Ground, float Yaw);

	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY() TObjectPtr<USkyAtmosphereComponent> Atmosphere;
	UPROPERTY() TObjectPtr<USkyLightComponent> Sky;
	UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Fog;
	UPROPERTY() TObjectPtr<UPostProcessComponent> Post;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Land;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> Water;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> FarWater;

	TArray<USceneComponent*> Barriers[6];
	TArray<FVector> Fires;
	float SmokeTimer = 0.f;
	float AmbientTimer = 3.f;
	bool bBuilt = false;

	TArray<FVector> WaterVerts;
	TArray<FVector> WaterNormals;
	TArray<FVector2D> WaterUVs;
};
