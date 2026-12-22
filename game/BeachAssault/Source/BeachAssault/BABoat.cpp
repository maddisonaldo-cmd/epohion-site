#include "BABoat.h"
#include "BAConfig.h"
#include "BAFx.h"
#include "BAGameMode.h"
#include "BAHelpers.h"
#include "BAWorld.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWaveProcedural.h"

ABABoat::ABABoat()
{
	PrimaryActorTick.bCanEverTick = true;
	AutoPossessAI = EAutoPossessAI::Disabled;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));

	Hull = CreateDefaultSubobject<USceneComponent>(TEXT("Hull"));
	Hull->SetupAttachment(RootComponent);

	Arm = CreateDefaultSubobject<USpringArmComponent>(TEXT("Arm"));
	Arm->SetupAttachment(RootComponent);
	Arm->SetRelativeLocation(FVector(0.f, 0.f, 200.f));
	Arm->TargetArmLength = 1250.f;
	Arm->SocketOffset = FVector(0.f, 0.f, 150.f);
	Arm->bUsePawnControlRotation = true;
	Arm->bDoCollisionTest = false;
	Arm->bEnableCameraLag = true;
	Arm->CameraLagSpeed = 9.f;

	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(Arm);
	Camera->SetFieldOfView(85.f);
}

void ABABoat::BeginPlay()
{
	Super::BeginPlay();
	Health = BACfg::BoatHealth;
	BuildHull();
}

void ABABoat::BuildHull()
{
	const FLinearColor Side(0.13f, 0.17f, 0.15f);
	const FLinearColor Deck(0.2f, 0.12f, 0.06f);
	const FLinearColor Steel(0.08f, 0.085f, 0.09f);
	const FLinearColor Stripe(0.65f, 0.6f, 0.5f);
	const FLinearColor Uniform(0.12f, 0.14f, 0.07f);
	const FLinearColor Skin(0.42f, 0.25f, 0.17f);
	const FLinearColor Glass(0.02f, 0.05f, 0.06f);
	const FRotator None = FRotator::ZeroRotator;

	auto Part = [&](EBAShape Shape, const FVector& Loc, const FVector& Size, const FLinearColor& Color, const FRotator& Rot)
	{
		BA::AddPart(this, Hull, Shape, Loc, Size, Color, Rot);
	};

	// Корпус
	Part(EBAShape::Cube, FVector(-30, 0, 10), FVector(560, 230, 60), Side, None);
	Part(EBAShape::Cube, FVector(-30, 0, 42), FVector(540, 210, 8), Deck, None);
	Part(EBAShape::Cube, FVector(-30, 116, 62), FVector(560, 14, 84), Side, FRotator(0, 0, -9));
	Part(EBAShape::Cube, FVector(-30, -116, 62), FVector(560, 14, 84), Side, FRotator(0, 0, 9));
	Part(EBAShape::Cube, FVector(-30, 126, 96), FVector(560, 10, 10), Stripe, None);
	Part(EBAShape::Cube, FVector(-30, -126, 96), FVector(560, 10, 10), Stripe, None);
	Part(EBAShape::Cube, FVector(-308, 0, 58), FVector(14, 236, 92), Side, None);
	// Нос: два борта сходятся клином
	Part(EBAShape::Cube, FVector(330, 60, 62), FVector(200, 14, 92), Side, FRotator(8, -34, 0));
	Part(EBAShape::Cube, FVector(330, -60, 62), FVector(200, 14, 92), Side, FRotator(8, 34, 0));
	Part(EBAShape::Cube, FVector(290, 0, 40), FVector(150, 150, 50), Deck, FRotator(0, 45, 0));
	Part(EBAShape::Cube, FVector(400, 0, 92), FVector(24, 24, 70), Stripe, FRotator(0, 45, 0));
	// Рубка
	Part(EBAShape::Cube, FVector(60, 0, 95), FVector(24, 170, 100), Steel, None);
	Part(EBAShape::Cube, FVector(52, 0, 163), FVector(6, 160, 42), Glass, FRotator(12, 0, 0));
	Part(EBAShape::Cylinder, FVector(30, 0, 120), FVector(46, 46, 5), Steel, FRotator(65, 0, 0));
	// Мотор и груз
	Part(EBAShape::Cube, FVector(-335, 0, 92), FVector(62, 70, 90), Steel, None);
	Part(EBAShape::Cube, FVector(-345, 0, 142), FVector(50, 56, 14), FLinearColor(0.5f, 0.05f, 0.03f), None);
	Part(EBAShape::Cylinder, FVector(-345, 0, 0), FVector(18, 18, 120), Steel, None);
	Part(EBAShape::Cube, FVector(-190, 65, 72), FVector(90, 70, 56), Deck, FRotator(0, 12, 0));
	Part(EBAShape::Cylinder, FVector(-210, -60, 80), FVector(54, 54, 76), Uniform, None);
	// Солдат у штурвала
	Part(EBAShape::Cube, FVector(-22, -13, 82), FVector(20, 18, 76), Uniform * 0.7f, None);
	Part(EBAShape::Cube, FVector(-22, 13, 82), FVector(20, 18, 76), Uniform * 0.7f, None);
	Part(EBAShape::Cube, FVector(-20, 0, 148), FVector(28, 46, 60), Uniform, FRotator(-6, 0, 0));
	Part(EBAShape::Cube, FVector(2, 24, 146), FVector(52, 13, 13), Uniform, FRotator(-22, -8, 0));
	Part(EBAShape::Cube, FVector(2, -24, 146), FVector(52, 13, 13), Uniform, FRotator(-22, 8, 0));
	Part(EBAShape::Sphere, FVector(-15, 0, 196), FVector(27, 25, 30), Skin, None);
	Part(EBAShape::Sphere, FVector(-18, 0, 204), FVector(37, 35, 26), Uniform * 0.6f, None);
}

