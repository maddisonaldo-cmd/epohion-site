#include "BASoldier.h"
#include "BAConfig.h"
#include "BAEnemy.h"
#include "BAFx.h"
#include "BAGameMode.h"
#include "BAGrenade.h"
#include "BAHelpers.h"
#include "Camera/CameraComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"

ABASoldier::ABASoldier()
{
	PrimaryActorTick.bCanEverTick = true;
	GetCapsuleComponent()->InitCapsuleSize(34.f, 90.f);
	bUseControllerRotationYaw = true;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(GetCapsuleComponent());
	Camera->SetRelativeLocation(FVector(0.f, 0.f, 64.f));
	Camera->bUsePawnControlRotation = true;
	Camera->SetFieldOfView(90.f);

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->MaxWalkSpeed = BACfg::WalkSpeed;
	Move->MaxWalkSpeedCrouched = 220.f;
	Move->JumpZVelocity = 460.f;
	Move->AirControl = 0.25f;
	Move->MaxStepHeight = 60.f;
	Move->SetCrouchedHalfHeight(55.f);
	Move->GetNavAgentPropertiesRef().bCanCrouch = true;
	Move->bCanWalkOffLedgesWhenCrouching = true;
}

void ABASoldier::BeginPlay()
{
	Super::BeginPlay();
	Health = BACfg::PlayerHealth;
	Mag = BACfg::MagSize;
	Ammo = BACfg::StartAmmo;
	Grenades = BACfg::StartGrenades;
	BuildRifle();
}

void ABASoldier::BuildRifle()
{
	Rifle = NewObject<USceneComponent>(this);
	Rifle->SetMobility(EComponentMobility::Movable);
	Rifle->SetupAttachment(Camera);
	Rifle->RegisterComponent();

	const FLinearColor Metal(0.035f, 0.035f, 0.04f);
	const FLinearColor Wood(0.2f, 0.095f, 0.035f);
	const FLinearColor Sleeve(0.12f, 0.14f, 0.07f);
	const FLinearColor Skin(0.42f, 0.25f, 0.17f);

	auto Part = [&](EBAShape Shape, const FVector& Loc, const FVector& Size, const FLinearColor& Color, const FRotator& Rot)
	{
		UStaticMeshComponent* Made = BA::AddPart(this, Rifle, Shape, Loc, Size, Color, Rot);
		Made->SetCastShadow(false);
	};
	const FRotator None = FRotator::ZeroRotator;
	Part(EBAShape::Cube, FVector(0, 0, 0), FVector(34, 4.5, 7), Metal, None);                    // ствольная коробка
	Part(EBAShape::Cube, FVector(28, 0, 0.5), FVector(26, 5, 5), Wood, None);                     // цевьё
	Part(EBAShape::Cylinder, FVector(50, 0, 1.5), FVector(2.4, 2.4, 34), Metal, FRotator(90, 0, 0)); // ствол
	Part(EBAShape::Cylinder, FVector(68, 0, 1.5), FVector(3.6, 3.6, 7), Metal, FRotator(90, 0, 0));
	Part(EBAShape::Cube, FVector(-27, 0, -3), FVector(26, 4, 9), Wood, FRotator(8, 0, 0));          // приклад
	Part(EBAShape::Cube, FVector(-8, 0, -8), FVector(5, 3.6, 11), Wood, FRotator(-18, 0, 0));      // рукоять
	Part(EBAShape::Cube, FVector(9, 0, -11), FVector(7, 3, 17), Metal, FRotator(14, 0, 0));        // магазин
	Part(EBAShape::Cube, FVector(60, 0, 5.4), FVector(1, 0.7, 5), Metal, None);                   // мушка
	Part(EBAShape::Cube, FVector(4, 1.5, 4.6), FVector(2, 1, 2.6), Metal, None);                  // целик
	Part(EBAShape::Cube, FVector(4, -1.5, 4.6), FVector(2, 1, 2.6), Metal, None);
	Part(EBAShape::Sphere, FVector(26, -1, -4), FVector(10, 9, 8), Skin, None);                   // руки
	Part(EBAShape::Sphere, FVector(-9, 1, -8), FVector(9, 8, 10), Skin, None);
	Part(EBAShape::Cylinder, FVector(6, -13, -17), FVector(10, 10, 44), Sleeve, FRotator(-55, -30, 0));
	Part(EBAShape::Cylinder, FVector(-26, 7, -18), FVector(10, 10, 36), Sleeve, FRotator(-60, 15, 0));

	Muzzle = NewObject<USceneComponent>(this);
	Muzzle->SetMobility(EComponentMobility::Movable);
	Muzzle->SetupAttachment(Rifle);
	Muzzle->SetRelativeLocation(FVector(76.f, 0.f, 1.5f));
	Muzzle->RegisterComponent();
	UpdateRifle(0.f);
}

