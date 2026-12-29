-- Строит карту, лодку, солдат и оружие. Запускается при сборке файла, результат уже лежит в карте.
local C, H = ... -- настройки и высоты передаёт сборщик
local M = {}
local rnd = Random.new(1944)
local V, CF, A = Vector3.new, CFrame.new, CFrame.Angles
local rgb = Color3.fromRGB
local Mat = Enum.Material
local COL = {
	bag = rgb(150, 132, 96), bag2 = rgb(128, 111, 79), conc = rgb(150, 147, 138), rust = rgb(104, 70, 52), steel = rgb(84, 86, 88),
	wood = rgb(128, 96, 66), wood2 = rgb(100, 74, 50), dark = rgb(26, 25, 24), burnt = rgb(48, 43, 39), grey = rgb(98, 107, 109), olive = rgb(88, 94, 58), red = rgb(176, 36, 28),
}

local function part(parent, size, cf, color, mat, opt)
	local p = Instance.new("Part")
	p.Anchored, p.Size, p.CFrame, p.Color, p.Material = true, size, cf, color, mat or Mat.Metal
	p.TopSurface, p.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
	if opt then
		if opt.ball then
			local m = Instance.new("SpecialMesh")
			m.MeshType = Enum.MeshType.Sphere
			m.Parent = p
		end
		if opt.cyl then p.Shape = Enum.PartType.Cylinder end
		if opt.wedge then p.Shape = Enum.PartType.Wedge end
		if opt.ghost then p.CanCollide = false end
		if opt.air then p.CanQuery, p.CanTouch = false, false end
		if opt.hide then p.Transparency, p.CastShadow = 1, false end
		if opt.name then p.Name = opt.name end
		if opt.alpha then p.Transparency = opt.alpha end
	end
	p.Parent = parent
	return p
end
-- Балка или труба между двумя точками
local function beam(parent, a, b, w, color, mat, opt)
	return part(parent, V(w, w, (b - a).Magnitude), CFrame.lookAt((a + b) / 2, b), color, mat, opt or { ghost = true })
end
local function model(parent, name)
	local m = Instance.new("Model")
	m.Name = name
	m.Parent = parent
	return m
end
local function at(x, z, yaw) return CF(x, H(x, z), z) * A(0, yaw or 0, 0) end
local UP = A(0, 0, math.pi / 2) -- ставит цилиндр вертикально

function M.bags(parent, x, z, yaw, len, rows)
	local m, base, n = model(parent, "Sandbags"), at(x, z, yaw), math.floor(len / 2.3)
	for r = 0, rows - 1 do
		for i = 0, n - 1 - r % 2 do
			for k = 0, (r < 2 and 1 or 0) do
				local o = (i + 0.5 + r % 2 * 0.5 - n / 2) * 2.3
				part(m, V(1.7, 1.15, 2.6), base * CF((r < 2 and (k * 1.4 - 0.7) or 0) + rnd:NextNumber(-0.1, 0.1), 0.3 + r * 0.82, o) * A(rnd:NextNumber(-0.07, 0.07), rnd:NextNumber(-0.14, 0.14), 0), (i + r + k) % 3 == 0 and COL.bag2 or COL.bag, Mat.Fabric, { ball = true, ghost = true, air = true })
			end
		end
	end
	part(m, V(1.9, rows * 0.85 + 0.6, len), base * CF(0, rows * 0.42, 0), COL.bag, Mat.Fabric, { hide = true, name = "Cover" })
end
function M.hedgehog(parent, x, z, yaw)
	local m, b = model(parent, "Hedgehog"), at(x, z, yaw) * CF(0, 1.6, 0)
	for _, r in { A(0, 0, 0.82), A(0.95, 1.57, 0.3), A(-0.8, 0.7, -0.75) } do
		part(m, V(5.6, 0.12, 0.6), b * r * CF(0, 0.25, 0), COL.rust, Mat.CorrodedMetal)
		part(m, V(5.6, 0.12, 0.6), b * r * CF(0, -0.25, 0), COL.rust, Mat.CorrodedMetal)
		part(m, V(5.6, 0.5, 0.12), b * r, COL.rust, Mat.CorrodedMetal)
	end