void ABABoat::ResetTo(const FVector& Loc)
{
	SetActorLocationAndRotation(Loc, FRotator(0.f, 90.f, 0.f));
	Health = BACfg::BoatHealth;
	Boost = 1.f;
	Speed = 0.f;
	Steer = 0.f;
	RedFlash = 0.f;
	Shake = 0.f;
	Velocity = FVector::ZeroVector;
	Hull->SetVisibility(true, true);
}

void ABABoat::Hurt(float Amount)
{
	if (Health <= 0.f || !bDriving)
	{
		return;
	}
	Health = FMath::Max(0.f, Health - Amount);
	RedFlash = FMath::Min(1.f, RedFlash + 0.15f + Amount / 40.f);
	Shake = FMath::Min(1.f, Shake + Amount / 25.f);
	BA::PlaySfx2D(GetWorld(), EBASfx::Hurt, 0.5f);
	if (Health <= 0.f)
	{
		bDriving = false;
		ABAFx::Play(GetWorld(), EBAFx::Explosion, GetActorLocation() + FVector(0.0, 0.0, 80.0));
		ABAFx::Play(GetWorld(), EBAFx::BigSplash, GetActorLocation());
		BA::PlaySfx2D(GetWorld(), EBASfx::Explosion, 1.f);
		Hull->SetVisibility(false, true);
		if (ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>())
		{
			Game->OnBoatDestroyed();
		}
	}
}

void ABABoat::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	RedFlash = FMath::Max(0.f, RedFlash - DeltaSeconds * 1.4f);
	Shake = FMath::Max(0.f, Shake - DeltaSeconds * 1.8f);
	CrashCooldown -= DeltaSeconds;

	APlayerController* Player = Cast<APlayerController>(GetController());
	if (Player && bDriving)
	{
		Drive(Player, DeltaSeconds);
		CheckSea();
		EngineSound();
	}
	else
	{
		Velocity = FVector::ZeroVector;
		if (Player)
		{
			BA::MouseLook(Player, MouseScale);
		}
	}
	if (EngineAudio && !bDriving)
	{
		EngineAudio->Stop();
		EngineAudio = nullptr;
	}

	// Качка: берём высоту волны под носом, кормой и бортами
	const float Time = GetWorld()->GetTimeSeconds();
	const FVector Loc = GetActorLocation();
	const FVector Ahead = GetActorForwardVector() * 300.0;
	const FVector Side = GetActorRightVector() * 120.0;
	auto Wave = [Time](const FVector& At) { return BA::WaveHeight((float)At.X, (float)At.Y, Time); };
	const float Bow = Wave(Loc + Ahead);
	const float Stern = Wave(Loc - Ahead);
	const float Right = Wave(Loc + Side);
	const float Left = Wave(Loc - Side);
	const float Fast = FMath::Clamp(Speed / BACfg::BoatSpeed, 0.f, 1.4f);

	SetActorLocation(FVector(Loc.X, Loc.Y, FMath::FInterpTo((float)Loc.Z, (Bow + Stern) * 0.5f + 12.f, DeltaSeconds, 6.f)));
	const float Pitch = FMath::RadiansToDegrees(FMath::Atan2(Bow - Stern, 600.f)) + Fast * 5.f;
	const float Roll = FMath::RadiansToDegrees(FMath::Atan2(Left - Right, 240.f)) * 0.6f + Steer * Fast * 11.f;
	Hull->SetRelativeRotation(FMath::RInterpTo(Hull->GetRelativeRotation(), FRotator(Pitch, 0.f, Roll), DeltaSeconds, 5.f));
	Camera->SetRelativeRotation(FRotator(FMath::FRandRange(-1.f, 1.f) * Shake * 1.6f, FMath::FRandRange(-1.f, 1.f) * Shake * 1.6f, 0.f));
}

