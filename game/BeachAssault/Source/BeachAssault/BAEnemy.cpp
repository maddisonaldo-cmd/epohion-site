#include "BAEnemy.h"
#include "BAConfig.h"
#include "BAFx.h"
#include "BAGameMode.h"
#include "BAHelpers.h"
#include "BASoldier.h"
#include "Components/CapsuleComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"

ABAEnemy::ABAEnemy()
{
	PrimaryActorTick.bCanEverTick = true;
	AutoPossessAI = EAutoPossessAI::Disabled;
	GetCapsuleComponent()->InitCapsuleSize(34.f, 90.f);

	UCharacterMovementComponent* Move = GetCharacterMovement();
	Move->bRunPhysicsWithNoController = true;  // двигаемся без ИИ-контроллера
	Move->MaxWalkSpeed = BACfg::EnemySpeed;
	Move->MaxStepHeight = 60.f;
	Move->JumpZVelocity = 520.f;
	Move->bOrientRotationToMovement = false;

	Body = CreateDefaultSubobject<USceneComponent>(TEXT("Body"));
	Body->SetupAttachment(GetCapsuleComponent());
	Body->SetRelativeLocation(FVector(0.f, 0.f, -90.f));
	LegL = CreateDefaultSubobject<USceneComponent>(TEXT("LegL"));
	LegL->SetupAttachment(Body);
	LegL->SetRelativeLocation(FVector(0.f, -11.f, 85.f));
	LegR = CreateDefaultSubobject<USceneComponent>(TEXT("LegR"));
	LegR->SetupAttachment(Body);
	LegR->SetRelativeLocation(FVector(0.f, 11.f, 85.f));
}

void ABAEnemy::BeginPlay()
{
	Super::BeginPlay();
	Health = BACfg::EnemyHealth;
	BuildBody();
}

void ABAEnemy::BuildBody()
{
	const FLinearColor Uniform = bRusher ? FLinearColor(0.10f, 0.085f, 0.07f) : FLinearColor(0.13f, 0.14f, 0.15f);
	const FLinearColor Trousers(0.075f, 0.08f, 0.085f);
	const FLinearColor Leather(0.04f, 0.025f, 0.015f);
	const FLinearColor Skin(0.45f, 0.27f, 0.18f);
	const FLinearColor Helmet(0.06f, 0.07f, 0.06f);
	const FLinearColor Metal(0.02f, 0.02f, 0.02f);
	const EBACollision Hit = EBACollision::HitBox;
	const FRotator None = FRotator::ZeroRotator;

	BA::AddPart(this, Body, EBAShape::Cube, FVector(0, 0, 116), FVector(27, 44, 62), Uniform, None, Hit);
	BA::AddPart(this, Body, EBAShape::Cube, FVector(0, 0, 88), FVector(29, 46, 9), Leather);
	BA::AddPart(this, Body, EBAShape::Cube, FVector(-20, 0, 120), FVector(16, 34, 40), Leather);
	UStaticMeshComponent* Head = BA::AddPart(this, Body, EBAShape::Sphere, FVector(2, 0, 163), FVector(27, 25, 30), Skin, None, Hit);
	UStaticMeshComponent* Hat = BA::AddPart(this, Body, EBAShape::Sphere, FVector(0, 0, 171), FVector(36, 34, 26), Helmet, None, Hit);
	Head->ComponentTags.Add(FName(TEXT("Head")));
	Hat->ComponentTags.Add(FName(TEXT("Head")));

	// Руки держат винтовку перед грудью
	BA::AddPart(this, Body, EBAShape::Cube, FVector(20, 22, 126), FVector(46, 12, 13), Uniform, FRotator(5, -20, 0), Hit);
	BA::AddPart(this, Body, EBAShape::Cube, FVector(26, -18, 126), FVector(54, 12, 13), Uniform, FRotator(5, 22, 0), Hit);
	BA::AddPart(this, Body, EBAShape::Cube, FVector(46, 8, 135), FVector(92, 5, 8), Leather);
	BA::AddPart(this, Body, EBAShape::Cylinder, FVector(100, 8, 137), FVector(3.5, 3.5, 44), Metal, FRotator(90, 0, 0));

	for (USceneComponent* Leg : { LegL.Get(), LegR.Get() })
	{
		BA::AddPart(this, Leg, EBAShape::Cube, FVector(0, 0, -37), FVector(19, 18, 76), Trousers, None, Hit);
		BA::AddPart(this, Leg, EBAShape::Cube, FVector(5, 0, -78), FVector(31, 17, 14), Leather);
	}
}