end
function M.bunker(parent, x, z, yaw, s)
	local m, b = model(parent, "Bunker"), at(x, z, yaw) * CF(0, -1, 0)
	local function q(w, h, d, px, py, pz, c, mat) return part(m, V(w, h, d) * s, b * CF(px * s, py * s, pz * s), c or COL.conc, mat or Mat.Concrete) end
	q(14, 5.4, 23, 0, 2.7, 0)
	q(16, 2.2, 25.5, 0, 9.4, 0)
	q(11, 1.4, 20, 0.6, 11, 0)
	q(13, 3, 3.6, 0, 6.8, 9.6)
	q(13, 3, 3.6, 0, 6.8, -9.6)
	q(11, 3, 16, 1, 6.8, 0, COL.dark, Mat.SmoothPlastic)
	for i = -2, 2 do q(0.25, 3, 0.25, -5.8, 6.8, i * 3.2, COL.steel, Mat.Metal) end
	part(m, V(7, 0.5, 0.5) * s, b * CF(-8 * s, 6.6 * s, 1.5 * s), COL.dark, Mat.Metal, { cyl = true })
	return m
end
function M.crates(parent, x, z, yaw)
	local m, b = model(parent, "Crates"), at(x, z, yaw)
	local function crate(px, py, pz, s, r, c)
		local k = b * CF(px, py, pz) * A(0, r, 0)
		part(m, V(s, s, s), k, c, Mat.WoodPlanks)
		for _, e in { -1, 1 } do
			for _, f in { -1, 1 } do
				part(m, V(s + 0.12, 0.35, 0.35), k * CF(0, e * s * 0.46, f * s * 0.46), COL.wood2, Mat.Wood, { ghost = true })
				part(m, V(0.35, s + 0.12, 0.35), k * CF(e * s * 0.46, 0, f * s * 0.46), COL.wood2, Mat.Wood, { ghost = true })
			end
		end
	end
	crate(0, 1.5, 0, 3.2, 0.1, COL.wood)
	crate(0.3, 1.4, 3.7, 3, -0.2, COL.wood)
	crate(0, 4.2, 1.7, 2.4, 0.4, COL.olive)
	part(m, V(2.8, 1.9, 1.9), b * CF(-0.5, 1.4, -3) * UP, COL.olive, Mat.CorrodedMetal, { cyl = true })
end
function M.tank(parent, x, z, yaw)
	local m, b = model(parent, "Tank"), at(x, z, yaw) * CF(0, -0.4, 0) * A(0.04, 0, 0.06)
	local function q(sz, px, py, pz, c, mat, r, o) return part(m, sz, b * CF(px, py, pz) * (r or CF()), c or COL.burnt, mat or Mat.CorrodedMetal, o) end
	q(V(17, 2.6, 6), 0, 3.4, 0)
	q(V(6, 1.8, 3), 10, 3.4, 0, nil, nil, A(0, -math.pi / 2, 0), { wedge = true })
	for _, s in { -1, 1 } do
		q(V(15, 3.4, 2), 0, 1.9, s * 4, COL.dark)
		q(V(3.4, 2, 3.4), 7.5, 1.9, s * 4, COL.dark, nil, A(0, math.pi / 2, 0), { cyl = true })
		q(V(3.4, 2, 3.4), -7.5, 1.9, s * 4, COL.dark, nil, A(0, math.pi / 2, 0), { cyl = true })
		q(V(20, 0.2, 2.4), 0, 3.9, s * 4)
		for i = 0, 5 do q(V(0.4, 2.3, 2.3), -6.2 + i * 2.5, 1.5, s * 5.05, COL.steel, nil, A(0, math.pi / 2, 0), { cyl = true, ghost = true }) end
	end
	local t = CF(-0.6, 5.7, 0) * A(0, 0.5, 0)
	local function u(sz, c, r, o) part(m, sz, b * t * r, c, Mat.CorrodedMetal, o) end
	u(V(6.4, 2.2, 5.4), COL.burnt, CF(0, 0, 0))
	u(V(5.4, 2.2, 1.8), COL.burnt, CF(4.1, 0, 0) * A(0, -math.pi / 2, 0), { wedge = true })
	u(V(0.7, 2, 2), COL.rust, CF(-1.4, 1.3, 0.9) * UP, { cyl = true })
	u(V(12, 0.6, 0.6), COL.dark, CF(9.5, 0, 0) * A(0, 0, -0.06), { cyl = true })
	u(V(1.2, 0.9, 0.9), COL.dark, CF(15.4, -0.36, 0) * A(0, 0, -0.06), { cyl = true })
	local f = part(m, V(3, 1, 3), b * t * CF(-1, 1.4, 0), COL.dark, Mat.CorrodedMetal, { hide = true, ghost = true, air = true, name = "Smoke" })
	return f