void ABABoat::Drive(APlayerController* Player, float DeltaSeconds)
{
	const float Throttle = (Player->IsInputKeyDown(EKeys::W) ? 1.f : 0.f) - (Player->IsInputKeyDown(EKeys::S) ? 1.f : 0.f);
	const float Turn = (Player->IsInputKeyDown(EKeys::D) ? 1.f : 0.f) - (Player->IsInputKeyDown(EKeys::A) ? 1.f : 0.f);
	const bool bBoosting = Throttle > 0.f && Boost > 0.02f && Player->IsInputKeyDown(EKeys::LeftShift);
	Boost = FMath::Clamp(Boost + (bBoosting ? -0.33f : 0.12f) * DeltaSeconds, 0.f, 1.f);

	const float TopSpeed = bBoosting ? BACfg::BoatBoostSpeed : BACfg::BoatSpeed;
	const float Wanted = Throttle > 0.f ? TopSpeed : (Throttle < 0.f ? -450.f : 0.f);
	const float Change = Throttle < 0.f ? 1300.f : (Throttle > 0.f ? 900.f : 350.f);
	Speed = FMath::FInterpConstantTo(Speed, Wanted, DeltaSeconds, Change);
	Steer = FMath::FInterpTo(Steer, Turn, DeltaSeconds, 5.f);

	const float Grip = FMath::Clamp(FMath::Abs(Speed) / 700.f, 0.f, 1.f) * (Speed < 0.f ? -1.f : 1.f);
	AddActorWorldRotation(FRotator(0.f, Steer * BACfg::BoatTurnRate * Grip * DeltaSeconds, 0.f));

	// Небольшой занос на поворотах
	Velocity = FMath::VInterpTo(Velocity, GetActorForwardVector() * Speed, DeltaSeconds, 3.2f);
	Velocity.Z = 0.0;
	FVector Loc = GetActorLocation() + Velocity * DeltaSeconds;
	Loc.X = FMath::Clamp(Loc.X, (double)(BACfg::PierX - BACfg::SeaHalfWidth), (double)(BACfg::PierX + BACfg::SeaHalfWidth));
	Loc.Y = FMath::Max(Loc.Y, (double)BACfg::BoatStartY);
	SetActorLocation(Loc);

	// Камера слушается мыши, а без мыши сама встаёт за кормой
	float DX = 0.f;
	float DY = 0.f;
	Player->GetInputMouseDelta(DX, DY);
	MouseIdle = (FMath::Abs(DX) + FMath::Abs(DY) > 0.02f) ? 0.f : MouseIdle + DeltaSeconds;
	BA::MouseLook(Player, MouseScale);
	FRotator View = Player->GetControlRotation();
	View.Pitch = FMath::Clamp(FRotator::NormalizeAxis(View.Pitch), -60.0, 12.0);
	if (MouseIdle > 1.2f)
	{
		View = FMath::RInterpTo(View, FRotator(-13.0, GetActorRotation().Yaw, 0.0), DeltaSeconds, 2.2f);
	}
	Player->SetControlRotation(View);

	WakeTimer -= DeltaSeconds * FMath::Abs(Speed) / BACfg::BoatSpeed;
	if (WakeTimer <= 0.f)
	{
		WakeTimer = 0.07f;
		ABAFx::Play(GetWorld(), EBAFx::Wake, Loc - GetActorForwardVector() * 380.0);
	}
	SmokeTimer -= DeltaSeconds;
	if (Health < BACfg::BoatHealth * 0.4f && SmokeTimer <= 0.f)
	{
		SmokeTimer = 0.25f;
		ABAFx::Play(GetWorld(), EBAFx::Smoke, Loc + FVector(0.0, 0.0, 130.0) - GetActorForwardVector() * 250.0);
	}
}

