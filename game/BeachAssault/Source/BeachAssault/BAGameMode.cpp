#include "BAGameMode.h"
#include "BABoat.h"
#include "BAConfig.h"
#include "BAEnemy.h"
#include "BAHelpers.h"
#include "BAHud.h"
#include "BAShell.h"
#include "BASoldier.h"
#include "BASupply.h"
#include "BAWorld.h"
#include "Engine/GameViewportClient.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Kismet/GameplayStatics.h"

ABAGameMode::ABAGameMode()
{
	PrimaryActorTick.bCanEverTick = true;
	PrimaryActorTick.bTickEvenWhenPaused = true;
	DefaultPawnClass = nullptr;
}

void ABAGameMode::HandleStartingNewPlayer_Implementation(APlayerController* NewPlayer)
{
	// Игрока создаём сами в Begin(), когда карта уже построена
}

APlayerController* ABAGameMode::LocalPlayer() const
{
	return UGameplayStatics::GetPlayerController(this, 0);
}

void ABAGameMode::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	if (Hud.IsValid())
	{
		if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
		{
			Viewport->RemoveViewportWidgetContent(Hud.ToSharedRef());
		}
		Hud.Reset();
	}
	Super::EndPlay(EndPlayReason);
}

void ABAGameMode::Begin(APlayerController* Player)
{
	bStarted = true;
	Player->SetInputMode(FInputModeGameOnly());
	Player->SetShowMouseCursor(false);

	Map = GetWorld()->SpawnActor<ABAWorld>(ABAWorld::StaticClass(), FVector::ZeroVector, FRotator::ZeroRotator);
	Map->Build();

	Boat = GetWorld()->SpawnActor<ABABoat>(ABABoat::StaticClass(), FVector(BACfg::PierX, BACfg::BoatStartY, 0.f), FRotator(0.f, 90.f, 0.f));
	Boat->Sea = Map;

	if (UGameViewportClient* Viewport = GetWorld()->GetGameViewport())
	{
		Hud = SNew(SBAHud).Game(TWeakObjectPtr<ABAGameMode>(this));
		Viewport->AddViewportWidgetContent(Hud.ToSharedRef(), 10);
	}

	SpawnSoldier(BA::OnGround(0.f, -2200.f, 100.f));
	StartZone(0);
	ShowMessage(TEXT("ПОБЕРЕЖЬЕ\nПробейтесь к лодке на дальнем причале"), 6.f);
}

void ABAGameMode::SpawnSoldier(const FVector& Loc)
{
	APlayerController* Player = LocalPlayer();
	if (!Player)
	{
		return;
	}
	if (Soldier)
	{
		Player->UnPossess();
		Soldier->Destroy();
	}
	FActorSpawnParameters Params;
	Params.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn;
	Soldier = GetWorld()->SpawnActor<ABASoldier>(ABASoldier::StaticClass(), Loc, FRotator::ZeroRotator, Params);
	Soldier->MouseScale = MouseScale;
	Player->Possess(Soldier);
	Player->SetControlRotation(FRotator::ZeroRotator);
}

// ------------------------------------------------------------- Миссия 1: бой

void ABAGameMode::StartZone(int32 NewZone)
{
	Zone = NewZone;
	Wave = 0;
	Stage = EBAStage::Fight;
	const float X = BACfg::ZoneStartX + Zone * BACfg::ZoneLength;
	PlaceSupply(BA::OnGround(X - 300.f, -2000.f));
	QueueWave(Zone, BACfg::FirstWave[Zone], true);
}

void ABAGameMode::PlaceSupply(const FVector& Loc)
{
	Supplies.Add(GetWorld()->SpawnActor<ABASupply>(ABASupply::StaticClass(), Loc, FRotator(0.f, 20.f, 0.f)));
}

void ABAGameMode::QueueWave(int32 CoverSet, int32 Count, bool bInCover)
{
	for (int32 i = 0; i < Count; ++i)
	{
		if (bInCover)
		{
			SpawnEnemy(CoverSet, true);
		}
		else
		{
			// Подкрепление выбегает по одному
			FQueued Item;
			Item.CoverSet = CoverSet;
			Item.Delay = 0.3f + i * 0.8f;
			SpawnQueue.Add(Item);
		}
	}
}