end
function M.craft(parent, x, z, yaw)
	local m, b = model(parent, "LandingCraft"), at(x, z, yaw) * CF(0, 0.4, 0) * A(0.06, 0, 0.05)
	local function q(sz, cf, c, mat) part(m, sz, b * cf, c or COL.grey, mat or Mat.Metal) end
	for _, s in { -1, 1 } do
		q(V(30, 6, 0.5), CF(0, 3, s * 5.6))
		q(V(30, 0.4, 1), CF(0, 6.1, s * 5.7), COL.steel)
		for i = 0, 7 do q(V(0.3, 5.6, 0.3), CF(-14 + i * 4, 3, s * 5.25), COL.steel) end
	end
	q(V(30, 0.5, 11), CF(0, 0.3, 0), COL.wood2, Mat.WoodPlanks)
	q(V(0.5, 6, 11), CF(-15, 3, 0))
	q(V(8, 0.4, 10.6), CF(18.7, 0.2, 0) * A(0, 0, -0.12))
	q(V(4.4, 5, 4.4), CF(-12, 5.6, -3))
end
function M.tree(parent, x, z)
	local m = model(parent, "BurntTree")
	local p, w = V(x, H(x, z) - 1, z), 1.3
	for i = 1, 5 do
		local q = p + V(rnd:NextNumber(-1, 1), rnd:NextNumber(3, 5), rnd:NextNumber(-1, 1))
		beam(m, p, q, w, COL.burnt, Mat.Wood)
		if i > 1 then
			for _ = 1, 2 do
				local a, l = rnd:NextNumber(0, 6.28), rnd:NextNumber(2, 5)
				local e = q + V(math.cos(a) * l, l * 0.5, math.sin(a) * l)
				beam(m, q, e, w * 0.4, COL.burnt, Mat.Wood)
				beam(m, e, e + V(math.cos(a + 0.6) * l * 0.6, l * 0.6, math.sin(a + 0.6) * l * 0.6), w * 0.22, COL.burnt, Mat.Wood)
			end
		end
		p, w = q, w * 0.8
	end
end
function M.wire(parent, x0, z0, x1, z1)
	local m, L, last = model(parent, "BarbedWire"), math.sqrt((x1 - x0) ^ 2 + (z1 - z0) ^ 2), nil
	local n = math.floor(L / 0.75)
	for i = 0, n do
		local t = i / n
		local x, z, a = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, i * 1.15
		local p = V(x + math.cos(a) * 1.3, H(x, z) + 1.4 + math.sin(a) * 1.3, z)
		if last then beam(m, last, p, 0.07, COL.steel, Mat.Metal, { ghost = true, air = true }) end
		last = p
	end
	for i = 0, math.floor(L / 8) do
		local t = i * 8 / L
		local x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
		part(m, V(4.4, 0.35, 0.35), CF(x, H(x, z) + 1.6, z) * UP, COL.wood2, Mat.Wood, { cyl = true, ghost = true })
	end
end

