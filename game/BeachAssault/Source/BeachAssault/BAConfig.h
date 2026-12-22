#pragma once

#include "CoreMinimal.h"

/**
 * ВСЕ НАСТРОЙКИ ИГРЫ ЗДЕСЬ.
 * Расстояния в сантиметрах (100 = 1 метр), время в секундах.
 */
namespace BACfg
{
	// ---------- Миссия 1: побережье ----------
	constexpr int32 NumZones = 6;              // сколько рубежей на пути к лодке
	constexpr float ZoneStartX = 3000.f;       // где начинается первый рубеж
	constexpr float ZoneLength = 9000.f;       // длина одного рубежа (90 м)
	constexpr float HoldTime = 45.f;           // сколько держать причал

	// Враги на каждом рубеже: первая волна и подкрепление
	constexpr int32 FirstWave[NumZones]  = { 3, 4, 4, 4, 5, 5 };
	constexpr int32 SecondWave[NumZones] = { 3, 3, 4, 5, 5, 6 };
	constexpr int32 HoldWaveSize = 3;
	constexpr float HoldWaveEvery = 12.f;

	// Игрок
	constexpr float PlayerHealth = 100.f;
	constexpr float RegenDelay = 5.f;
	constexpr float RegenPerSecond = 14.f;
	constexpr float WalkSpeed = 430.f;
	constexpr float SprintSpeed = 680.f;
	constexpr int32 MagSize = 30;
	constexpr int32 StartAmmo = 180;
	constexpr int32 StartGrenades = 3;
	constexpr float RifleDamage = 36.f;
	constexpr float HeadMultiplier = 4.f;
	constexpr float ShotInterval = 0.1f;

	// Враг
	constexpr float EnemyHealth = 100.f;
	constexpr float EnemyDamage = 6.f;
	constexpr float EnemySpeed = 420.f;
	constexpr float EnemyBestAccuracy = 0.5f;  // шанс попасть вблизи (0..1)

	// ---------- Причал ----------
	constexpr float PierX = ZoneStartX + NumZones * ZoneLength + 2500.f;
	constexpr float BoatStartY = 1500.f;

	// ---------- Миссия 2: лодка ----------
	constexpr float FarShoreY = 140000.f;      // дальний берег: 1,4 км
	constexpr float SeaHalfWidth = 8000.f;     // насколько можно отклониться вбок
	constexpr float BoatHealth = 100.f;
	constexpr float BoatSpeed = 1500.f;
	constexpr float BoatBoostSpeed = 2100.f;
	constexpr float BoatTurnRate = 58.f;       // градусов в секунду
	constexpr float ShellDamage = 16.f;
	constexpr float ShellRadius = 520.f;
	constexpr float ShellSpeed = 13000.f;
	constexpr float ShellIntervalFar = 3.2f;   // пауза между залпами вдали от берега
	constexpr float ShellIntervalNear = 2.2f;  // и вблизи
	constexpr float ShellWarning = 3.4f;       // за сколько секунд видно красный круг
	constexpr float MachineGunRange = 65000.f; // с какого расстояния бьют пулемёты
	constexpr float MachineGunDamage = 1.f;
	constexpr float MineDamage = 30.f;
	constexpr int32 NumMines = 45;
	constexpr int32 NumWrecks = 9;
	constexpr int32 NumRepairKits = 5;
}
