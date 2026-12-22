#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BAEnemy.generated.h"

class ABASoldier;

/** Враг: бежит к укрытию, прячется, высовывается и стреляет. Некоторые идут в атаку. */
UCLASS()
class ABAEnemy : public ACharacter
{
	GENERATED_BODY()

public:
	ABAEnemy();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void Hurt(float Amount, const FVector& FromDir);
	bool IsAlive() const { return Health > 0.f; }

	FVector Post = FVector::ZeroVector;  // точка за укрытием
	bool bRusher = false;                // штурмовик: сближается с игроком

private:
	enum class EMood : uint8 { Running, Hiding, Shooting };

	void BuildBody();
	void Die(const FVector& FromDir);
	void Walk(const FVector& Goal, float DeltaSeconds);
	bool CanSee(const ABASoldier* Target) const;
	void ShootAt(ABASoldier* Target);
	void Animate(float DeltaSeconds);
	FVector GunTip() const;

	float Health = 100.f;
	EMood Mood = EMood::Running;
	float MoodLeft = 0.f;
	float ShotTimer = 0.f;
	int32 BurstLeft = 0;
	float SeenFor = 0.f;
	float StepTime = 0.f;
	float StuckFor = 0.f;
	float DodgeLeft = 0.f;
	float DodgeSide = 1.f;
	float DeadFor = 0.f;
	float Crouched = 0.f;   // 0 — стоит, 1 — спрятался

	UPROPERTY() TObjectPtr<USceneComponent> Body;
	UPROPERTY() TObjectPtr<USceneComponent> LegL;
	UPROPERTY() TObjectPtr<USceneComponent> LegR;
};