void ABAGameMode::SpawnEnemy(int32 CoverSet, bool bInCover)
{
	TArray<FBACover>& Covers = Map->Covers[CoverSet];
	TArray<int32> Free;
	for (int32 i = 0; i < Covers.Num(); ++i)
	{
		const ABAEnemy* User = Cast<ABAEnemy>(Covers[i].User.Get());
		if (!User || !User->IsAlive())
		{
			Free.Add(i);
		}
	}
	const int32 Pick = Free.Num() > 0 ? Free[FMath::RandRange(0, Free.Num() - 1)] : FMath::RandRange(0, Covers.Num() - 1);

	const FVector Loc = bInCover ? Covers[Pick].Spot : Map->ReinforcementSpot(CoverSet);
	const FTransform Where(FRotator(0.f, 180.f, 0.f), Loc);
	ABAEnemy* Enemy = GetWorld()->SpawnActorDeferred<ABAEnemy>(ABAEnemy::StaticClass(), Where, nullptr, nullptr,
		ESpawnActorCollisionHandlingMethod::AdjustIfPossibleButAlwaysSpawn);
	if (!Enemy)
	{
		return;
	}
	Enemy->Post = Covers[Pick].Spot;
	Enemy->bRusher = !bInCover && FMath::FRand() < 0.4f;
	Enemy->FinishSpawning(Where);
	Covers[Pick].User = Enemy;
	++Alive;
}

void ABAGameMode::ClearEnemies()
{
	SpawnQueue.Empty();
	for (TActorIterator<ABAEnemy> It(GetWorld()); It; ++It)
	{
		It->Destroy();
	}
	Alive = 0;
}

void ABAGameMode::OnEnemyKilled()
{
	++Kills;
	Alive = FMath::Max(0, Alive - 1);
}

void ABAGameMode::TickFight()
{
	if (Wave == 0 && Alive <= 1)
	{
		Wave = 1;
		QueueWave(Zone, BACfg::SecondWave[Zone], false);
		ShowMessage(TEXT("К противнику идёт подкрепление!"), 3.f);
	}
	else if (Wave == 1 && Alive == 0 && SpawnQueue.Num() == 0)
	{
		Map->OpenBarrier(Zone);
		if (Zone + 1 < BACfg::NumZones)
		{
			StartZone(Zone + 1);
			ShowMessage(FString::Printf(TEXT("Рубеж взят! Проход открыт.\nРубеж %d из %d"), Zone + 1, BACfg::NumZones), 4.f);
		}
		else
		{
			Stage = EBAStage::GoToPier;
			PlaceSupply(BA::OnGround(BACfg::PierX - 400.f, -1700.f));
			ShowMessage(TEXT("Побережье очищено!\nБегите к причалу с красным флагом"), 5.f);
		}
	}
}

void ABAGameMode::TickHold(float DeltaSeconds)
{
	HoldLeft -= DeltaSeconds;
	HoldWaveTimer -= DeltaSeconds;
	if (HoldWaveTimer <= 0.f && HoldLeft > 8.f)
	{
		HoldWaveTimer = BACfg::HoldWaveEvery;
		QueueWave(BACfg::NumZones, BACfg::HoldWaveSize, false);
	}
	if (HoldLeft <= 0.f)
	{
		Stage = EBAStage::Board;
		ShowMessage(TEXT("Мотор заведён! Все в лодку!"), 5.f);
	}
}

// ----------------------------------------------------------- Миссия 2: лодка

void ABAGameMode::BoatMission()
{
	if (bStarted && Stage != EBAStage::Boat && Stage != EBAStage::Victory)
	{
		for (int32 i = 0; i < BACfg::NumZones; ++i)
		{
			Map->OpenBarrier(i);
		}
		StartCrossing();
	}
}

void ABAGameMode::StartCrossing()
{
	APlayerController* Player = LocalPlayer();
	if (!Player)
	{
		return;
	}
	ClearEnemies();
	for (TActorIterator<ABAShell> It(GetWorld()); It; ++It)
	{
		It->Destroy();
	}
	Map->ResetSea();

	Boat->ResetTo(FVector(BACfg::PierX, BACfg::BoatStartY, 0.f));
	Boat->MouseScale = MouseScale;
	Boat->bDriving = true;
	if (Player->GetPawn() != Boat.Get())
	{
		Player->Possess(Boat);
	}
	Player->SetControlRotation(FRotator(-13.f, 90.f, 0.f));
	if (Soldier)
	{
		Soldier->Destroy();
		Soldier = nullptr;
	}

	Stage = EBAStage::Boat;
	ShellTimer = 3.f;
	GunTimer = 2.f;
	GunBurst = 0;
	ShowMessage(TEXT("ПЕРЕПРАВА\nУходите из красных кругов: туда упадёт снаряд"), 6.f);
}

