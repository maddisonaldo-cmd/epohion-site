#pragma once

#include "CoreMinimal.h"

class AActor;
class UMaterialInstanceDynamic;
class USceneComponent;
class UStaticMeshComponent;
class UWorld;

enum class EBAShape : uint8 { Cube, Sphere, Cylinder, Cone };

enum class EBACollision : uint8
{
	None,      // просто картинка
	Solid,     // стена: не пускает и останавливает пули
	HitBox,    // часть тела: только ловит пули
	PawnWall   // невидимая стена: не пускает людей, пули пролетают
};

enum class EBASfx : uint8 { Rifle, EnemyRifle, Explosion, Splash, Reload, Hit, Hurt, Empty, Pickup, Whistle, Count };

namespace BA
{
	/** Материал нужного цвета (одинаковые цвета используют один материал). */
	UMaterialInstanceDynamic* Paint(const FLinearColor& Color);

	/** Добавляет деталь к актору. Size в сантиметрах. */
	UStaticMeshComponent* AddPart(AActor* InOwner, USceneComponent* Parent, EBAShape Shape,
		const FVector& Loc, const FVector& Size, const FLinearColor& Color,
		const FRotator& Rot = FRotator::ZeroRotator, EBACollision Collision = EBACollision::None);

	/** Синтезированный звук. Громкость падает с расстоянием до камеры. */
	void PlaySfx(UWorld* World, EBASfx Type, const FVector& Loc, float Volume = 1.f);
	void PlaySfx2D(UWorld* World, EBASfx Type, float Volume = 1.f);

	/** Высота земли в точке. */
	float GroundHeight(float X, float Y);
	FVector OnGround(float X, float Y, float Up = 0.f);

	/** Высота волны в точке. */
	float WaveHeight(float X, float Y, float Time);

	/** Поворачивает камеру мышью. */
	void MouseLook(class APlayerController* Player, float Scale);
}