void ABABoat::CheckSea()
{
	if (!Sea)
	{
		return;
	}
	const FVector Loc = GetActorLocation();
	// Корпус — отрезок от кормы до носа
	const FVector Nose = Loc + GetActorForwardVector() * 280.0;
	const FVector Tail = Loc - GetActorForwardVector() * 280.0;

	for (FBASeaObject& Item : Sea->SeaObjects)
	{
		if (!Item.bActive || !bDriving)
		{
			continue;
		}
		const FVector Center(Item.Pos.X, Item.Pos.Y, Loc.Z);
		if (FMath::PointDistToSegment(Center, Tail, Nose) > Item.Radius)
		{
			continue;
		}

		switch (Item.Kind)
		{
		case FBASeaObject::EKind::Mine:
			Sea->HideSeaObject(Item);
			ABAFx::Play(GetWorld(), EBAFx::Explosion, Center);
			ABAFx::Play(GetWorld(), EBAFx::BigSplash, Center);
			BA::PlaySfx(GetWorld(), EBASfx::Explosion, Center);
			Hurt(BACfg::MineDamage);
			break;

		case FBASeaObject::EKind::Repair:
			Sea->HideSeaObject(Item);
			Health = FMath::Min(BACfg::BoatHealth, Health + 30.f);
			BA::PlaySfx2D(GetWorld(), EBASfx::Pickup, 0.8f);
			if (ABAGameMode* Game = GetWorld()->GetAuthGameMode<ABAGameMode>())
			{
				Game->ShowMessage(TEXT("Лодка подлатана: +30"), 2.f);
			}
			break;

		case FBASeaObject::EKind::Wreck:
		{
			// Отталкиваемся от остова, чтобы не застрять
			FVector Away = (Loc - Center).GetSafeNormal2D();
			if (Away.IsNearlyZero())
			{
				Away = -GetActorForwardVector();
			}
			SetActorLocation(Loc + Away * 25.0);
			Velocity = Away * 500.0;
			Speed = FMath::Min(Speed, 250.f);
			if (CrashCooldown <= 0.f)
			{
				CrashCooldown = 1.2f;
				Hurt(10.f);
			}
			break;
		}
		}
	}
}

void ABABoat::EngineSound()
{
	constexpr int32 Rate = 22050;
	if (!EngineAudio)
	{
		EngineWave = NewObject<USoundWaveProcedural>(this);
		EngineWave->SetSampleRate(Rate);
		EngineWave->NumChannels = 1;
		EngineWave->Duration = 10000.f;
		EngineWave->SoundGroup = SOUNDGROUP_Default;
		EngineWave->bLooping = false;
		EngineAudio = UGameplayStatics::SpawnSound2D(this, EngineWave, 0.3f);
		if (!EngineAudio)
		{
			return;
		}
	}

	// Держим в очереди примерно 0,15 секунды звука
	const int32 WantedBytes = Rate * 2 * 15 / 100;
	const int32 Missing = (WantedBytes - EngineWave->GetAvailableAudioByteCount()) / 2;
	if (Missing <= 0)
	{
		return;
	}
	TArray<int16> Samples;
	Samples.SetNumUninitialized(Missing);
	const float Hz = 38.f + 55.f * FMath::Abs(Speed) / BACfg::BoatSpeed;
	for (int32 i = 0; i < Missing; ++i)
	{
		EnginePhase = FMath::Fmod(EnginePhase + Hz / Rate, 1.f);
		EngineNoise += (FMath::FRandRange(-1.f, 1.f) - EngineNoise) * 0.12f;
		const float Saw = EnginePhase * 2.f - 1.f;
		const float Out = Saw * 0.3f + FMath::Sin(EnginePhase * 4.f * PI) * 0.35f + EngineNoise * 0.6f;
		Samples[i] = (int16)(FMath::Clamp(Out, -1.f, 1.f) * 18000.f);
	}
	EngineWave->QueueAudio((const uint8*)Samples.GetData(), Samples.Num() * 2);
}
