#include "BAHelpers.h"
#include "BAConfig.h"
#include "Components/AudioComponent.h"
#include "Components/SceneComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/Actor.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"
#include "Camera/PlayerCameraManager.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Materials/MaterialInterface.h"
#include "Sound/SoundWaveProcedural.h"
#include "TimerManager.h"
#include "UObject/Package.h"

namespace BA
{
	UMaterialInstanceDynamic* Paint(const FLinearColor& Color)
	{
		static TMap<uint32, TWeakObjectPtr<UMaterialInstanceDynamic>> PaintCache;
		const uint32 Key = Color.ToFColor(false).ToPackedARGB();
		if (const TWeakObjectPtr<UMaterialInstanceDynamic>* Found = PaintCache.Find(Key))
		{
			if (Found->IsValid())
			{
				return Found->Get();
			}
		}
		UMaterialInterface* Base = LoadObject<UMaterialInterface>(nullptr,
			TEXT("/Engine/BasicShapes/BasicShapeMaterial.BasicShapeMaterial"));
		if (!Base)
		{
			return nullptr;
		}
		UMaterialInstanceDynamic* Made = UMaterialInstanceDynamic::Create(Base, GetTransientPackage());
		Made->SetVectorParameterValue(FName(TEXT("Color")), Color);
		PaintCache.Add(Key, Made);
		return Made;
	}

	static UStaticMesh* ShapeMesh(EBAShape Shape)
	{
		const TCHAR* Path = TEXT("/Engine/BasicShapes/Cube.Cube");
		switch (Shape)
		{
		case EBAShape::Sphere:   Path = TEXT("/Engine/BasicShapes/Sphere.Sphere"); break;
		case EBAShape::Cylinder: Path = TEXT("/Engine/BasicShapes/Cylinder.Cylinder"); break;
		case EBAShape::Cone:     Path = TEXT("/Engine/BasicShapes/Cone.Cone"); break;
		default: break;
		}
		return LoadObject<UStaticMesh>(nullptr, Path);
	}

	UStaticMeshComponent* AddPart(AActor* InOwner, USceneComponent* Parent, EBAShape Shape,
		const FVector& Loc, const FVector& Size, const FLinearColor& Color,
		const FRotator& Rot, EBACollision Collision)
	{
		UStaticMeshComponent* Part = NewObject<UStaticMeshComponent>(InOwner);
		Part->SetMobility(EComponentMobility::Movable);
		Part->SetStaticMesh(ShapeMesh(Shape));
		Part->SetMaterial(0, Paint(Color));
		Part->SetGenerateOverlapEvents(false);
		Part->SetCanEverAffectNavigation(false);
		Part->SetRelativeLocationAndRotation(Loc, Rot);
		Part->SetRelativeScale3D(Size / 100.0);

		switch (Collision)
		{
		case EBACollision::None:
			Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
			break;
		case EBACollision::Solid:
			Part->SetCollisionProfileName(FName(TEXT("BlockAll")));
			break;
		case EBACollision::HitBox:
			Part->SetCollisionEnabled(ECollisionEnabled::QueryOnly);
			Part->SetCollisionObjectType(ECC_WorldDynamic);
			Part->SetCollisionResponseToAllChannels(ECR_Ignore);
			Part->SetCollisionResponseToChannel(ECC_Visibility, ECR_Block);
			break;
		case EBACollision::PawnWall:
			Part->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
			Part->SetCollisionObjectType(ECC_WorldStatic);
			Part->SetCollisionResponseToAllChannels(ECR_Ignore);
			Part->SetCollisionResponseToChannel(ECC_Pawn, ECR_Block);
			Part->SetHiddenInGame(true);
			Part->SetCastShadow(false);
			break;
		}

		Part->SetupAttachment(Parent);
		Part->RegisterComponent();
		return Part;
	}

	// ------------------------------------------------------------------ Звук

	static constexpr int32 SfxRate = 22050;