-- Солдат смотрит вдоль -Z. Атрибут Limb говорит игре, какой частью тела двигать.
function M.soldier(parent, name, ally)
	local m = model(parent, name)
	local cloth = ally and rgb(142, 128, 88) or rgb(86, 92, 78)
	local pants = ally and rgb(118, 105, 74) or rgb(70, 73, 66)
	local gear, helm = rgb(72, 54, 38), ally and rgb(92, 98, 60) or rgb(66, 72, 68)
	local function q(limb, sz, cf, c, mat, o)
		o = o or {}
		o.ghost = true
		local p = part(m, sz, cf, c, mat or Mat.Fabric, o)
		p:SetAttribute("Limb", limb)
		return p
	end
	local root = q("Body", V(1, 1, 1), CF(0, 3, 0), cloth, nil, { hide = true, air = true, name = "Root" })
	m.PrimaryPart = root
	q("Body", V(1.7, 1.9, 0.95), CF(0, 3.95, 0), cloth, nil, { name = "Torso" })
	q("Body", V(1.8, 0.7, 1.05), CF(0, 2.95, 0), cloth)
	q("Body", V(1.86, 0.3, 1.12), CF(0, 3.15, 0), gear, Mat.Leather)
	for _, s in { -1, 1 } do
		q("Body", V(0.2, 1.8, 1.02), CF(s * 0.5, 4.02, 0), gear, Mat.Leather)
		q("Body", V(0.5, 0.45, 0.3), CF(s * 0.55, 3.2, -0.62), gear, Mat.Leather)
		q("Body", V(0.75, 0.75, 0.85), CF(s * 1, 4.6, 0), cloth, nil, { ball = true })
		q(s < 0 and "LegL" or "LegR", V(0.78, 1.5, 0.85), CF(s * 0.45, 1.95, 0), pants)
		q(s < 0 and "LegL" or "LegR", V(0.7, 1.15, 0.78), CF(s * 0.45, 0.75, 0), gear, Mat.Leather)
		q(s < 0 and "LegL" or "LegR", V(0.72, 0.4, 1.2), CF(s * 0.45, 0.2, -0.18), COL.dark, Mat.Leather)
		q(s < 0 and "LegL" or "LegR", V(0.6, 0.5, 0.2), CF(s * 0.45, 1.35, -0.42), gear, Mat.Leather)
	end
	q("Body", V(1.3, 1.3, 0.6), CF(0, 4.15, 0.75), rgb(84, 80, 58))
	q("Body", V(1.5, 0.5, 0.5), CF(0, 4.95, 0.75), rgb(104, 98, 74), nil, { cyl = true })
	q("Body", V(0.6, 0.4, 0.6), CF(0, 5, 0), gear)
	q("Body", V(0.95, 1.1, 1), CF(0, 5.55, 0), ally and rgb(214, 168, 130) or COL.dark, ally and Mat.SmoothPlastic or Mat.Leather, { ball = true, name = "Head" })
	q("Body", V(1.3, 0.95, 1.4), CF(0, 5.92, 0), helm, Mat.Metal, { ball = true, name = "HeadHelmet" })
	q("Body", V(0.16, 1.5, 1.6), CF(0, 5.78, 0) * UP, helm, Mat.Metal, { cyl = true, name = "HeadBrim" })
	if ally then
		for _, s in { -1, 1 } do q("Body", V(0.12, 0.12, 0.06), CF(s * 0.18, 5.55, -0.47), COL.dark, Mat.SmoothPlastic) end
	else
		q("Body", V(0.45, 0.42, 0.42), CF(0, 5.3, -0.6) * A(0, math.pi / 2, 0), rgb(92, 98, 84), Mat.Metal, { cyl = true, name = "HeadFilter" })
		for _, s in { -1, 1 } do q("Body", V(0.1, 0.32, 0.32), CF(s * 0.21, 5.62, -0.46) * A(0, math.pi / 2, 0), rgb(150, 170, 168), Mat.Glass, { cyl = true, name = "HeadGlass" }) end
	end
	-- Руки держат винтовку у плеча
	local function arm(a, e, h)
		local t = beam(m, a, e, 0.58, cloth, Mat.Fabric); t:SetAttribute("Limb", "Arms")
		local f = beam(m, e, h, 0.48, cloth, Mat.Fabric); f:SetAttribute("Limb", "Arms")
		q("Arms", V(0.42, 0.42, 0.45), CF(h), gear, Mat.Leather)
	end
	arm(V(1, 4.6, 0), V(1.15, 3.95, -0.6), V(0.42, 4.45, -1.05))
	arm(V(-1, 4.6, 0), V(-0.75, 4.1, -1.1), V(0.3, 4.5, -2.1))
	M.rifle(function(sz, cf, c, mat, o) q("Arms", sz, CF(0.4, 4.75, -1.1) * cf, c, mat, o) end)
	return m
end
-- Автомат: q(размер, место, цвет, материал)
function M.rifle(q)
	local wood = rgb(134, 84, 48)
	q(V(0.24, 0.4, 1.5), CF(0, 0, 0), COL.dark, Mat.Metal)
	q(V(0.2, 0.12, 1.3), CF(0, 0.24, 0), COL.steel, Mat.Metal)
	q(V(0.22, 0.44, 1.2), CF(0, -0.14, 1.3) * A(-0.1, 0, 0), wood, Mat.Wood)
	q(V(0.28, 0.3, 0.9), CF(0, -0.02, -1.15), wood, Mat.Wood)
	q(V(1.6, 0.12, 0.12), CF(0, 0.05, -2.2) * A(0, math.pi / 2, 0), COL.dark, Mat.Metal, { cyl = true, name = "Muzzle" })
	q(V(0.3, 0.2, 0.2), CF(0, 0.05, -2.95) * A(0, math.pi / 2, 0), COL.dark, Mat.Metal, { cyl = true })
	q(V(0.06, 0.3, 0.06), CF(0, 0.25, -2.75), COL.dark, Mat.Metal)
	q(V(0.2, 0.55, 0.36), CF(0, -0.42, -0.4) * A(0.12, 0, 0), COL.dark, Mat.Metal)
	q(V(0.2, 0.5, 0.34), CF(0, -0.85, -0.53) * A(0.4, 0, 0), COL.dark, Mat.Metal)
	q(V(0.2, 0.55, 0.26), CF(0, -0.42, 0.5) * A(-0.35, 0, 0), wood, Mat.Wood)
