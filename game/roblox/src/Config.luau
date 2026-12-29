-- Все настройки игры. Размеры в стадах (рост игрока около 5).
return {
	-- Надпись над лодкой. Видна только во время плавания.
	Talk = "Свои, свои!",

	-- Берег: короткий, около минуты
	FirstWave = 5, -- врагов сразу
	SecondWave = 5, -- врагов в подкреплении
	EnemyDamage = 4,
	EnemyAccuracy = 0.32,
	WalkSpeed = 18,
	RunSpeed = 26,

	-- Оружие: обойма бесконечная
	Damage = 36,
	HeadMultiplier = 4,
	FireRate = 0.1,

	-- Лодка
	BoatSpeed = 36,
	BoostSpeed = 50,
	SeaWidth = 180, -- на сколько можно уйти в сторону от причала
	ShellDamage = 11,
	ShellRadius = 15,
	ShellSpeed = 320,
	ShellFar = 3.2, -- пауза между залпами в начале пути
	ShellNear = 2.2, -- и в конце
	Warning = 3.4, -- за сколько секунд виден красный круг
	MineDamage = 20,
	Repair = 30,

	-- Разметка карты
	PierX = 250,
	FarZ = 2700,
}