	static TArray<uint8> Synthesize(EBASfx Type)
	{
		float Length = 0.3f;
		switch (Type)
		{
		case EBASfx::Rifle:      Length = 0.35f; break;
		case EBASfx::EnemyRifle: Length = 0.30f; break;
		case EBASfx::Explosion:  Length = 1.60f; break;
		case EBASfx::Splash:     Length = 0.80f; break;
		case EBASfx::Reload:     Length = 0.70f; break;
		case EBASfx::Hit:        Length = 0.06f; break;
		case EBASfx::Hurt:       Length = 0.18f; break;
		case EBASfx::Empty:      Length = 0.05f; break;
		case EBASfx::Pickup:     Length = 0.25f; break;
		case EBASfx::Whistle:    Length = 1.10f; break;
		default: break;
		}

		const int32 Num = FMath::RoundToInt32(Length * SfxRate);
		TArray<uint8> Bytes;
		Bytes.SetNumUninitialized(Num * 2);
		FRandomStream Noise(17 + (int32)Type);
		float Low = 0.f;
		float Phase = 0.f;

		for (int32 i = 0; i < Num; ++i)
		{
			const float T = (float)i / SfxRate;
			const float White = Noise.FRandRange(-1.f, 1.f);
			float Out = 0.f;

			switch (Type)
			{
			case EBASfx::Rifle:
				Low += (White - Low) * 0.35f;
				Phase += 2.f * PI * (150.f * FMath::Exp(-T * 14.f) + 45.f) / SfxRate;
				Out = White * FMath::Exp(-T * 60.f) * 0.7f + Low * FMath::Exp(-T * 13.f) * 0.8f
					+ FMath::Sin(Phase) * FMath::Exp(-T * 16.f) * 0.6f;
				break;
			case EBASfx::EnemyRifle:
				Low += (White - Low) * 0.2f;
				Out = White * FMath::Exp(-T * 90.f) * 0.5f + Low * FMath::Exp(-T * 15.f);
				break;
			case EBASfx::Explosion:
				Low += (White - Low) * 0.06f;
				Phase += 2.f * PI * (70.f * FMath::Exp(-T * 3.f) + 25.f) / SfxRate;
				Out = Low * 2.6f * FMath::Exp(-T * 3.f) + FMath::Sin(Phase) * FMath::Exp(-T * 3.5f) * 0.7f
					+ White * FMath::Exp(-T * 30.f) * 0.5f;
				break;
			case EBASfx::Splash:
				Low += (White - Low) * 0.3f;
				Out = Low * FMath::Sin(PI * T / Length) * FMath::Exp(-T * 3.f);
				break;
			case EBASfx::Reload:
			{
				const float A = FMath::Exp(-FMath::Max(T, 0.f) * 80.f);
				const float B = T > 0.32f ? FMath::Exp(-(T - 0.32f) * 80.f) : 0.f;
				const float C = T > 0.58f ? FMath::Exp(-(T - 0.58f) * 60.f) : 0.f;
				Out = White * (A * 0.4f + B * 0.4f + C * 0.6f);
				break;
			}
			case EBASfx::Hit:
				Out = FMath::Sin(2.f * PI * 1900.f * T) * FMath::Exp(-T * 60.f) * 0.6f;
				break;
			case EBASfx::Hurt:
				Out = FMath::Sin(2.f * PI * 95.f * T) * FMath::Exp(-T * 18.f) + White * FMath::Exp(-T * 60.f) * 0.3f;
				break;
			case EBASfx::Empty:
				Out = White * FMath::Exp(-T * 120.f) * 0.5f;
				break;
			case EBASfx::Pickup:
				Out = FMath::Sin(2.f * PI * (T < 0.1f ? 620.f : 930.f) * T) * FMath::Exp(-T * 9.f) * 0.5f;
				break;
			case EBASfx::Whistle:
				Phase += 2.f * PI * (1500.f - 850.f * T / Length) / SfxRate;
				Out = FMath::Sin(Phase) * 0.35f * (T / Length);
				break;
			default:
				break;
			}

			const int16 Sample = (int16)(FMath::Clamp(Out, -1.f, 1.f) * 30000.f);
			FMemory::Memcpy(&Bytes[i * 2], &Sample, 2);
		}
		return Bytes;
	}

	void PlaySfx2D(UWorld* World, EBASfx Type, float Volume)
	{
		if (!World || Volume < 0.02f)
		{
			return;
		}
		static TArray<uint8> SfxCache[(int32)EBASfx::Count];
		TArray<uint8>& Data = SfxCache[(int32)Type];
		if (Data.Num() == 0)
		{
			Data = Synthesize(Type);
		}

		const float Length = (float)(Data.Num() / 2) / SfxRate;
		USoundWaveProcedural* Wave = NewObject<USoundWaveProcedural>(World);
		Wave->SetSampleRate(SfxRate);
		Wave->NumChannels = 1;
		Wave->Duration = 10000.f; // "бесконечный" звук, остановим сами
		Wave->SoundGroup = SOUNDGROUP_Default;
		Wave->bLooping = false;
		Wave->QueueAudio(Data.GetData(), Data.Num());

		UAudioComponent* Audio = UGameplayStatics::SpawnSound2D(World, Wave, Volume, FMath::FRandRange(0.94f, 1.06f));
		if (!Audio)
		{
			return;
		}
		// Процедурный звук сам не заканчивается, поэтому останавливаем его по таймеру
		TWeakObjectPtr<UAudioComponent> WeakAudio(Audio);
		FTimerHandle Handle;
		World->GetTimerManager().SetTimer(Handle, FTimerDelegate::CreateLambda([WeakAudio]()
		{
			if (WeakAudio.IsValid())
			{
				WeakAudio->Stop();
			}
		}), Length + 0.25f, false);
	}