FVector ABAGameMode::PredictBoat(const FVector& From, float ShotSpeed) const
{
	// Куда приплывёт лодка, если не свернёт
	FVector Aim = Boat->GetActorLocation();
	for (int32 i = 0; i < 3; ++i)
	{
		const double Time = FVector::Dist2D(From, Aim) / ShotSpeed;
		Aim = Boat->GetActorLocation() + Boat->Velocity * Time;
	}
	return Aim;
}

void ABAGameMode::TickBoat(float DeltaSeconds)
{
	const FVector Loc = Boat->GetActorLocation();
	const float ToShore = BACfg::FarShoreY - (float)Loc.Y;

	if (ToShore < 900.f)
	{
		Boat->bDriving = false;
		Stage = EBAStage::Victory;
		for (TActorIterator<ABAShell> It(GetWorld()); It; ++It)
		{
			It->Destroy();
		}
		return;
	}

	// Тяжёлые снаряды: один по курсу лодки, остальные рядом
	const TArray<FVector>& Guns = Map->ShoreGuns;
	const float Progress = CrossingProgress();
	ShellTimer -= DeltaSeconds;
	if (ShellTimer <= 0.f && Guns.Num() > 0)
	{
		ShellTimer = FMath::Lerp(BACfg::ShellIntervalFar, BACfg::ShellIntervalNear, Progress);
		const int32 Salvo = Progress > 0.5f ? 3 : 2;
		for (int32 i = 0; i < Salvo; ++i)
		{
			const FVector From = Guns[FMath::RandRange(0, Guns.Num() - 1)];
			FVector Impact = PredictBoat(From, BACfg::ShellSpeed);
			const float Spread = i == 0 ? 450.f : 2600.f;
			Impact.X += FMath::FRandRange(-Spread, Spread);
			Impact.Y = FMath::Min(Impact.Y + FMath::FRandRange(-Spread, Spread), (double)BACfg::FarShoreY - 500.0);
			Impact.Z = 0.0;
			ABAShell::FireShell(GetWorld(), Boat, From, Impact);
		}
	}

	// Пулемёты подключаются ближе к берегу и бьют очередями
	if (ToShore < BACfg::MachineGunRange && Guns.Num() > 0)
	{
		GunTimer -= DeltaSeconds;
		if (GunTimer <= 0.f)
		{
			if (GunBurst <= 0)
			{
				GunBurst = 9;
				GunIndex = FMath::RandRange(0, Guns.Num() - 1);
			}
			const FVector From = Guns[GunIndex] + FVector(120.0, 0.0, 0.0);
			const FVector Aim = PredictBoat(From, 22000.f) + FVector(FMath::FRandRange(-420.f, 420.f), 0.f, FMath::FRandRange(0.f, 160.f));
			ABAShell::FireBullet(GetWorld(), Boat, From, Aim);
			BA::PlaySfx(GetWorld(), EBASfx::EnemyRifle, Loc + (From - Loc) * 0.15, 0.6f);
			--GunBurst;
			GunTimer = GunBurst > 0 ? 0.11f : FMath::FRandRange(1.3f, 2.4f);
		}
	}
}

// ---------------------------------------------------------- Гибель и повтор

void ABAGameMode::OnPlayerKilled()
{
	if (Stage != EBAStage::Dead)
	{
		StageBeforeDeath = Stage;
		Stage = EBAStage::Dead;
		DeadTime = 0.f;
		++Deaths;
	}
}

void ABAGameMode::OnBoatDestroyed()
{
	OnPlayerKilled();
}

void ABAGameMode::Retry()
{
	if (StageBeforeDeath == EBAStage::Boat)
	{
		StartCrossing();
		return;
	}

	ClearEnemies();
	for (const TWeakObjectPtr<ABASupply>& Box : Supplies)
	{
		if (Box.IsValid())
		{
			Box->Destroy();
		}
	}
	Supplies.Empty();

	if (StageBeforeDeath == EBAStage::Fight)
	{
		const float X = BACfg::ZoneStartX + Zone * BACfg::ZoneLength;
		SpawnSoldier(BA::OnGround(X - (Zone == 0 ? 3000.f : 700.f), -2200.f, 100.f));
		StartZone(Zone);
		ShowMessage(FString::Printf(TEXT("Рубеж %d из %d"), Zone + 1, BACfg::NumZones), 3.f);
	}
	else
	{
		SpawnSoldier(BA::OnGround(BACfg::PierX - 1900.f, -1800.f, 100.f));
		PlaceSupply(BA::OnGround(BACfg::PierX - 400.f, -1700.f));
		Stage = EBAStage::GoToPier;
	}
}

