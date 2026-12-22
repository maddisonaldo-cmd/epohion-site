#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "BABoat.generated.h"

class ABAWorld;
class UAudioComponent;
class UCameraComponent;
class USoundWaveProcedural;
class USpringArmComponent;

/** Лодка, вид от третьего лица. */
UCLASS()
class ABABoat : public APawn
{
	GENERATED_BODY()

public:
	ABABoat();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void Hurt(float Amount);
	void ResetTo(const FVector& Loc);

	float Health = 100.f;
	float Boost = 1.f;          // запас ускорения 0..1
	float RedFlash = 0.f;
	float MouseScale = 1.f;
	bool bDriving = false;
	FVector Velocity = FVector::ZeroVector;

	UPROPERTY() TObjectPtr<ABAWorld> Sea;

private:
	void BuildHull();
	void Drive(class APlayerController* Player, float DeltaSeconds);
	void CheckSea();
	void EngineSound();

	UPROPERTY() TObjectPtr<USceneComponent> Hull;
	UPROPERTY() TObjectPtr<USpringArmComponent> Arm;
	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
	UPROPERTY() TObjectPtr<USoundWaveProcedural> EngineWave;
	UPROPERTY() TObjectPtr<UAudioComponent> EngineAudio;

	float Speed = 0.f;
	float Steer = 0.f;
	float WakeTimer = 0.f;
	float SmokeTimer = 0.f;
	float MouseIdle = 10.f;
	float EnginePhase = 0.f;
	float EngineNoise = 0.f;
	float CrashCooldown = 0.f;
	float Shake = 0.f;
};