	void PlaySfx(UWorld* World, EBASfx Type, const FVector& Loc, float Volume)
	{
		if (!World)
		{
			return;
		}
		if (const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(World, 0))
		{
			const float Dist = (float)FVector::Dist(Cam->GetCameraLocation(), Loc);
			const float Reach = (Type == EBASfx::Explosion) ? 6000.f : 2500.f;
			Volume /= 1.f + Dist / Reach;
		}
		PlaySfx2D(World, Type, Volume);
	}

	// -------------------------------------------------------------- Местность

	struct FCrater { float X; float Y; float Radius; float Depth; };

	static const TArray<FCrater>& Craters()
	{
		static const TArray<FCrater> Made = []()
		{
			TArray<FCrater> List;
			FRandomStream Rand(4242);
			for (int32 i = 0; i < 46; ++i)
			{
				FCrater Crater;
				Crater.X = Rand.FRandRange(1500.f, BACfg::PierX - 1500.f);
				Crater.Y = Rand.FRandRange(-4000.f, -500.f);
				Crater.Radius = Rand.FRandRange(320.f, 520.f);
				Crater.Depth = Rand.FRandRange(45.f, 80.f);
				List.Add(Crater);
			}
			return List;
		}();
		return Made;
	}

	float GroundHeight(float X, float Y)
	{
		const float Bumps = FMath::Sin(X * 0.0031f) * FMath::Cos(Y * 0.0043f) * 22.f
			+ FMath::Sin(X * 0.0011f + Y * 0.0017f) * 30.f;
		const float Hills = 0.75f + 0.25f * FMath::Sin(X * 0.00041f) + 0.18f * FMath::Sin(X * 0.0013f + Y * 0.0009f);

		// Дальний берег
		if (Y > BACfg::FarShoreY * 0.5f)
		{
			const float Inland = Y - BACfg::FarShoreY;
			if (Inland < 0.f)
			{
				return FMath::Max(Inland * 0.06f, -700.f);
			}
			const float Cliff = FMath::Clamp((Inland - 5200.f) * 0.8f, 0.f, 3400.f) * Hills;
			return Inland * 0.05f + Bumps * FMath::Min(Inland / 1500.f, 1.f) + Cliff;
		}

		// Наш берег: море при Y > 0, дюны при Y < -4600
		const float Inland = -Y;
		if (Inland < 0.f)
		{
			return FMath::Max(Inland * 0.06f, -700.f);
		}
		float Height = Inland * 0.045f + Bumps * FMath::Min(Inland / 1200.f, 1.f);
		Height += FMath::Clamp((Inland - 4600.f) * 0.9f, 0.f, 1900.f) * Hills;
		for (const FCrater& Crater : Craters())
		{
			const float DistSq = FMath::Square(X - Crater.X) + FMath::Square(Y - Crater.Y);
			if (DistSq < FMath::Square(Crater.Radius))
			{
				const float K = 1.f - DistSq / FMath::Square(Crater.Radius);
				Height -= Crater.Depth * K * K;
			}
		}
		return FMath::Max(Height, 3.f);
	}

	FVector OnGround(float X, float Y, float Up)
	{
		return FVector(X, Y, GroundHeight(X, Y) + Up);
	}

	float WaveHeight(float X, float Y, float Time)
	{
		return FMath::Sin(X * 0.0021f + Time * 1.1f) * 14.f
			+ FMath::Sin(Y * 0.0027f - Time * 1.4f) * 16.f
			+ FMath::Sin((X + Y) * 0.0052f + Time * 2.1f) * 7.f;
	}

	void MouseLook(APlayerController* Player, float Scale)
	{
		if (!Player)
		{
			return;
		}
		float DX = 0.f;
		float DY = 0.f;
		Player->GetInputMouseDelta(DX, DY);
		FRotator View = Player->GetControlRotation();
		View.Yaw += DX * 2.5f * Scale;
		View.Pitch = FMath::Clamp(FRotator::NormalizeAxis(View.Pitch) + DY * 2.5f * Scale, -85.0, 85.0);
		View.Roll = 0.0;
		Player->SetControlRotation(View);
	}
}