// ------------------------------------------------------------- Главный цикл

void ABAGameMode::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);

	APlayerController* Player = LocalPlayer();
	if (!Player)
	{
		return;
	}
	if (!bStarted)
	{
		Begin(Player);
		return;
	}

	// Пауза: P — включить и выключить, Q на паузе — выход
	const bool bPaused = UGameplayStatics::IsGamePaused(this);
	if (Player->WasInputKeyJustPressed(EKeys::P))
	{
		UGameplayStatics::SetGamePaused(this, !bPaused);
		return;
	}
	if (bPaused)
	{
		if (Player->WasInputKeyJustPressed(EKeys::Q))
		{
			Player->ConsoleCommand(TEXT("quit"));
		}
		return;
	}

	// Чувствительность мыши: клавиши - и =
	const bool bSlower = Player->WasInputKeyJustPressed(EKeys::Hyphen);
	const bool bFaster = Player->WasInputKeyJustPressed(EKeys::Equals);
	if (bSlower || bFaster)
	{
		MouseScale = FMath::Clamp(MouseScale * (bFaster ? 1.15f : 0.87f), 0.05f, 10.f);
		if (Soldier)
		{
			Soldier->MouseScale = MouseScale;
		}
		Boat->MouseScale = MouseScale;
		ShowMessage(FString::Printf(TEXT("Чувствительность мыши: %.2f"), MouseScale), 1.5f);
	}

	MessageLeft -= DeltaSeconds;
	if (Stage != EBAStage::Dead && Stage != EBAStage::Victory)
	{
		PlayTime += DeltaSeconds;
	}

	for (int32 i = SpawnQueue.Num() - 1; i >= 0; --i)
	{
		SpawnQueue[i].Delay -= DeltaSeconds;
		if (SpawnQueue[i].Delay <= 0.f)
		{
			const int32 CoverSet = SpawnQueue[i].CoverSet;
			SpawnQueue.RemoveAt(i);
			SpawnEnemy(CoverSet, false);
		}
	}

	switch (Stage)
	{
	case EBAStage::Fight:
		TickFight();
		break;

	case EBAStage::GoToPier:
		if (Soldier && FVector::Dist2D(Soldier->GetActorLocation(), FVector(BACfg::PierX, -900.f, 0.f)) < 1300.0)
		{
			Stage = EBAStage::Hold;
			HoldLeft = BACfg::HoldTime;
			HoldWaveTimer = 1.f;
			ShowMessage(TEXT("Мотор не заводится!\nУдержите причал, пока его чинят"), 5.f);
		}
		break;

	case EBAStage::Hold:
		TickHold(DeltaSeconds);
		break;

	case EBAStage::Board:
		if (Soldier && FVector::Dist2D(Soldier->GetActorLocation(), Boat->GetActorLocation()) < 950.0
			&& Player->WasInputKeyJustPressed(EKeys::E))
		{
			StartCrossing();
		}
		break;

	case EBAStage::Boat:
		TickBoat(DeltaSeconds);
		break;

	case EBAStage::Dead:
		DeadTime += DeltaSeconds;
		if (DeadTime > 0.8f && Player->WasInputKeyJustPressed(EKeys::Enter))
		{
			Retry();
		}
		break;

	case EBAStage::Victory:
		if (Player->WasInputKeyJustPressed(EKeys::Enter))
		{
			Player->RestartLevel();
		}
		break;
	}
}

// --------------------------------------------------------- Тексты интерфейса

void ABAGameMode::ShowMessage(const FString& Text, float Seconds)
{
	Message = Text;
	MessageLeft = Seconds;
}

FString ABAGameMode::MessageText() const
{
	return MessageLeft > 0.f ? Message : FString();
}

FVector ABAGameMode::GoalLocation() const
{
	switch (Stage)
	{
	case EBAStage::Fight:    return FVector(ABAWorld::BarrierX(Zone), -2000.f, 0.f);
	case EBAStage::GoToPier:
	case EBAStage::Hold:     return FVector(BACfg::PierX, -900.f, 0.f);
	case EBAStage::Boat:     return FVector(BACfg::PierX, BACfg::FarShoreY, 0.f);
	default:                 return FVector(BACfg::PierX, BACfg::BoatStartY, 0.f);
	}
}