end
function M.gun(parent)
	local m = model(parent, "ViewGun")
	local function q(sz, cf, c, mat, o)
		o = o or {}
		o.ghost, o.air = true, true
		local p = part(m, sz, cf, c, mat, o)
		p.CastShadow = false
		return p
	end
	m.PrimaryPart = q(V(0.1, 0.1, 0.1), CF(), COL.dark, Mat.Metal, { hide = true, name = "Root" })
	M.rifle(q)
	local cloth, glove = rgb(142, 128, 88), rgb(84, 64, 46)
	local function arm(a, h)
		local s = beam(m, a, h, 0.52, cloth, Mat.Fabric, { ghost = true, air = true })
		s.CastShadow = false
		q(V(0.44, 0.44, 0.6), CFrame.lookAt(h, h + (h - a)), glove, Mat.Leather)
	end
	arm(V(1, -1.5, 2), V(0.06, -0.5, 0.55))
	arm(V(-1.2, -1.6, 1), V(-0.08, -0.25, -1.1))
end

-- Лодка смотрит носом вдоль -Z, вода на уровне нуля
function M.boat(parent)
	local m = model(parent, "Boat")
	local G, D = rgb(106, 118, 106), rgb(70, 78, 72)
	local function q(sz, cf, c, mat, o)
		o = o or {}
		o.ghost = true
		return part(m, sz, cf, c or G, mat or Mat.Metal, o)
	end
	m.PrimaryPart = q(V(1, 1, 1), CF(), G, nil, { hide = true, air = true, name = "Root" })
	q(V(6.4, 0.5, 15), CF(0, 0.1, 2.5), D)
	q(V(5.6, 0.12, 14), CF(0, 0.42, 2.6), COL.wood, Mat.WoodPlanks)
	for i = -2, 2 do q(V(0.06, 0.03, 14), CF(i * 1.1, 0.49, 2.6), COL.wood2, Mat.Wood) end
	q(V(6.8, 3, 0.5), CF(0, 1.4, 10)) -- корма
	for _, s in { -1, 1 } do
		q(V(0.4, 3.2, 15), CF(s * 3.4, 1.4, 2.5) * A(0, 0, -s * 0.1))
		q(V(0.6, 0.35, 15.3), CF(s * 3.58, 3.05, 2.4), COL.dark, Mat.Rubber)
		q(V(0.25, 0.3, 15), CF(s * 3.72, 2.1, 2.5), rgb(168, 156, 128), Mat.Wood)
		-- Скулы сходятся к носу
		local a, b = V(s * 3.4, 1.5, -5), V(0, 2.1, -12.4)
		q(V(0.4, 3.2, (b - a).Magnitude + 0.3), CFrame.lookAt((a + b) / 2, b) * A(0, 0, -s * 0.1))
		q(V(0.6, 0.35, (b - a).Magnitude + 0.4), CFrame.lookAt((a + b) / 2, b) * CF(s * 0.15, 1.65, 0), COL.dark, Mat.Rubber)
		q(V(0.3, 1.5, 1), CF(s * 2.6, 3.7, -2) * A(0.15, 0, 0), G)
		q(V(0.12, 1.6, 0.12), CF(s * 1.8, 4.2, -2.2) * A(0.25, 0, 0), COL.steel)
	end
	-- Палуба на носу лесенкой, чтобы закрыть клин
	for i = 0, 6 do q(V(6.4 * (1 - i / 7.4), 0.25, 1.06), CF(0, 2.35 + i * 0.09, -5.4 - i), D) end
	q(V(3.6, 2.6, 1.6), CF(0, 1.7, -2.4)) -- пульт
	q(V(3.6, 0.2, 1.3), CF(0, 3.05, -2.2) * A(-0.3, 0, 0), D)
	q(V(3.4, 1.4, 0.08), CF(0, 4.1, -2.6) * A(0.25, 0, 0), rgb(176, 200, 204), Mat.Glass, { alpha = 0.7 })
	q(V(0.14, 1.3, 1.3), CF(0, 3, -1.35) * A(0, math.pi / 2, 0.35), COL.dark, Mat.Metal, { cyl = true }) -- штурвал
	q(V(1.7, 2, 1.8), CF(0, 3, 11), rgb(44, 48, 51)) -- мотор
	q(V(1.6, 0.35, 1.7), CF(0, 4.1, 11), COL.red)
	q(V(0.5, 4.4, 0.8), CF(0, 0.2, 11.1), COL.dark)
	q(V(2, 1.5, 2.8), CF(1.9, 1.2, 8), COL.olive, Mat.WoodPlanks)
	for i = 0, 2 do q(V(1.1, 1.6, 0.6), CF(-2.2, 1.3, 7 + i * 0.75), i == 1 and rgb(125, 47, 34) or COL.olive) end
	q(V(0.4, 1.9, 1.9), CF(3.95, 2.3, 4) * A(0, 0, 0), rgb(201, 89, 42), Mat.SmoothPlastic, { cyl = true })
	q(V(0.42, 1.1, 1.1), CF(3.96, 2.3, 4), rgb(232, 226, 212), Mat.SmoothPlastic, { cyl = true })
	q(V(0.06, 8, 0.06), CF(2.8, 6.6, -1) * A(0.08, 0, 0), COL.dark)
	-- Свои на борту: пригнулись за бортами с автоматами
	for i, s in { -1, 1 } do
		local c = M.soldier(m, "Crew" .. i, true)
		for _, p in c:GetChildren() do
			local cf, l = p.CFrame, p:GetAttribute("Limb")
			if l == "LegL" or l == "LegR" then cf = CF(0, 2.7, 0) * A(l == "LegL" and 1.45 or 0.5, 0, 0) * CF(0, -2.7, 0) * cf end
			p.CFrame = CF(s * 1.9, -0.7, 3.4 + i * 0.8) * A(0, -s * 0.55, 0) * cf
		end
	end
	for _, d in { { "SprayL", -3.6, 0.6, -5 }, { "SprayR", 3.6, 0.6, -5 }, { "Prop", 0, 0.3, 12 }, { "WakeA", -3, 0.35, 11 }, { "WakeB", 3, 0.35, 11 }, { "Seat", 0, 0.5, 0.4 }, { "Speech", 0, 9.4, 1 } } do
		local p = q(V(0.2, 0.2, 0.2), CF(d[2], d[3], d[4]), G, nil, { hide = true, air = true, name = d[1] })
		Instance.new("Attachment").Parent = p
	end
	return m
