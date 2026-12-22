#include "BAShell.h"
#include "BABoat.h"
#include "BAConfig.h"
#include "BAFx.h"
#include "BAHelpers.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/World.h"

static constexpr float ShellGravity = 980.f;

ABAShell::ABAShell()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABAShell::FireShell(UWorld* World, ABABoat* InTarget, const FVector& From, const FVector& Impact)
{
	ABAShell* Shell = World->SpawnActor<ABAShell>(ABAShell::StaticClass(), From, FRotator::ZeroRotator);
	if (!Shell)
	{
		return;
	}
	Shell->Target = InTarget;
	Shell->ImpactPoint = Impact;
	Shell->TimeLeft = FMath::Max(0.5f, (float)FVector::Dist2D(From, Impact) / BACfg::ShellSpeed);
	const double T = Shell->TimeLeft;
	Shell->Velocity = (Impact - From) / T + FVector(0.0, 0.0, 0.5 * ShellGravity * T);

	BA::AddPart(Shell, Shell->RootComponent, EBAShape::Sphere, FVector::ZeroVector, FVector(190, 75, 75), FLinearColor(1.f, 0.4f, 0.05f))->SetCastShadow(false);
	BA::AddPart(Shell, Shell->RootComponent, EBAShape::Sphere, FVector(-130, 0, 0), FVector(280, 45, 45), FLinearColor(1.f, 0.75f, 0.3f))->SetCastShadow(false);
	ABAFx::Play(World, EBAFx::Explosion, From);
}

void ABAShell::FireBullet(UWorld* World, ABABoat* InTarget, const FVector& From, const FVector& Aim)
{
	const FVector Dir = (Aim - From).GetSafeNormal();
	ABAShell* Bullet = World->SpawnActor<ABAShell>(ABAShell::StaticClass(), From, Dir.Rotation());
	if (!Bullet)
	{
		return;
	}
	Bullet->bBullet = true;
	Bullet->Target = InTarget;
	Bullet->Velocity = Dir * 22000.0;
	Bullet->TimeLeft = 5.f;
	BA::AddPart(Bullet, Bullet->RootComponent, EBAShape::Cube, FVector::ZeroVector, FVector(420, 14, 14), FLinearColor(1.f, 0.6f, 0.1f))->SetCastShadow(false);
}

void ABAShell::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	TimeLeft -= DeltaSeconds;

	const FVector From = GetActorLocation();
	if (!bBullet)
	{
		// Точный шаг по параболе: снаряд прилетает ровно в отмеченную точку
		const FVector Next = From + Velocity * DeltaSeconds - FVector(0.0, 0.0, 0.5 * ShellGravity * DeltaSeconds * DeltaSeconds);
		Velocity.Z -= ShellGravity * DeltaSeconds;
		SetActorLocationAndRotation(Next, Velocity.Rotation());

		if (TimeLeft < BACfg::ShellWarning)
		{
			if (!Marker)
			{
				// Красный круг на воде показывает, куда упадёт снаряд
				Marker = NewObject<USceneComponent>(this);
				Marker->SetMobility(EComponentMobility::Movable);
				Marker->SetUsingAbsoluteLocation(true);
				Marker->SetUsingAbsoluteRotation(true);
				Marker->SetupAttachment(RootComponent);
				Marker->RegisterComponent();
				for (int32 i = 0; i < 20; ++i)
				{
					const FRotator Around(0.f, i * 18.f, 0.f);
					BA::AddPart(this, Marker, EBAShape::Cube, Around.Vector() * BACfg::ShellRadius, FVector(45, 115, 26),
						FLinearColor(1.f, 0.02f, 0.01f), Around)->SetCastShadow(false);
				}
				BA::AddPart(this, Marker, EBAShape::Cylinder, FVector(0, 0, 0), FVector(170, 170, 24), FLinearColor(1.f, 0.02f, 0.01f))->SetCastShadow(false);
			}
			const float Wave = BA::WaveHeight((float)ImpactPoint.X, (float)ImpactPoint.Y, GetWorld()->GetTimeSeconds());
			Marker->SetWorldLocationAndRotation(FVector(ImpactPoint.X, ImpactPoint.Y, Wave + 25.f), FRotator(0.f, TimeLeft * 60.f, 0.f));
		}
		if (!bWhistled && TimeLeft < 1.1f)
		{
			bWhistled = true;
			BA::PlaySfx(GetWorld(), EBASfx::Whistle, ImpactPoint, 0.6f);
		}
		if (TimeLeft <= 0.f)
		{
			Land();
		}
		return;
	}

	const FVector To = From + Velocity * DeltaSeconds;
	SetActorLocation(To);
	if (Target && Target->bDriving)
	{
		const FVector Center = Target->GetActorLocation() + FVector(0.0, 0.0, 80.0);
		if (FMath::PointDistToSegment(Center, From, To) < 190.f)
		{
			ABAFx::Play(GetWorld(), EBAFx::Dirt, Center);
			Target->Hurt(BACfg::MachineGunDamage);
			Destroy();
			return;
		}
	}
	if (To.Z < 0.0)
	{
		ABAFx::Play(GetWorld(), EBAFx::Splash, FVector(To.X, To.Y, 0.0));
		Destroy();
		return;
	}
	if (TimeLeft <= 0.f)
	{
		Destroy();
	}
}

void ABAShell::Land()
{
	const FVector Loc(ImpactPoint.X, ImpactPoint.Y, 0.0);
	ABAFx::Play(GetWorld(), EBAFx::BigSplash, Loc);
	ABAFx::Play(GetWorld(), EBAFx::Explosion, Loc);
	BA::PlaySfx(GetWorld(), EBASfx::Explosion, Loc);
	if (Target)
	{
		const float Dist = (float)FVector::Dist2D(Target->GetActorLocation(), Loc);
		if (Dist < BACfg::ShellRadius)
		{
			// В центре круга полный урон, у края — половина
			Target->Hurt(BACfg::ShellDamage * (1.f - 0.5f * Dist / BACfg::ShellRadius));
		}
	}
	Destroy();
}