FVector ABAEnemy::GunTip() const
{
	return Body->GetComponentTransform().TransformPosition(FVector(125.0, 8.0, 137.0));
}

bool ABAEnemy::CanSee(const ABASoldier* Target) const
{
	FCollisionQueryParams Params;
	Params.AddIgnoredActor(this);
	Params.AddIgnoredActor(Target);
	FHitResult Block;
	// Смотрим от головы, чтобы ствол не «видел» сквозь стену
	const FVector From = Body->GetComponentTransform().TransformPosition(FVector(0.0, 0.0, 158.0));
	return !GetWorld()->LineTraceSingleByChannel(Block, From, Target->EyeLocation(), ECC_Visibility, Params);
}

void ABAEnemy::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	if (!IsAlive())
	{
		DeadFor += DeltaSeconds;
		const float Fall = FMath::Clamp(DeadFor / 0.45f, 0.f, 1.f);
		Body->SetRelativeRotation(FRotator(88.f * Fall * Fall, 0.f, 0.f));
		return;
	}

	// Провалился под карту или застрял в море — не блокируем прохождение
	if (GetActorLocation().Z < -900.0)
	{
		Die(FVector::ForwardVector);
		return;
	}

	ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>();
	ABASoldier* Target = Game ? Game->GetSoldier() : nullptr;
	if (!Target || Target->Health <= 0.f)
	{
		Animate(DeltaSeconds);
		return;
	}

	const FVector ToTarget = Target->GetActorLocation() - GetActorLocation();
	const float Dist = (float)ToTarget.Size2D();
	const bool bSees = Dist < 8500.f && CanSee(Target);
	SeenFor = bSees ? SeenFor + DeltaSeconds : 0.f;
	MoodLeft -= DeltaSeconds;

	switch (Mood)
	{
	case EMood::Running:
	{
		FVector Goal = Post;
		float StopAt = 70.f;
		if (bRusher)
		{
			Goal = Target->GetActorLocation();
			StopAt = 1100.f;
		}
		const float Left = (float)FVector::Dist2D(Goal, GetActorLocation());
		if (Left < StopAt && (!bRusher || bSees))
		{
			Mood = EMood::Shooting;
			MoodLeft = FMath::FRandRange(2.f, 3.5f);
			BurstLeft = 0;
			ShotTimer = FMath::FRandRange(0.3f, 0.8f);
		}
		else
		{
			Walk(Goal, DeltaSeconds);
			// Штурмовик по пути иногда останавливается пострелять
			if (bRusher && bSees && Dist < 4500.f && MoodLeft < -2.5f)
			{
				Mood = EMood::Shooting;
				MoodLeft = 1.6f;
				BurstLeft = 0;
				ShotTimer = 0.3f;
			}
		}
		break;
	}
	case EMood::Shooting:
		ShotTimer -= DeltaSeconds;
		if (bSees && SeenFor > 0.45f && ShotTimer <= 0.f)
		{
			if (BurstLeft <= 0)
			{
				BurstLeft = FMath::RandRange(2, 4);
			}
			ShootAt(Target);
			--BurstLeft;
			ShotTimer = BurstLeft > 0 ? 0.15f : FMath::FRandRange(0.9f, 1.8f);
		}
		if (MoodLeft <= 0.f)
		{
			Mood = bRusher ? EMood::Running : EMood::Hiding;
			MoodLeft = bRusher ? 0.f : FMath::FRandRange(0.9f, 2.2f);
		}
		break;
	case EMood::Hiding:
		if (MoodLeft <= 0.f)
		{
			Mood = EMood::Shooting;
			MoodLeft = FMath::FRandRange(2.2f, 4.f);
			ShotTimer = FMath::FRandRange(0.3f, 0.8f);
			// Долго не видит игрока — идёт искать его сам
			if (!bSees && FMath::FRand() < 0.2f)
			{
				bRusher = true;
			}
		}
		break;
	}

	const FVector Look = (Mood == EMood::Running && !GetVelocity().IsNearlyZero(50.0)) ? GetVelocity() : ToTarget;
	FRotator Wanted(0.0, Look.Rotation().Yaw, 0.0);
	SetActorRotation(FMath::RInterpTo(GetActorRotation(), Wanted, DeltaSeconds, 8.f));
	Animate(DeltaSeconds);
}