end

function M.build(map, store)
	local PX, FZ = C.PierX, C.FarZ
	local covers = model(map, "Covers")
	-- Укрытия врагов: первый рубеж и подход к причалу
	for i, c in { { 112, -30 }, { 118, -58 }, { 128, -80 }, { 140, -42 }, { 146, -86 }, { 206, -34 }, { 212, -60 }, { 216, -82 }, { 226, -48 }, { 234, -72 } } do
		M.bags(map, c[1], c[2], rnd:NextNumber(-0.1, 0.1), 9, 4)
		local p = part(covers, V(1, 1, 1), at(c[1] + 3, c[2]), COL.red, nil, { hide = true, ghost = true, air = true, name = string.format("%02d", i) })
		p:SetAttribute("Wave", i <= 5 and 1 or 2)
	end
	-- Укрытия игрока
	for _, c in { { 34, -38 }, { 46, -66 }, { 70, -46 }, { 84, -74 }, { 164, -50 }, { 178, -74 } } do M.bags(map, c[1], c[2], rnd:NextNumber(-0.2, 0.2), 11, 4) end
	M.tank(map, 96, -22, 2.7); M.tank(map, 182, -96, 0.6)
	M.craft(map, 60, 4, 1.9)
	M.craft(map, 176, 6, 1.2)
	M.bunker(map, 158, -104, 0.2, 1)
	M.bunker(map, 300, -88, 0, 1)
	M.crates(map, 58, -84, 0.6); M.crates(map, 150, -66, 1.1); M.crates(map, 232, -40, 0.3); M.crates(map, 270, -30, 1.4)
	for i = 0, 10 do M.hedgehog(map, -6 + i * 24, 6 + rnd:NextNumber(-5, 9), rnd:NextNumber(0, 3)) end
	for i = 1, 5 do M.hedgehog(map, 20 + i * 38, -16 - i % 2 * 74, i) end
	M.wire(map, 88, -40, 90, -66); M.wire(map, 194, -20, 192, -44); M.wire(map, 300, -70, 298, -10)
	for _ = 1, 20 do M.tree(map, rnd:NextNumber(-60, 370), -rnd:NextNumber(112, 165)) end
	for _ = 1, 26 do
		local x, z, s = rnd:NextNumber(-60, 370), -rnd:NextNumber(98, 170), rnd:NextNumber(2, 8)
		part(map, V(s, s * 0.7, s * rnd:NextNumber(0.8, 1.4)), at(x, z, rnd:NextNumber(0, 6)) * CF(0, s * 0.15, 0) * A(0.2, 0, 0.3), rgb(120, 114, 104), Mat.Rock, { ball = true })
	end
	-- Причал и красный флаг
	local pier = model(map, "Pier")
	for i = 0, 39 do part(pier, V(12 + rnd:NextNumber(-0.4, 0.4), 0.4, 1.35), CF(PX, 3.4, -10 + i * 1.5) * A(0, rnd:NextNumber(-0.012, 0.012), 0), i % 3 == 0 and COL.wood2 or COL.wood, Mat.WoodPlanks) end
	for i = 0, 6 do for _, s in { -1, 1 } do part(pier, V(15, 1.1, 1.1), CF(PX + s * 6.3, -1.4, -9 + i * 9.4) * UP, COL.wood2, Mat.Wood, { cyl = true }) end end
	for _, s in { -1, 1 } do part(pier, V(0.5, 0.7, 60), CF(PX + s * 5, 2.9, 19), COL.wood2, Mat.Wood) end
	part(pier, V(24, 0.45, 0.45), CF(PX - 8.5, 14, -12) * UP, rgb(200, 194, 180), Mat.Wood, { cyl = true })
	part(pier, V(8, 4.8, 0.15), CF(PX - 4.3, 23, -12), COL.red, Mat.Fabric, { ghost = true, name = "Flag" })
	-- Невидимые границы: за берег и в воду мимо причала не уйти
	local function wall(sz, cf) part(map, sz, cf, COL.red, nil, { hide = true, name = "Border" }).CanQuery = false end
	wall(V(1, 80, 260), CF(-24, 30, -60)); wall(V(1, 80, 260), CF(330, 30, -60)); wall(V(400, 80, 1), CF(150, 30, -110))
	wall(V(PX + 18, 40, 1), CF((PX - 6.8 - 24) / 2, 12, 14)); wall(V(74, 40, 1), CF(PX + 43.5, 12, 14))
	wall(V(1, 30, 40), CF(PX - 6.6, 18.6, 33)); wall(V(1, 30, 40), CF(PX + 6.6, 18.6, 33)); wall(V(14, 30, 1), CF(PX, 18.6, 49.5))
	local sp = Instance.new("SpawnLocation")
	sp.Anchored, sp.Size, sp.CFrame, sp.Transparency, sp.CanCollide, sp.Neutral, sp.Duration = true, V(8, 1, 8), at(0, -48) * CF(0, 1, 0) * A(0, -math.pi / 2, 0), 1, false, true, 0
	sp.CanQuery = false
	sp.Parent = map

	-- Дальний берег: бункеры с пушками
	local far, guns = model(map, "FarShore"), model(map, "Guns")
	for i = 0, 7 do
		local x, z = PX - 280 + i * 80, FZ + 92 + rnd:NextNumber(-8, 8)
		M.bunker(far, x, z, -math.pi / 2, 1.7)
		local y = H(x, z)
		part(far, V(24, 1.6, 1.6), CF(x, y + 11.6, z - 20) * A(0, math.pi / 2, 0) * A(0, 0, 0.1), COL.steel, Mat.Metal, { cyl = true })
		part(guns, V(1, 1, 1), CF(x, y + 13, z - 32), COL.red, nil, { hide = true, ghost = true, air = true, name = "Gun" .. i + 1 })
	end
	for i = 0, 22 do M.hedgehog(far, PX - 330 + i * 30, FZ + rnd:NextNumber(4, 26), i) end
	for _ = 1, 14 do M.tree(far, PX + rnd:NextNumber(-380, 380), FZ + rnd:NextNumber(110, 150)) end
	M.craft(far, PX + 90, FZ + 8, 1.5)

	-- Море: обломки, ящики для починки, мины
	local sea, taken = model(map, "Sea"), {}
	local function place(n, gap, r, make)
		for i = 0, n - 1 do
			local x, z
			for _ = 1, 40 do
				x, z = PX + rnd:NextNumber(-C.SeaWidth + 8, C.SeaWidth - 8), 330 + (FZ - 560) * (i + rnd:NextNumber()) / n
				local ok = true
				for _, t in taken do if (V(t[1], 0, t[2]) - V(x, 0, z)).Magnitude < gap + t[3] then ok = false break end end
				if ok then break end
			end
			table.insert(taken, { x, z, r })
			local m = make(x, z)
			m:SetAttribute("Radius", r)
		end
	end
	place(8, 40, 15, function(x, z)
		local m = model(sea, "Wreck")
		local b = CF(x, -2, z) * A(0, rnd:NextNumber(0, 6.28), 0) * A(0.12, 0, 0.3)
		local function q(sz, cf, c, o) o = o or {} o.ghost = true return part(m, sz, b * cf, c, Mat.CorrodedMetal, o) end
		m.PrimaryPart = q(V(10, 9, 28), CF(0, 0, 0), COL.rust, { name = "Hull" })
		q(V(10, 9, 9), CF(0, 0.6, -18.3), COL.rust, { wedge = true })
		q(V(8, 7, 9), CF(0, 7, 7), COL.steel); q(V(6, 3, 6), CF(0, 11.5, 7.4), COL.burnt)
		q(V(6, 2.6, 2.6), CF(0, 8, 0) * UP, COL.burnt, { cyl = true })
		q(V(0.4, 17, 0.4), CF(0, 14, 4), COL.burnt); q(V(9, 0.4, 0.4), CF(0, 19, 4), COL.burnt)
		for i = 0, 6 do for _, s in { -1, 1 } do q(V(0.2, 2.4, 0.2), CF(s * 4.7, 5.6, -13 + i * 2.4), COL.burnt) end end
		q(V(3, 1, 3), CF(0, 12, 0), COL.burnt, { hide = true, air = true, name = "Smoke" })
		return m
	end)
	place(5, 24, 9, function(x, z)
		local m = model(sea, "Kit")
		local function q(sz, cf, c, mat, o) o = o or {} o.ghost = true return part(m, sz, CF(x, 0.8, z) * cf, c, mat, o) end
		m.PrimaryPart = q(V(5, 2.6, 4), CF(), rgb(182, 158, 122), Mat.WoodPlanks)
		for _, s in { -1, 1 } do q(V(0.5, 2.8, 4.2), CF(s * 1.7, 0, 0), COL.olive, Mat.Metal); q(V(5.6, 1.6, 1.6), CF(0, -0.7, s * 2.5), rgb(214, 140, 40), Mat.Metal, { cyl = true }) end
		q(V(0.2, 9, 0.2), CF(1.6, 5, 0), COL.steel, Mat.Metal); q(V(3, 2, 0.12), CF(3.2, 8.4, 0), rgb(58, 184, 82), Mat.Fabric)
		return m
	end)
	place(38, 18, 7, function(x, z)
		local m = model(sea, "Mine")
		local function q(sz, cf, c, o) o = o or {} o.ghost = true return part(m, sz, CF(x, 0.6, z) * cf, c, Mat.Metal, o) end
		m.PrimaryPart = q(V(4.4, 4.4, 4.4), CF(), rgb(54, 50, 47), { ball = true })
		q(V(0.3, 4.6, 4.6), UP, COL.dark, { cyl = true })
		for i = 0, 9 do
			local e = i < 6 and 0.4 or 1.05
			q(V(1, 0.45, 0.45), A(0, i * 2.4, 0) * A(0, 0, e) * CF(2.5, 0, 0), COL.red, { cyl = true })
		end
		return m
	end)
	-- Корабли на горизонте
	for _, s in { { -520, 1100, 1 }, { 900, 1500, 1.2 }, { 1020, 800, 0.9 }, { -600, 1900, 1.1 } } do
		local m, b = model(map, "Ship"), CF(s[1], 0, s[2]) * A(0, rnd:NextNumber(-0.4, 0.4), 0)
		for _, q in { { 170, 16, 24, 0, 8 }, { 50, 14, 18, -10, 23 }, { 22, 16, 14, -4, 38 }, { 9, 18, 9, -26, 36 }, { 2, 44, 2, 0, 60 }, { 18, 7, 13, 44, 20 }, { 26, 2, 2, 62, 21 }, { 18, 7, 13, -56, 20 } } do
			part(m, V(q[1], q[2], q[3]) * s[3], b * CF(q[4] * s[3], q[5] * s[3], 0), rgb(66, 72, 78), Mat.Metal, { ghost = true, air = true })
		end
		part(m, V(24, 16, 24) * s[3], b * CF(97 * s[3], 8 * s[3], 0) * A(0, -math.pi / 2, 0), rgb(66, 72, 78), Mat.Metal, { ghost = true, air = true, wedge = true })
	end
	M.soldier(store, "Enemy", false)
	M.gun(store)
	local boat = M.boat(map)
	for _, p in boat:GetDescendants() do if p:IsA("BasePart") then p.CFrame = CF(PX, 0.4, 64) * A(0, math.pi, 0) * p.CFrame end end
end
return M
