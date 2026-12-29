-- Сборка файла карты: lune run build.luau
local fs, roblox, luau = require("@lune/fs"), require("@lune/roblox"), require("@lune/luau")
local function env(extra)
	local e = { math = math, table = table, string = string, pairs = pairs, ipairs = ipairs, tostring = tostring, print = print }
	for k, v in roblox do e[k] = v end
	for k, v in extra do e[k] = v end
	return e
end
-- Своя случайность: карта каждый раз получается одинаковой
local RandomShim = { new = function(seed)
	return { NextNumber = function(_, a, b)
		seed = (seed * 16807) % 2147483647
		return (a or 0) + seed / 2147483647 * ((b or 1) - (a or 0))
	end }
end }
local function src(n) return fs.readFile("src/" .. n) end
local config = luau.load(src("Config.luau"))()
local heights = luau.load(src("Heights.luau"), { environment = env({ script = { Parent = { Config = 1 } }, require = function() return config end }) })()
local builder = luau.load(src("MapBuilder.luau"), { debugName = "MapBuilder", environment = env({ Random = RandomShim }) })

local place = roblox.Instance.new("DataModel")
local function svc(n) return place:GetService(n) end
local function make(class, name, parent, props)
	local o = roblox.Instance.new(class)
	o.Name = name
	for k, v in props or {} do o[k] = v end
	o.Parent = parent
	return o
end
local ws, RS, L = svc("Workspace"), svc("ReplicatedStorage"), svc("Lighting")
ws.StreamingEnabled = false
local map = make("Folder", "Map", ws)
builder(config, heights).build(map, RS)

make("ModuleScript", "Config", RS, { Source = src("Config.luau") })
make("ModuleScript", "Heights", RS, { Source = src("Heights.luau") })
make("Script", "Landscape", svc("ServerScriptService"), { Source = src("Landscape.server.luau") })
make("LocalScript", "Game", make("StarterPlayerScripts", "StarterPlayerScripts", svc("StarterPlayer")), { Source = src("Game.client.luau") })
make("Sound", "BoatSound", svc("SoundService"), { Looped = true, Volume = 3 })
local col, E = roblox.Color3.fromRGB, roblox.Enum
L.Technology, L.ClockTime, L.Brightness, L.GlobalShadows = E.Technology.Future, 16.9, 2.6, true
L.Ambient, L.OutdoorAmbient, L.ExposureCompensation = col(70, 66, 74), col(118, 112, 122), 0.1
make("Atmosphere", "Atmosphere", L, { Density = 0.3, Offset = 0.2, Color = col(214, 190, 166), Decay = col(140, 110, 96), Glare = 0.5, Haze = 1.7 })
make("BloomEffect", "Bloom", L, { Intensity = 0.5, Size = 28, Threshold = 1.4 })
make("SunRaysEffect", "SunRays", L, { Intensity = 0.09, Spread = 0.8 })
make("ColorCorrectionEffect", "Color", L, { Contrast = 0.1, Saturation = -0.08, TintColor = col(255, 244, 230) })
fs.writeFile("PosledniyBereg.rbxl", roblox.serializePlace(place))
print("готово, деталей:", #map:GetDescendants())
