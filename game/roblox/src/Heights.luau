-- Высота песка в точке карты
local FAR = require(script.Parent.Config).FarZ
return function(x, z)
	if z > FAR - 400 then
		local d = z - FAR -- дальний берег поднимается от воды
		local n = math.noise(x * 0.012, z * 0.02, 7) * 10
		if d < 0 then return math.max(-14, d * 0.22) end
		return d < 60 and 1 + d * 0.05 or 4 + (d - 60) * 0.33 + n * math.min(1, (d - 60) / 40)
	end
	if z > -8 then return math.max(-14, 3.6 - (z + 8) * 0.2) end
	local bump = math.noise(x * 0.05, z * 0.05, 3) * 0.7
	if z > -92 then return 3.6 + bump * math.min(1, (-8 - z) / 12) end
	local k = math.min(1, (-92 - z) / 52)
	return 3.6 + bump + k * k * (3 - 2 * k) * (27 + math.noise(x * 0.014, z * 0.02, 1) * 16)
end