FString ABAGameMode::ObjectiveText() const
{
	switch (Stage)
	{
	case EBAStage::Fight:
		return FString::Printf(TEXT("Рубеж %d/%d. Уничтожьте врагов: осталось %d"), Zone + 1, BACfg::NumZones,
			Alive + SpawnQueue.Num() + (Wave == 0 ? BACfg::SecondWave[Zone] : 0));
	case EBAStage::GoToPier:
		return TEXT("Доберитесь до причала с красным флагом");
	case EBAStage::Hold:
		return FString::Printf(TEXT("Удерживайте причал: %d с"), FMath::Max(0, FMath::CeilToInt32(HoldLeft)));
	case EBAStage::Board:
		if (Soldier && Boat && FVector::Dist2D(Soldier->GetActorLocation(), Boat->GetActorLocation()) < 950.0)
		{
			return TEXT("Нажмите E, чтобы сесть в лодку");
		}
		return TEXT("Пройдите по причалу к лодке");
	case EBAStage::Boat:
		return TEXT("Переплывите на другой берег");
	default:
		return FString();
	}
}

FString ABAGameMode::DistanceText() const
{
	const APlayerController* Player = LocalPlayer();
	const APawn* Me = Player ? Player->GetPawn() : nullptr;
	if (!Me || Stage == EBAStage::Dead || Stage == EBAStage::Victory)
	{
		return FString();
	}
	const FVector To = GoalLocation() - Me->GetActorLocation();
	const double Meters = (Stage == EBAStage::Boat ? FMath::Abs(To.Y) : To.Size2D()) / 100.0;

	// Стрелка к цели относительно взгляда
	const double Angle = FRotator::NormalizeAxis(To.Rotation().Yaw - Player->GetControlRotation().Yaw);
	const TCHAR* Arrow = TEXT("\u2191");
	if (FMath::Abs(Angle) > 135.0)
	{
		Arrow = TEXT("\u2193");
	}
	else if (Angle > 25.0)
	{
		Arrow = TEXT("\u2192");
	}
	else if (Angle < -25.0)
	{
		Arrow = TEXT("\u2190");
	}
	return FString::Printf(TEXT("%s  %d м"), Arrow, FMath::RoundToInt32((float)Meters));
}

float ABAGameMode::CrossingProgress() const
{
	if (!Boat)
	{
		return 0.f;
	}
	return FMath::Clamp(((float)Boat->GetActorLocation().Y - BACfg::BoatStartY) / (BACfg::FarShoreY - BACfg::BoatStartY), 0.f, 1.f);
}

float ABAGameMode::RedFlash() const
{
	if (Soldier)
	{
		// Чем меньше здоровья, тем краснее края даже без попаданий
		const float Low = FMath::Clamp(0.4f - Soldier->Health / BACfg::PlayerHealth, 0.f, 0.4f);
		return FMath::Clamp(Soldier->RedFlash * 0.4f + Low * 0.6f, 0.f, 0.6f);
	}
	return Boat ? Boat->RedFlash * 0.35f : 0.f;
}

FString ABAGameMode::ScreenTitle() const
{
	if (UGameplayStatics::IsGamePaused(this))
	{
		return TEXT("ПАУЗА");
	}
	if (Stage == EBAStage::Dead)
	{
		return StageBeforeDeath == EBAStage::Boat ? TEXT("ЛОДКА ПОТОПЛЕНА") : TEXT("ВЫ ПОГИБЛИ");
	}
	if (Stage == EBAStage::Victory)
	{
		return TEXT("БЕРЕГ ДОСТИГНУТ");
	}
	return FString();
}

FString ABAGameMode::ScreenDetails() const
{
	if (UGameplayStatics::IsGamePaused(this))
	{
		return TEXT("P: продолжить      Q: выйти из игры");
	}
	if (Stage == EBAStage::Dead)
	{
		return TEXT("Enter: начать этот участок заново");
	}
	if (Stage == EBAStage::Victory)
	{
		const int32 Total = FMath::RoundToInt32(PlayTime);
		return FString::Printf(TEXT("Время: %d:%02d      Убито врагов: %d      Гибелей: %d\n\nEnter: сыграть ещё раз"),
			Total / 60, Total % 60, Kills, Deaths);
	}
	return FString();
}