FVector ABASoldier::EyeLocation() const
{
	return Camera->GetComponentLocation();
}

bool ABASoldier::IsLow() const
{
	return GetCapsuleComponent()->GetScaledCapsuleHalfHeight() < 75.f;
}

bool ABASoldier::NeedsSupplies() const
{
	return Ammo < BACfg::StartAmmo || Grenades < BACfg::StartGrenades || Health < BACfg::PlayerHealth;
}

void ABASoldier::Resupply()
{
	Ammo = FMath::Max(Ammo, BACfg::StartAmmo);
	Grenades = FMath::Max(Grenades, BACfg::StartGrenades);
	Health = BACfg::PlayerHealth;
	BA::PlaySfx2D(GetWorld(), EBASfx::Pickup, 0.7f);
}

void ABASoldier::Hurt(float Amount)
{
	if (Health <= 0.f)
	{
		return;
	}
	Health -= Amount;
	SinceHurt = 0.f;
	RedFlash = FMath::Min(1.f, RedFlash + 0.35f + Amount / 60.f);
	BA::PlaySfx2D(GetWorld(), EBASfx::Hurt, 0.7f);
	if (Health <= 0.f)
	{
		Health = 0.f;
		if (ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>())
		{
			Game->OnPlayerKilled();
		}
	}
}

void ABASoldier::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	HitMarker = FMath::Max(0.f, HitMarker - DeltaSeconds);
	RedFlash = FMath::Max(0.f, RedFlash - DeltaSeconds * 1.6f);
	SinceHurt += DeltaSeconds;

	APlayerController* Player = Cast<APlayerController>(GetController());
	if (Health > 0.f && Player)
	{
		if (SinceHurt > BACfg::RegenDelay)
		{
			Health = FMath::Min(BACfg::PlayerHealth, Health + BACfg::RegenPerSecond * DeltaSeconds);
		}
		BA::MouseLook(Player, MouseScale * FMath::Lerp(1.f, 0.6f, AimAlpha));
		HandleMovement(Player, DeltaSeconds);
		HandleWeapon(Player, DeltaSeconds);
	}

	// Плавная высота глаз при приседании; после гибели камера падает на землю
	const float WantedEye = Health <= 0.f ? 25.f : (IsLow() ? 92.f : 154.f);
	EyeHeight = FMath::FInterpTo(EyeHeight, WantedEye, DeltaSeconds, 11.f);
	Camera->SetRelativeLocation(FVector(0.f, 0.f, EyeHeight - GetCapsuleComponent()->GetScaledCapsuleHalfHeight()));
	Camera->SetFieldOfView(FMath::Lerp(90.f, 58.f, AimAlpha));
	UpdateRifle(DeltaSeconds);
}