void ABAEnemy::Walk(const FVector& Goal, float DeltaSeconds)
{
	const FVector Dir = (Goal - GetActorLocation()).GetSafeNormal2D();
	FVector Wish = Dir;

	// Упёрся в препятствие — прыгаем и обходим сбоку
	StuckFor = GetVelocity().Size2D() < 70.0 ? StuckFor + DeltaSeconds : 0.f;
	if (StuckFor > 0.5f)
	{
		StuckFor = 0.f;
		DodgeLeft = FMath::FRandRange(0.7f, 1.3f);
		DodgeSide = FMath::RandBool() ? 1.f : -1.f;
		Jump();
	}
	if (DodgeLeft > 0.f)
	{
		DodgeLeft -= DeltaSeconds;
		Wish = (Dir * 0.25 + FVector(-Dir.Y, Dir.X, 0.0) * DodgeSide).GetSafeNormal();
	}
	AddMovementInput(Wish);
}

void ABAEnemy::ShootAt(ABASoldier* Target)
{
	const FVector From = GunTip();
	const FVector Aim = Target->EyeLocation() - FVector(0.0, 0.0, 25.0);
	const float Dist = (float)FVector::Dist(From, Aim);

	float Chance = FMath::Clamp(BACfg::EnemyBestAccuracy * (1.f - Dist / 9500.f), 0.08f, BACfg::EnemyBestAccuracy);
	if (Target->GetVelocity().Size2D() > 350.0)
	{
		Chance *= 0.6f;
	}
	if (Target->IsLow())
	{
		Chance *= 0.75f;
	}

	ABAFx::Play(GetWorld(), EBAFx::Muzzle, From);
	BA::PlaySfx(GetWorld(), EBASfx::EnemyRifle, From, 0.8f);

	if (FMath::FRand() < Chance)
	{
		ABAFx::Tracer(GetWorld(), From, Aim, FLinearColor(1.f, 0.35f, 0.1f));
		Target->Hurt(BACfg::EnemyDamage);
	}
	else
	{
		// Промах: пуля проходит рядом и бьёт в песок
		const FVector Miss = Aim + FMath::VRand() * FMath::FRandRange(70.f, 170.f);
		const FVector End = Miss + (Miss - From).GetSafeNormal() * 2500.0;
		FCollisionQueryParams Params;
		Params.AddIgnoredActor(this);
		Params.AddIgnoredActor(Target);
		FHitResult Block;
		const bool bHit = GetWorld()->LineTraceSingleByChannel(Block, From, End, ECC_Visibility, Params);
		const FVector Stop = bHit ? FVector(Block.ImpactPoint) : End;
		ABAFx::Tracer(GetWorld(), From, Stop, FLinearColor(1.f, 0.35f, 0.1f));
		if (bHit)
		{
			ABAFx::Play(GetWorld(), EBAFx::Dirt, Stop);
		}
	}
}

void ABAEnemy::Animate(float DeltaSeconds)
{
	Crouched = FMath::FInterpConstantTo(Crouched, Mood == EMood::Hiding ? 1.f : 0.f, DeltaSeconds, 4.f);
	Body->SetRelativeLocation(FVector(0.f, 0.f, -90.f - 72.f * Crouched));

	const float Speed = (float)GetVelocity().Size2D();
	StepTime += DeltaSeconds * Speed * 0.022f;
	const float Swing = FMath::Sin(StepTime) * 38.f * FMath::Clamp(Speed / 300.f, 0.f, 1.f);
	LegL->SetRelativeRotation(FRotator(Swing + 75.f * Crouched, 0.f, 0.f));
	LegR->SetRelativeRotation(FRotator(-Swing + 75.f * Crouched, 0.f, 0.f));
}

void ABAEnemy::Hurt(float Amount, const FVector& FromDir)
{
	if (!IsAlive())
	{
		return;
	}
	Health -= Amount;
	if (Health <= 0.f)
	{
		Die(FromDir);
	}
}

void ABAEnemy::Die(const FVector& FromDir)
{
	Health = 0.f;
	Crouched = 0.f;
	// Поворачиваемся лицом к выстрелу, чтобы упасть назад
	SetActorRotation(FRotator(0.0, (-FromDir).Rotation().Yaw, 0.0));
	Body->SetRelativeLocation(FVector(0.f, 0.f, -84.f));

	TArray<UStaticMeshComponent*> Parts;
	GetComponents(Parts);
	for (UStaticMeshComponent* Part : Parts)
	{
		Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
	// Тело остаётся лежать, но больше не мешает ходить
	GetCapsuleComponent()->SetCollisionResponseToChannel(ECC_Pawn, ECR_Ignore);
	SetLifeSpan(9.f);

	if (ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>())
	{
		Game->OnEnemyKilled();
	}
}
