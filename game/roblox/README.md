# Последний берег для Roblox

`PosledniyBereg.rbxl` — готовая карта. Нужен компьютер с Roblox Studio (бесплатно: create.roblox.com).

## Запуск

1. Откройте `PosledniyBereg.rbxl` двойным щелчком.
2. Нажмите Play (F5). Песок и море появляются при запуске, в редакторе их не видно.

## Звук «Свои» на лодке

Roblox играет только звуки, загруженные в ваш аккаунт.

1. На create.roblox.com откройте Development Items → Audio и загрузите `svoi.ogg`.
2. Скопируйте номер звука (Asset ID).
3. В Studio: Explorer → SoundService → BoatSound, в поле SoundId вставьте `rbxassetid://НОМЕР`. Громкость там же, поле Volume.

## Выложить игру

File → Publish to Roblox. Каждый игрок проходит миссию сам, своих врагов и лодку другие не видят.

## Для правок

Сложность и надпись: ReplicatedStorage → Config. Исходники лежат в `src`, сборка файла: `lune run build.luau`.