void ABASoldier::HandleMovement(APlayerController* Player, float DeltaSeconds)
{
	const float Ahead = (Player->IsInputKeyDown(EKeys::W) ? 1.f : 0.f) - (Player->IsInputKeyDown(EKeys::S) ? 1.f : 0.f);
	const float Side = (Player->IsInputKeyDown(EKeys::D) ? 1.f : 0.f) - (Player->IsInputKeyDown(EKeys::A) ? 1.f : 0.f);

	const FRotationMatrix Axes(FRotator(0.0, Player->GetControlRotation().Yaw, 0.0));
	const FVector Wish = (Axes.GetUnitAxis(EAxis::X) * Ahead + Axes.GetUnitAxis(EAxis::Y) * Side).GetClampedToMaxSize(1.0);
	AddMovementInput(Wish);

	bSprinting = Ahead > 0.f && Player->IsInputKeyDown(EKeys::LeftShift) && AimAlpha < 0.2f && ReloadLeft <= 0.f
		&& !Player->IsInputKeyDown(EKeys::LeftMouseButton);
	GetCharacterMovement()->MaxWalkSpeed = bSprinting ? BACfg::SprintSpeed
		: FMath::Lerp(BACfg::WalkSpeed, 260.f, AimAlpha);

	if (Player->IsInputKeyDown(EKeys::C) || Player->IsInputKeyDown(EKeys::LeftControl))
	{
		Crouch();
	}
	else
	{
		UnCrouch();
	}
	if (Player->WasInputKeyJustPressed(EKeys::SpaceBar))
	{
		Jump();
	}
	else if (Player->WasInputKeyJustReleased(EKeys::SpaceBar))
	{
		StopJumping();
	}

	const float Speed = (float)GetVelocity().Size2D();
	if (GetCharacterMovement()->IsMovingOnGround())
	{
		BobTime += DeltaSeconds * Speed * 0.017f;
	}
}

void ABASoldier::HandleWeapon(APlayerController* Player, float DeltaSeconds)
{
	const bool bAim = Player->IsInputKeyDown(EKeys::RightMouseButton) && ReloadLeft <= 0.f;
	AimAlpha = FMath::FInterpConstantTo(AimAlpha, bAim ? 1.f : 0.f, DeltaSeconds, 6.f);
	Cooldown -= DeltaSeconds;

	if (ReloadLeft > 0.f)
	{
		ReloadLeft -= DeltaSeconds;
		if (ReloadLeft <= 0.f)
		{
			const int32 Taken = FMath::Min(BACfg::MagSize - Mag, Ammo);
			Mag += Taken;
			Ammo -= Taken;
		}
		return;
	}

	if (Player->WasInputKeyJustPressed(EKeys::R))
	{
		StartReload();
		return;
	}
	if (Player->WasInputKeyJustPressed(EKeys::G))
	{
		ThrowGrenade();
	}
	if (Player->IsInputKeyDown(EKeys::LeftMouseButton) && Cooldown <= 0.f)
	{
		if (Mag > 0)
		{
			Fire();
		}
		else
		{
			Cooldown = 0.3f;
			BA::PlaySfx2D(GetWorld(), EBASfx::Empty, 0.6f);
			StartReload();
		}
	}
}

void ABASoldier::StartReload()
{
	if (Mag < BACfg::MagSize && Ammo > 0)
	{
		ReloadLeft = 1.7f;
		BA::PlaySfx2D(GetWorld(), EBASfx::Reload, 0.6f);
	}
}

