#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BAGameMode.generated.h"

class ABABoat;
class ABASoldier;
class ABASupply;
class ABAWorld;
class SWidget;

enum class EBAStage : uint8
{
	Fight,     // бой за рубеж
	GoToPier,  // путь к причалу
	Hold,      // оборона причала
	Board,     // посадка в лодку
	Boat,      // переправа
	Dead,      // гибель, ждём Enter
	Victory
};

/** Ход игры: этапы, волны врагов, обстрел лодки, гибель и победа. */
UCLASS()
class ABAGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	ABAGameMode();
	virtual void Tick(float DeltaSeconds) override;
	virtual void HandleStartingNewPlayer_Implementation(APlayerController* NewPlayer) override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;

	/** Консольная команда для проверки: сразу начать переправу. */
	UFUNCTION(Exec)
	void BoatMission();

	void OnEnemyKilled();
	void OnPlayerKilled();
	void OnBoatDestroyed();
	void ShowMessage(const FString& Text, float Seconds);

	ABASoldier* GetSoldier() const { return Soldier; }
	ABABoat* GetBoat() const { return Boat; }
	EBAStage GetStage() const { return Stage; }

	// Тексты для интерфейса
	FString ObjectiveText() const;
	FString DistanceText() const;
	FString MessageText() const;
	FString ScreenTitle() const;     // пусто, если экран не нужен
	FString ScreenDetails() const;
	float CrossingProgress() const;  // 0..1
	float RedFlash() const;

private:
	void Begin(APlayerController* Player);
	void SpawnSoldier(const FVector& Loc);
	void StartZone(int32 NewZone);
	void QueueWave(int32 CoverSet, int32 Count, bool bInCover);
	void SpawnEnemy(int32 CoverSet, bool bInCover);
	void ClearEnemies();
	void PlaceSupply(const FVector& Loc);
	void StartCrossing();
	void TickFight();
	void TickHold(float DeltaSeconds);
	void TickBoat(float DeltaSeconds);
	void Retry();
	FVector GoalLocation() const;
	FVector PredictBoat(const FVector& From, float ShotSpeed) const;
	class APlayerController* LocalPlayer() const;

	UPROPERTY() TObjectPtr<ABAWorld> Map;
	UPROPERTY() TObjectPtr<ABASoldier> Soldier;
	UPROPERTY() TObjectPtr<ABABoat> Boat;
	TArray<TWeakObjectPtr<ABASupply>> Supplies;

	TSharedPtr<SWidget> Hud;

	struct FQueued { int32 CoverSet = 0; float Delay = 0.f; };
	TArray<FQueued> SpawnQueue;

	EBAStage Stage = EBAStage::Fight;
	EBAStage StageBeforeDeath = EBAStage::Fight;
	bool bStarted = false;
	int32 Zone = 0;
	int32 Wave = 0;
	int32 Alive = 0;
	int32 Kills = 0;
	int32 Deaths = 0;
	float PlayTime = 0.f;
	float HoldLeft = 0.f;
	float HoldWaveTimer = 0.f;
	float ShellTimer = 0.f;
	float GunTimer = 0.f;
	int32 GunBurst = 0;
	int32 GunIndex = 0;
	float DeadTime = 0.f;
	float MessageLeft = 0.f;
	float MouseScale = 1.f;
	FString Message;
};
