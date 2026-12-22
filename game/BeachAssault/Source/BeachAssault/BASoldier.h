#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BASoldier.generated.h"

class UCameraComponent;

/** Игрок: вид от первого лица, винтовка и гранаты. */
UCLASS()
class ABASoldier : public ACharacter
{
	GENERATED_BODY()

public:
	ABASoldier();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void Hurt(float Amount);
	void Resupply();
	bool NeedsSupplies() const;
	FVector EyeLocation() const;
	bool IsLow() const;          // присел

	float Health = 100.f;
	int32 Mag = 0;
	int32 Ammo = 0;
	int32 Grenades = 0;
	float ReloadLeft = 0.f;
	float HitMarker = 0.f;      // > 0 — показать отметку попадания
	bool bLastHitWasHead = false;
	float RedFlash = 0.f;       // краснота экрана после попадания
	float AimAlpha = 0.f;       // 0 — от бедра, 1 — прицеливание
	float MouseScale = 1.f;

private:
	void BuildRifle();
	void HandleMovement(class APlayerController* Player, float DeltaSeconds);
	void HandleWeapon(class APlayerController* Player, float DeltaSeconds);
	void UpdateRifle(float DeltaSeconds);
	void Fire();
	void ThrowGrenade();
	void StartReload();

	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
	UPROPERTY() TObjectPtr<USceneComponent> Rifle;
	UPROPERTY() TObjectPtr<USceneComponent> Muzzle;

	float Cooldown = 0.f;
	float SinceHurt = 100.f;
	float EyeHeight = 154.f;
	float Kick = 0.f;
	float BobTime = 0.f;
	bool bSprinting = false;
};