void ABASoldier::Fire()
{
	--Mag;
	Cooldown = BACfg::ShotInterval;
	Kick = 1.f;

	const float MoveSpread = (float)GetVelocity().Size2D() / BACfg::SprintSpeed;
	const float SpreadDeg = FMath::Lerp(1.4f + MoveSpread * 1.6f, 0.2f + MoveSpread * 0.4f, AimAlpha);
	const FVector Start = Camera->GetComponentLocation();
	const FVector Dir = FMath::VRandCone(GetControlRotation().Vector(), FMath::DegreesToRadians(SpreadDeg));
	const FVector End = Start + Dir * 30000.0;

	FCollisionQueryParams Params;
	Params.AddIgnoredActor(this);
	FHitResult Shot;
	const bool bHit = GetWorld()->LineTraceSingleByChannel(Shot, Start, End, ECC_Visibility, Params);
	const FVector Target = bHit ? FVector(Shot.ImpactPoint) : End;

	const FVector Tip = Muzzle->GetComponentLocation();
	ABAFx::Play(GetWorld(), EBAFx::Muzzle, Tip);
	ABAFx::Tracer(GetWorld(), Tip, Target, FLinearColor(1.f, 0.8f, 0.3f));
	BA::PlaySfx2D(GetWorld(), EBASfx::Rifle, 0.55f);

	if (bHit)
	{
		if (ABAEnemy* Enemy = Cast<ABAEnemy>(Shot.GetActor()))
		{
			const bool bHead = Shot.GetComponent() && Shot.GetComponent()->ComponentHasTag(FName(TEXT("Head")));
			Enemy->Hurt(BACfg::RifleDamage * (bHead ? BACfg::HeadMultiplier : 1.f), Dir);
			HitMarker = 0.15f;
			bLastHitWasHead = bHead;
			BA::PlaySfx2D(GetWorld(), EBASfx::Hit, 0.6f);
			ABAFx::Play(GetWorld(), EBAFx::Blood, Target);
		}
		else
		{
			ABAFx::Play(GetWorld(), EBAFx::Dirt, Target);
		}
	}

	if (AController* Brain = GetController())
	{
		FRotator View = Brain->GetControlRotation();
		View.Pitch = FMath::Min(FRotator::NormalizeAxis(View.Pitch) + FMath::Lerp(0.42f, 0.26f, AimAlpha), 85.0);
		View.Yaw += FMath::FRandRange(-0.16f, 0.16f);
		Brain->SetControlRotation(View);
	}
}

void ABASoldier::ThrowGrenade()
{
	if (Grenades <= 0)
	{
		return;
	}
	--Grenades;
	const FVector Dir = GetControlRotation().Vector();
	const FVector Start = Camera->GetComponentLocation() + Dir * 60.0;
	if (ABAGrenade* Grenade = GetWorld()->SpawnActor<ABAGrenade>(ABAGrenade::StaticClass(), Start, FRotator::ZeroRotator))
	{
		Grenade->Velocity = Dir * 1700.0 + FVector(0.0, 0.0, 420.0) + GetVelocity() * 0.5;
	}
}

void ABASoldier::UpdateRifle(float DeltaSeconds)
{
	if (!Rifle)
	{
		return;
	}
	Kick = FMath::FInterpTo(Kick, 0.f, DeltaSeconds, 14.f);

	const FVector Hip(38.0, 15.0, -17.0);
	const FVector Aimed(30.0, 0.0, -7.4);
	FVector Loc = FMath::Lerp(Hip, Aimed, (double)AimAlpha);
	FRotator Rot(0.0, FMath::Lerp(-1.5f, 0.f, AimAlpha), 0.0);

	const float BobSize = (bSprinting ? 2.4f : 1.f) * FMath::Lerp(1.f, 0.12f, AimAlpha);
	Loc.Y += FMath::Sin(BobTime) * BobSize;
	Loc.Z -= FMath::Abs(FMath::Cos(BobTime)) * BobSize;
	Loc.X -= Kick * 4.5f;
	Rot.Pitch += Kick * FMath::Lerp(2.5f, 0.6f, AimAlpha);

	if (bSprinting)
	{
		Rot.Yaw -= 28.0;
		Rot.Pitch -= 12.0;
	}
	if (ReloadLeft > 0.f)
	{
		const float Dip = FMath::Sin(PI * FMath::Clamp(ReloadLeft / 1.7f, 0.f, 1.f));
		Loc.Z -= Dip * 12.f;
		Rot.Pitch += Dip * 24.f;
		Rot.Roll -= Dip * 30.f;
	}
	Rifle->SetRelativeLocationAndRotation(Loc, Rot);
	Rifle->SetVisibility(Health > 0.f, true);
}
