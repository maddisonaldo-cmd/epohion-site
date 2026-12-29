-- Вся игра одного игрока: бой на берегу, лодка, обстрел, надписи на экране.
if not game:IsLoaded() then game.Loaded:Wait() end
local Players, RunService, UIS = game:GetService("Players"), game:GetService("RunService"), game:GetService("UserInputService")
local CAS, RS, Debris, SoundService = game:GetService("ContextActionService"), game:GetService("ReplicatedStorage"), game:GetService("Debris"), game:GetService("SoundService")
local C, H = require(RS:WaitForChild("Config")), require(RS:WaitForChild("Heights"))
local player = Players.LocalPlayer
local map = workspace:WaitForChild("Map")
local boat, sea = map:WaitForChild("Boat"), map:WaitForChild("Sea")
local V, CF, A, rgb = Vector3.new, CFrame.new, CFrame.Angles, Color3.fromRGB
local PX, FZ, START = C.PierX, C.FarZ, 64
local rand = function(a, b) return a + math.random() * (b - a) end
local damp = function(a, b, k, dt) return a + (b - a) * (1 - math.exp(-k * dt)) end
if not workspace:GetAttribute("Ready") then workspace:GetAttributeChangedSignal("Ready"):Wait() end

local char, hum, root
local live = Instance.new("Folder") -- враги, следы пуль и снаряды
live.Name = "Live"
live.Parent = workspace
local S = { stage = "none", t = 0, hp = 100, since = 9, wave = 0, foes = {}, queue = {}, cd = 0, rec = 0, climb = 0, aim = 0, red = 0, kills = 0, start = 0 }
local B = { hp = 100, speed = 0, steer = 0, yaw = math.pi, pos = V(PX, 0, START), vel = V(), boost = 1, shake = 0, shells = {}, shellT = 3, gunT = 2, burst = 0, crash = 0, pitch = 0, roll = 0 }
local input = { fire = false, aim = false, run = false }

------------------------------------------------------------------- Звуки и эффекты
local SND = { shot = "snap.mp3", enemy = "snap.mp3", boom = "impact_explosion_03.mp3", splash = "impact_water.mp3", hit = "electronicpingshort.wav", hurt = "hit.wav", metal = "collide.wav" }
local function sfx(name, vol, pitch, pos)
	local s = Instance.new("Sound")
	s.SoundId, s.Volume, s.PlaybackSpeed = "rbxasset://sounds/" .. SND[name], vol, pitch or 1
	if pos then
		local p = Instance.new("Part")
		p.Anchored, p.CanCollide, p.CanQuery, p.Transparency, p.Size, p.CFrame = true, false, false, 1, V(1, 1, 1), CF(pos)
		s.RollOffMaxDistance, s.RollOffMinDistance = 1400, 25
		s.Parent, p.Parent = p, live
		Debris:AddItem(p, 3)
	else
		s.Parent = SoundService
		Debris:AddItem(s, 3)
	end
	s:Play()
end
-- Запись «Свои» берётся из SoundService.BoatSound. Пока номера нет, играет тишина.
local function boatSound(on)
	local s = SoundService:FindFirstChild("BoatSound")
	if not s or s.SoundId == "" then return end
	if on then s:Play() else s:Stop() end
end
local function blob(size, cf, color, mat, time, alpha)
	local p = Instance.new("Part")
	p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
	p.Size, p.CFrame, p.Color, p.Material, p.Transparency = size, cf, color, mat, alpha or 0
	p.Parent = live
	if time then Debris:AddItem(p, time) end
	return p
end
local function tracer(a, b, w)
	local d = (b - a).Magnitude
	if d > 1 then blob(V(w or 0.06, w or 0.06, d), CFrame.lookAt((a + b) / 2, b), rgb(255, 190, 90), Enum.Material.Neon, 0.05, 0.25) end
end
local function emitter(parent, tex, color, size, life, speed, rate, alpha)
	local e = Instance.new("ParticleEmitter")
	e.Texture, e.Color = "rbxasset://textures/particles/" .. tex, ColorSequence.new(color)
	e.Size = NumberSequence.new({ NumberSequenceKeypoint.new(0, size * 0.4), NumberSequenceKeypoint.new(1, size * 1.6) })
	e.Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, alpha or 0.3), NumberSequenceKeypoint.new(1, 1) })
	e.Lifetime, e.Speed, e.Rate = NumberRange.new(life * 0.6, life), NumberRange.new(speed * 0.5, speed), rate
	e.Rotation, e.SpreadAngle = NumberRange.new(0, 360), Vector2.new(25, 25)
	e.Parent = parent
	return e
end
local function puff(pos, color, size, life, speed, n)
	local p = blob(V(1, 1, 1), CF(pos), color, Enum.Material.SmoothPlastic, life + 0.2, 1)
	local e = emitter(p, "smoke_main.dds", color, size, life, speed, 0, 0.2)
	e.Acceleration = V(0, -speed * 0.6, 0)
	e:Emit(n)
end
local function boom(pos, r)
	local e = Instance.new("Explosion")
	e.BlastPressure, e.DestroyJointRadiusPercent, e.ExplosionType, e.BlastRadius, e.Position = 0, 0, Enum.ExplosionType.NoCraters, r, pos
	e.Parent = live
	Debris:AddItem(e, 3)
	sfx("boom", 2, rand(0.8, 1.1), pos)
end
local function splash(pos, k)
	puff(pos, rgb(226, 236, 240), 7 * k, 1.5, 46 * k, 26)
	local p = blob(V(26 * k, 5 * k, 5 * k), CF(pos.X, 4 * k, pos.Z) * A(0, 0, math.pi / 2), rgb(214, 228, 232), Enum.Material.Sand, 0.35, 0.35)
	p.Shape = Enum.PartType.Cylinder
	sfx("splash", 1.4, rand(0.7, 0.9), pos)
end
for _, p in map:GetDescendants() do
	if p.Name == "Smoke" then
		emitter(p, "smoke_main.dds", rgb(38, 35, 33), 9, 7, 9, 5, 0.35).Acceleration = V(3, 2, 0)
		emitter(p, "fire_main.dds", rgb(255, 150, 60), 3.5, 0.9, 6, 14, 0.2).LightEmission = 0.8
	end
end
local spray = { emitter(boat.SprayL, "smoke_main.dds", rgb(230, 240, 244), 3, 0.8, 10, 0, 0.45), emitter(boat.SprayR, "smoke_main.dds", rgb(230, 240, 244), 3, 0.8, 10, 0, 0.45), emitter(boat.Prop, "smoke_main.dds", rgb(236, 244, 248), 3.4, 1, 7, 0, 0.35) }
local wake = Instance.new("Trail")
wake.Attachment0, wake.Attachment1 = boat.WakeA.Attachment, boat.WakeB.Attachment
wake.Lifetime, wake.LightInfluence, wake.FaceCamera, wake.Enabled = 3.5, 1, false, false
wake.Color = ColorSequence.new(rgb(232, 242, 246))
wake.Transparency = NumberSequence.new(0.35, 1)
wake.WidthScale = NumberSequence.new(1, 2.6)
wake.Parent = boat

------------------------------------------------------------------- Экран
local gui = Instance.new("ScreenGui")
gui.Name, gui.IgnoreGuiInset, gui.ResetOnSpawn = "BeregHud", true, false
gui.Parent = player:WaitForChild("PlayerGui")
local function ui(class, props, parent)
	local o = Instance.new(class)
	if o:IsA("GuiObject") then o.BorderSizePixel, o.BackgroundTransparency = 0, 1 end
	if o:IsA("TextLabel") or o:IsA("TextButton") then
		o.Font, o.TextColor3, o.TextStrokeTransparency = Enum.Font.Oswald, rgb(243, 233, 219), 0.6
	end
	for k, v in props do o[k] = v end
	o.Parent = parent or gui
	return o
end
local U2 = UDim2.new
local hurtUi = ui("Frame", { Size = U2(1, 0, 1, 0), BackgroundColor3 = rgb(125, 13, 6) })
local goal = ui("TextLabel", { Size = U2(1, 0, 0, 24), Position = U2(0, 0, 0, 44), TextSize = 22 })
local dist = ui("TextLabel", { Size = U2(1, 0, 0, 28), Position = U2(0, 0, 0, 68), TextSize = 26, TextColor3 = rgb(240, 132, 58) })
local msg = ui("TextLabel", { Size = U2(1, 0, 0, 84), Position = U2(0, 0, 0.2, 0), TextSize = 34, TextTransparency = 1, TextStrokeTransparency = 1 })
local hpName = ui("TextLabel", { Size = U2(0, 240, 0, 22), Position = U2(0, 28, 1, -62), TextSize = 20, TextXAlignment = Enum.TextXAlignment.Left })
local hpBack = ui("Frame", { Size = U2(0, 240, 0, 9), Position = U2(0, 28, 1, -36), BackgroundTransparency = 0.5, BackgroundColor3 = rgb(0, 0, 0) })
local hpBar = ui("Frame", { Size = U2(1, 0, 1, 0), BackgroundTransparency = 0, BackgroundColor3 = rgb(243, 233, 219) }, hpBack)
local ammo = ui("TextLabel", { Size = U2(0, 200, 0, 46), Position = U2(1, -228, 1, -72), TextSize = 42, TextXAlignment = Enum.TextXAlignment.Right })
local cross = ui("Frame", { Size = U2(0, 0, 0, 0), Position = U2(0.5, 0, 0.5, 0) })
for _, q in { { 8, -1, 9, 2 }, { -17, -1, 9, 2 }, { -1, 8, 2, 9 }, { -1, -17, 2, 9 } } do ui("Frame", { Position = U2(0, q[1], 0, q[2]), Size = U2(0, q[3], 0, q[4]), BackgroundTransparency = 0, BackgroundColor3 = rgb(255, 255, 255) }, cross) end
local mark = ui("TextLabel", { Size = U2(0, 40, 0, 40), Position = U2(0.5, -20, 0.5, -20), Text = "×", TextSize = 40, TextTransparency = 1, TextStrokeTransparency = 1 })
local panel = ui("Frame", { Size = U2(1, 0, 1, 0), BackgroundTransparency = 0.35, BackgroundColor3 = rgb(11, 13, 16), Visible = false })
local pTitle = ui("TextLabel", { Size = U2(1, 0, 0, 70), Position = U2(0, 0, 0.32, 0), TextSize = 60 }, panel)
local pText = ui("TextLabel", { Size = U2(1, 0, 0, 34), Position = U2(0, 0, 0.32, 78), TextSize = 24 }, panel)
local again = ui("TextButton", { Size = U2(0, 230, 0, 54), Position = U2(0.5, -115, 0.32, 136), Text = "Играть ещё раз", TextSize = 24, TextColor3 = rgb(27, 13, 4), TextStrokeTransparency = 1, BackgroundTransparency = 0, BackgroundColor3 = rgb(240, 132, 58) }, panel)
local msgT = 0
local function say(t, s) msg.Text, msgT = t, s or 4 end

-- Маленькая надпись над лодкой: только пока плывём
local talk = ui("BillboardGui", { Name = "Talk", ResetOnSpawn = false, Adornee = boat.Speech, Size = U2(0, 96, 0, 26), AlwaysOnTop = true, Enabled = false, MaxDistance = 400 }, gui.Parent)
local bubble = ui("TextLabel", { Size = U2(1, 0, 1, 0), Text = C.Talk, TextSize = 15, TextColor3 = rgb(20, 23, 27), TextStrokeTransparency = 1, BackgroundTransparency = 0, BackgroundColor3 = rgb(243, 233, 219) }, talk)
ui("UICorner", { CornerRadius = UDim.new(0, 9) }, bubble)

local prompt = Instance.new("ProximityPrompt")
prompt.ActionText, prompt.ObjectText, prompt.KeyboardKeyCode, prompt.MaxActivationDistance = "Сесть в лодку", "Лодка", Enum.KeyCode.E, 26
prompt.RequiresLineOfSight, prompt.HoldDuration, prompt.Enabled = false, 0, false
prompt.Parent = boat.Prop.Attachment

------------------------------------------------------------------- Управление
local touch = UIS.TouchEnabled and not UIS.MouseEnabled
CAS:BindAction("Fire", function(_, st) input.fire = st == Enum.UserInputState.Begin return Enum.ContextActionResult.Pass end, true, Enum.UserInputType.MouseButton1, Enum.KeyCode.ButtonR2)
CAS:BindAction("Aim", function(_, st)
	if touch then if st == Enum.UserInputState.Begin then input.aim = not input.aim end else input.aim = st == Enum.UserInputState.Begin end
	return Enum.ContextActionResult.Pass
end, true, Enum.UserInputType.MouseButton2, Enum.KeyCode.ButtonL2)
CAS:BindAction("Run", function(_, st) input.run = st == Enum.UserInputState.Begin return Enum.ContextActionResult.Pass end, true, Enum.KeyCode.LeftShift, Enum.KeyCode.ButtonL3)
CAS:SetTitle("Fire", "Огонь"); CAS:SetTitle("Aim", "Прицел"); CAS:SetTitle("Run", "Бег")
CAS:SetPosition("Fire", U2(1, -160, 1, -130)); CAS:SetPosition("Aim", U2(1, -90, 1, -190)); CAS:SetPosition("Run", U2(1, -220, 1, -80))

------------------------------------------------------------------- Враги
local params = RaycastParams.new()
params.FilterType = Enum.RaycastFilterType.Exclude
local gun
local function filter() params.FilterDescendantsInstances = { char, gun } end
local function killAll()
	for _, e in S.foes do e.model:Destroy() end
	S.foes, S.queue = {}, {}
end
local function pose(e)
	local base = CF(e.pos) * A(0, e.yaw, 0)
	if e.dead then base = base * A(math.min(1, e.dead / 0.5) * 1.5, 0, 0) end
	local drop, sw = -1.9 * e.duck, math.sin(e.walk) * 0.75 * e.move
	local limb = {
		Body = CF(0, drop, 0) * A(-0.12 * e.move, 0, 0),
		Arms = CF(0, drop + 4.5, 0) * A(e.pitch - 0.5 * e.move, 0, 0) * CF(0, -4.5, 0),
		LegL = CF(0, 2.7 + drop, 0) * A(sw + e.duck * 1.35, 0, 0) * CF(0, -2.7, 0),
		LegR = CF(0, 2.7 + drop, 0) * A(-sw - e.duck * 0.6, 0, 0) * CF(0, -2.7, 0),
	}
	for i, p in e.parts do e.cfs[i] = base * limb[e.limbs[i]] * e.offs[i] end
	workspace:BulkMoveTo(e.parts, e.cfs, Enum.BulkMoveMode.FireCFrameChanged)
end
local function spawn(cover, run)
	local m = RS.Enemy:Clone()
	local e = { model = m, hp = 100, post = cover.Position, pos = cover.Position, yaw = math.pi / 2, duck = 0, move = 0, walk = 0, pitch = 0, mood = "hide", left = rand(0.3, 1.4), shot = 0, burst = 0, look = 0, seen = 0, sees = false, parts = {}, cfs = {}, offs = {}, limbs = {} }
	if run then e.pos, e.mood = V(cover.Position.X + 46, 0, cover.Position.Z), "run" end
	e.pos = V(e.pos.X, H(e.pos.X, e.pos.Z), e.pos.Z)
	for _, p in m:GetChildren() do
		if p:IsA("BasePart") then
			table.insert(e.parts, p); table.insert(e.offs, p.CFrame); table.insert(e.limbs, p:GetAttribute("Limb"))
			if p.Name == "Muzzle" then e.muzzle = p end
		end
	end
	e.head = m.Head
	pose(e)
	m.Parent = live
	table.insert(S.foes, e)
end
local function alive() local n = 0 for _, e in S.foes do if e.hp > 0 then n += 1 end end return n end
local function hurt(n)
	if S.hp <= 0 or S.stage == "boat" then return end
	S.hp, S.since, S.red = S.hp - n, 0, math.min(1, S.red + 0.4)
	sfx("hurt", 0.7, rand(0.8, 1))
	if S.hp <= 0 then S.hp, S.stage, S.deadT, S.before = 0, "dead", 2.4, "beach" end
end
local function enemyTick(e, dt, cam)
	if e.hp <= 0 then
		e.dead += dt
		if e.dead < 0.6 then pose(e) end
		return e.dead < 4
	end
	local eye = cam.CFrame.Position
	local to = eye - e.pos
	local d = math.sqrt(to.X ^ 2 + to.Z ^ 2)
	e.look -= dt
	if e.look <= 0 then
		e.look = 0.18
		local from = e.pos + V(0, 5.5 - 1.9 * e.duck, 0)
		local hit = workspace:Raycast(from, eye - from, S.sight)
		e.sees = d < 170 and S.hp > 0 and (not hit)
	end
	e.seen = e.sees and e.seen + dt or 0
	e.left -= dt
	local yaw, wantDuck, wantMove = math.atan2(-to.X, -to.Z), 0, 0
	if e.mood == "run" then
		local g = e.post - e.pos
		local L = math.sqrt(g.X ^ 2 + g.Z ^ 2)
		if L < 1 then e.mood, e.left = "shoot", rand(2, 3.5) else
			local s = math.min(L, 15 * dt)
			local x, z = e.pos.X + g.X / L * s, e.pos.Z + g.Z / L * s
			e.pos, yaw, wantMove = V(x, H(x, z), z), math.atan2(-g.X, -g.Z), 1
			e.walk += dt * 11
		end
	elseif e.mood == "shoot" then
		e.shot -= dt
		if e.sees and e.seen > 0.5 and e.shot <= 0 then
			if e.burst <= 0 then e.burst = math.random(2, 4) end
			e.burst -= 1
			e.shot = e.burst > 0 and 0.13 or rand(0.9, 1.8)
			local a = e.muzzle.Position
			sfx("enemy", 1, rand(0.55, 0.65), a)
			local c = math.clamp(C.EnemyAccuracy * (1 - d / 230), 0.07, 1)
			if hum and hum.MoveDirection.Magnitude > 0.5 then c *= 0.6 end
			if math.random() < c then tracer(a, eye + V(0, -0.6, 0)); hurt(C.EnemyDamage) else tracer(a, eye + (eye - a).Unit * 30 + V(rand(-4, 4), rand(-1, 4), rand(-4, 4))) end
		end
		if e.left <= 0 then e.mood, e.left = "hide", rand(0.8, 1.9) end
	else
		wantDuck = 1
		if e.left <= 0 then e.mood, e.left, e.shot = "shoot", rand(2.2, 4), rand(0.3, 0.7) end
	end
	e.yaw += ((yaw - e.yaw + math.pi) % (2 * math.pi) - math.pi) * (1 - math.exp(-9 * dt))
	e.duck, e.move = damp(e.duck, wantDuck, 8, dt), damp(e.move, wantMove, 9, dt)
	e.pitch = damp(e.pitch, wantMove > 0 and 0 or math.atan2(eye.Y - e.pos.Y - 4.7 + 1.9 * e.duck, d), 8, dt)
	pose(e)
	return true
end
local function shoot(cam)
	S.cd, S.kick = C.FireRate, 1
	local up = (0.0075 - S.aim * 0.003) * (1 - S.climb / 0.05)
	S.climb += up
	cam.CFrame *= A(up, rand(-0.002, 0.002), 0)
	S.rec = math.min(1, S.rec + 0.16)
	local sp = (0.018 + S.rec * 0.014) * (1 - S.aim * 0.85)
	local cf = cam.CFrame * A(rand(-sp, sp), rand(-sp, sp), 0)
	local o, dir = cf.Position, cf.LookVector * 700
	local hit = workspace:Raycast(o, dir, params)
	local tip = gun.Muzzle.CFrame * V(-1.3, 0, 0)
	tracer(tip, hit and hit.Position or o + dir, 0.05)
	blob(V(0.35, 0.35, 0.35), CF(tip) * A(rand(0, 3), rand(0, 3), 0), rgb(255, 214, 120), Enum.Material.Neon, 0.04, 0.1)
	sfx("shot", 0.8, rand(0.72, 0.8))
	if not hit then return end
	for _, e in S.foes do
		if e.hp > 0 and hit.Instance:IsDescendantOf(e.model) then
			local head = hit.Instance.Name:sub(1, 4) == "Head"
			e.hp -= C.Damage * (head and C.HeadMultiplier or 1)
			if e.hp <= 0 then e.dead = 0 S.kills += 1 end
			mark.TextTransparency, mark.TextColor3 = 0, (head or e.hp <= 0) and rgb(255, 90, 48) or rgb(255, 255, 255)
			sfx("hit", 0.4, head and 1.5 or 1)
			return
		end
	end
	local water = hit.Material == Enum.Material.Water
	puff(hit.Position, water and rgb(230, 240, 244) or rgb(178, 152, 112), 0.8, 0.5, 9, 4)
end

------------------------------------------------------------------- Миссии
local pieces = {}
for _, m in sea:GetChildren() do table.insert(pieces, { m = m, kind = m.Name, r = m:GetAttribute("Radius"), pos = m.PrimaryPart.Position, home = m:GetPivot(), on = true }) end
local function clearShells() for _, s in B.shells do s.ball:Destroy() s.ring:Destroy() s.fill:Destroy() end B.shells = {} end
local function resetBoat()
	B.hp, B.speed, B.steer, B.yaw, B.pos, B.vel, B.boost, B.shake, B.shellT, B.gunT, B.burst, B.crash, B.pitch, B.roll = 100, 0, 0, math.pi, V(PX, 0, START), V(), 1, 0, 3, 2, 0, 0, 0, 0
	clearShells()
	for _, o in pieces do o.on = true o.m.Parent = sea end
	boat.Parent = map
	boat:PivotTo(CF(B.pos + V(0, 0.4, 0)) * A(0, B.yaw, 0))
	wake.Enabled, talk.Enabled = false, false
	for _, e in spray do e.Rate = 0 end
end
local function onFoot()
	boatSound(false)
	root.Anchored = false
	char:PivotTo(CF(0, H(0, -48) + 4, -48) * A(0, -math.pi / 2, 0))
	hum.WalkSpeed = C.WalkSpeed
	local cam = workspace.CurrentCamera
	cam.CameraType = Enum.CameraType.Custom
	cam.CFrame = CFrame.lookAt(V(0, 9, -48), V(100, 8, -48))
	player.CameraMode = Enum.CameraMode.LockFirstPerson
end
local covers = map.Covers:GetChildren()
local function beach()
	killAll()
	resetBoat()
	panel.Visible, prompt.Enabled = false, false
	S.stage, S.hp, S.wave, S.since, S.red, S.climb, S.rec = "beach", 100, 1, 9, 0, 0, 0
	onFoot()
	for _, c in covers do if c:GetAttribute("Wave") == 1 and alive() < C.FirstWave then spawn(c, false) end end
	CAS:SetTitle("Run", "Бег")
	say("Пробейтесь к лодке у красного флага", 4)
end
local function crossing()
	killAll()
	resetBoat()
	panel.Visible, prompt.Enabled = false, false
	S.stage, S.red, B.t = "boat", 0, 0
	player.CameraMode = Enum.CameraMode.Classic
	local cam = workspace.CurrentCamera
	cam.CameraType, cam.FieldOfView = Enum.CameraType.Scriptable, 70
	S.camPos = nil
	UIS.MouseBehavior = Enum.MouseBehavior.Default
	hum.WalkSpeed, root.Anchored, wake.Enabled = 0, true, true
	CAS:SetTitle("Run", "Форсаж")
	boatSound(true)
	say("Уходите из красных кругов: туда упадёт снаряд", 6)
end
local function hurtBoat(n)
	if S.stage ~= "boat" then return end
	B.hp, B.shake, S.red = B.hp - n, math.min(1, B.shake + n / 25), math.min(0.7, S.red + 0.1 + n / 50)
	if n > 3 then sfx("metal", 1.5, 0.6) else sfx("metal", 0.5, 1.6) end
	if B.hp <= 0 then
		B.hp = 0
		boom(B.pos + V(0, 3, 0), 22)
		splash(B.pos, 1.4)
		boat.Parent = nil
		boatSound(false)
		talk.Enabled = false
		S.stage, S.deadT, S.before = "dead", 2.6, "boat"
	end
end
local function win()
	S.stage, talk.Enabled = "win", false
	boatSound(false)
	clearShells()
	for _, e in spray do e.Rate = 0 end
	local s = math.floor(S.t - S.start)
	pTitle.Text, pText.Text = "Берег достигнут", string.format("Время %d:%02d. Врагов убито: %d.", s // 60, s % 60, S.kills)
	panel.Visible, again.Visible = true, true
end
again.Activated:Connect(function() if S.stage == "win" and root then S.kills, S.start = 0, S.t beach() end end)
prompt.Triggered:Connect(function() if S.stage == "board" then crossing() end end)

local function footTick(dt, cam)
	local dead = S.stage == "dead"
	S.since += dt
	if not dead and S.since > 5 then S.hp = math.min(100, S.hp + 14 * dt) end
	local running = input.run and not input.fire and hum.MoveDirection.Magnitude > 0.1
	hum.WalkSpeed = dead and 0 or running and C.RunSpeed or C.WalkSpeed * (1 - S.aim * 0.4)
	S.aim = math.clamp(S.aim + (input.aim and not dead and 6 or -7) * dt, 0, 1)
	cam.FieldOfView = 75 - 30 * S.aim + (running and 4 or 0)
	S.cd -= dt
	S.rec, S.kick = math.max(0, S.rec - dt * 3), damp(S.kick or 0, 0, 18, dt)
	local back = S.climb * (1 - math.exp(-(input.fire and 0.8 or 6) * dt))
	S.climb -= back
	if back > 1e-5 then cam.CFrame *= A(-back, 0, 0) end
	-- Автомат в руках
	if gun.Parent ~= cam then gun.Parent = cam end
	local w = math.min(1, hum.MoveDirection.Magnitude) * (running and 1.6 or 1) * (1 - S.aim)
	S.bob = (S.bob or 0) + dt * (running and 13 or 9)
	S.low = damp(S.low or 0, (running or dead) and 1 or 0, 9, dt)
	local hip = CF(0.75, -0.72, -1.7):Lerp(CF(0, -0.42, -2.3), S.aim)
	gun:PivotTo(cam.CFrame * hip * CF(math.cos(S.bob) * 0.035 * w, math.abs(math.sin(S.bob)) * 0.045 * w - S.low * 0.25, S.kick * 0.13) * A(S.kick * 0.02 - S.low * 0.35, S.low * 0.5, 0))
	if not dead and input.fire and S.cd <= 0 then shoot(cam) end

	for i = #S.foes, 1, -1 do
		if not enemyTick(S.foes[i], dt, cam) then S.foes[i].model:Destroy() table.remove(S.foes, i) end
	end
	if dead then return end
	for i = #S.queue, 1, -1 do
		local q = S.queue[i]
		q.d -= dt
		if q.d <= 0 then table.remove(S.queue, i) spawn(q.c, true) end
	end
	local n = alive()
	if S.stage == "beach" then
		if S.wave == 1 and n <= 1 then
			S.wave = 2
			local k = 0
			for _, c in covers do if c:GetAttribute("Wave") == 2 and k < C.SecondWave then table.insert(S.queue, { c = c, d = 0.2 + k * 0.5 }) k += 1 end end
			say("К врагу идёт подкрепление", 3)
		elseif S.wave == 2 and n == 0 and #S.queue == 0 then
			S.stage, prompt.Enabled = "board", true
			say("Берег взят! Бегите по причалу к лодке", 5)
		end
	end
end

local function predict(from, speed)
	local a = B.pos
	for _ = 1, 3 do a = B.pos + B.vel * ((from - a).Magnitude / speed) end
	return a
end
local function shell()
	local guns = map.Guns:GetChildren()
	local prog = (B.pos.Z - START) / (FZ - START)
	for i = 1, prog > 0.5 and 3 or 2 do
		local from = guns[math.random(#guns)].Position
		local s, to = i == 1 and 12 or 70, predict(from, C.ShellSpeed)
		to = V(to.X + rand(-s, s), 0.5, math.min(to.Z + rand(-s, s), FZ - 30))
		local T = math.max(0.5, (from - to).Magnitude / C.ShellSpeed)
		local flat = CF(to) * A(0, 0, math.pi / 2)
		local ring, fill = blob(V(0.3, C.ShellRadius * 2, C.ShellRadius * 2), flat, rgb(255, 60, 30), Enum.Material.Neon, nil, 1), blob(V(0.4, 1, 1), flat, rgb(255, 96, 50), Enum.Material.Neon, nil, 1)
		ring.Shape, fill.Shape = Enum.PartType.Cylinder, Enum.PartType.Cylinder
		local ball = blob(V(2.6, 2.6, 2.6), CF(from), rgb(255, 176, 80), Enum.Material.Neon)
		ball.Shape = Enum.PartType.Ball
		table.insert(B.shells, { from = from, to = to, T = T, t = 0, ball = ball, ring = ring, fill = fill })
		blob(V(9, 9, 9), CF(from), rgb(255, 200, 120), Enum.Material.Neon, 0.1, 0.2).Shape = Enum.PartType.Ball
	end
end
local function boatTick(dt, cam)
	local look = CFrame.Angles(0, B.yaw, 0)
	local f, r = look.LookVector, look.RightVector
	B.t += dt
	-- Ход: MoveDirection одинаково понимает клавиатуру, телефон и геймпад
	local md, cl = hum.MoveDirection, V(cam.CFrame.LookVector.X, 0, cam.CFrame.LookVector.Z).Unit
	local fwd, side = md:Dot(cl), md:Dot(V(-cl.Z, 0, cl.X))
	local boosting = input.run and fwd > 0 and B.boost > 0.02
	B.boost = math.clamp(B.boost + (boosting and -0.33 or 0.12) * dt, 0, 1)
	local want = fwd > 0.1 and (boosting and C.BoostSpeed or C.BoatSpeed) or fwd < -0.1 and -11 or 0
	-- Поворот без газа тоже двигает лодку вперёд, иначе с места не свернуть
	if want == 0 and math.abs(side) > 0.2 then want = C.BoatSpeed * 0.5 end
	local k = (fwd < -0.1 and 32 or want > 0 and 24 or 9) * dt
	B.speed += math.clamp(want - B.speed, -k, k)
	B.steer = damp(B.steer, side, 5, dt)
	local fast = math.clamp(B.speed / C.BoatSpeed, 0, 1.4)
	B.yaw -= B.steer * 1.05 * math.clamp(math.abs(B.speed) / 17, 0, 1) * dt
	B.vel = B.vel:Lerp(f * B.speed, 1 - math.exp(-3.2 * dt))
	local p = B.pos + B.vel * dt
	B.pos = V(math.clamp(p.X, PX - C.SeaWidth, PX + C.SeaWidth), 0, math.max(p.Z, START))
	-- Волны и крен
	local w = math.sin(S.t * 1.7 + B.pos.X * 0.05) * 0.35 + math.sin(S.t * 2.9 + B.pos.Z * 0.08) * 0.2
	B.pitch = damp(B.pitch, fast * 0.09 + math.sin(S.t * 2.3) * 0.03, 5, dt)
	B.roll = damp(B.roll, -B.steer * fast * 0.2 + math.sin(S.t * 1.5) * 0.03, 5, dt)
	local cf = CF(B.pos + V(0, 0.4 + w + fast * 0.3, 0)) * A(0, B.yaw, 0) * A(B.pitch, 0, B.roll)
	boat:PivotTo(cf)
	local hip = hum.RigType == Enum.HumanoidRigType.R6 and 3 or hum.HipHeight + root.Size.Y / 2
	root.CFrame = boat.Seat.CFrame * CF(0, hip, 0)
	for _, d in char:GetDescendants() do if d:IsA("BasePart") then d.LocalTransparencyModifier = 0 end end
	for i, e in spray do e.Rate = (i == 3 and 26 or 20) * fast end
	talk.Enabled = B.t % 3.4 < 2.6

	-- Обстрел
	local prog = math.clamp((B.pos.Z - START) / (FZ - START), 0, 1)
	B.shellT -= dt
	if B.shellT <= 0 then B.shellT = C.ShellFar + (C.ShellNear - C.ShellFar) * prog shell() end
	if FZ - B.pos.Z < 1500 then
		B.gunT -= dt
		if B.gunT <= 0 then
			if B.burst <= 0 then B.burst, B.from = 9, map.Guns:GetChildren()[math.random(8)].Position end
			B.burst -= 1
			B.gunT = B.burst > 0 and 0.11 or rand(1.3, 2.4)
			local hit = math.random() < 0.16
			tracer(B.from, B.pos + (hit and V(0, 2, 0) or V(rand(-11, 11), rand(-1, 7), rand(-8, 8))), 0.35)
			if hit then hurtBoat(1) end
		end
	end
	-- Мины, обломки, ремонт
	for _, o in pieces do
		if o.on and S.stage == "boat" and math.abs(o.pos.Z - B.pos.Z) < 45 then
			local d = V(o.pos.X - B.pos.X, 0, o.pos.Z - B.pos.Z)
			local near = (d - f * math.clamp(d:Dot(f), -9, 10)).Magnitude
			if near < o.r then
				if o.kind == "Mine" then
					o.on, o.m.Parent = false, nil
					boom(o.pos, 16) splash(o.pos, 1.3)
					hurtBoat(C.MineDamage)
				elseif o.kind == "Kit" then
					o.on, o.m.Parent = false, nil
					B.hp = math.min(100, B.hp + C.Repair)
					say("Лодка починена: +" .. C.Repair, 2)
				else
					local a = -d.Unit
					B.pos += a * 1.2
					B.vel, B.speed = a * 14, math.min(B.speed, 6)
					if S.t > B.crash then B.crash = S.t + 1.2 hurtBoat(10) end
				end
			elseif o.kind ~= "Wreck" then
				o.m:PivotTo(o.home * CF(0, math.sin(S.t * 1.6 + o.pos.X) * 0.4, 0) * A(math.sin(S.t + o.pos.X) * 0.1, 0, 0))
			end
		end
	end
	for i = #B.shells, 1, -1 do
		local s = B.shells[i]
		if not s then break end
		s.t += dt
		local q, l = s.t / s.T, s.T - s.t
		s.ball.CFrame = CF(s.from:Lerp(s.to, q) + V(0, 4 * q * (1 - q) * s.T * s.T * 9, 0))
		if l < C.Warning then
			local e = 2 * C.ShellRadius * (1 - math.max(l, 0) / C.Warning)
			s.ring.Transparency, s.fill.Transparency, s.fill.Size = 0.62, 0.45, V(0.4, e, e)
		end
		if l <= 0 then
			table.remove(B.shells, i)
			s.ball:Destroy() s.ring:Destroy() s.fill:Destroy()
			splash(s.to, 1.5)
			boom(s.to, 10)
			local d = V(s.to.X - B.pos.X, 0, s.to.Z - B.pos.Z).Magnitude
			B.shake = math.min(1, B.shake + 12 / (d + 14))
			if d < C.ShellRadius then hurtBoat(C.ShellDamage * (1 - 0.5 * d / C.ShellRadius)) end
			if S.stage ~= "boat" then break end
		end
	end
	-- Камера сзади лодки
	B.shake = math.max(0, B.shake - dt * 1.8)
	local back = B.pos - A(0, B.yaw, 0).LookVector * 34 + V(0, 15, 0)
	S.camPos = S.camPos and S.camPos:Lerp(back, 1 - math.exp(-6 * dt)) or back
	local j = B.shake ^ 2 * 0.03
	cam.CameraType = Enum.CameraType.Scriptable
	cam.CFrame = CFrame.lookAt(S.camPos, B.pos + A(0, B.yaw, 0).LookVector * 16 + V(0, 5, 0)) * A(rand(-j, j), rand(-j, j), rand(-j, j))
	cam.FieldOfView = damp(cam.FieldOfView, boosting and 80 or 70, 3, dt)
	if S.stage == "boat" and B.pos.Z >= FZ - 20 then win() end
end

local function hud(dt, cam)
	msgT -= dt
	msg.TextTransparency = math.clamp(1 - msgT * 2, 0, 1)
	msg.TextStrokeTransparency = 0.6 + 0.4 * msg.TextTransparency
	mark.TextTransparency = math.min(1, mark.TextTransparency + dt * 4)
	S.red = math.max(0, S.red - dt * 1.4)
	local sailing = S.stage == "boat" or S.stage == "win" or (S.stage == "dead" and S.before == "boat")
	local hp = sailing and B.hp or S.hp
	hurtUi.BackgroundTransparency = 1 - math.clamp(S.red * 0.45 + (hp < 35 and 0.12 or 0), 0, 0.6)
	hpName.Text = (sailing and "Лодка " or "Здоровье ") .. math.ceil(hp)
	hpBar.Size = U2(hp / 100, 0, 1, 0)
	hpBar.BackgroundColor3 = hp < 35 and rgb(224, 64, 42) or rgb(243, 233, 219)
	ammo.Text = sailing and "Форсаж " .. math.floor(B.boost * 100) .. "%" or "∞"
	ammo.TextSize = sailing and 24 or 46
	cross.Visible = not sailing and S.aim < 0.6 and S.stage ~= "dead"
	if S.stage == "beach" then goal.Text = "Осталось врагов: " .. alive() + #S.queue + (S.wave == 1 and C.SecondWave or 0)
	elseif S.stage == "board" then goal.Text = "Сядьте в лодку у красного флага"
	elseif S.stage == "boat" then goal.Text = "Переплывите на другой берег"
	else goal.Text = "" end
	if S.stage == "beach" or S.stage == "board" then
		dist.Text = math.floor((V(PX, 0, 40) - V(root.Position.X, 0, root.Position.Z)).Magnitude / 3) .. " м до лодки"
	elseif S.stage == "boat" then dist.Text = math.max(0, math.floor((FZ - 20 - B.pos.Z) / 3)) .. " м"
	else dist.Text = "" end
end

local function step(dt)
	dt = math.min(dt, 0.05)
	if S.stage == "none" or not root or not root.Parent then return end
	local cam = workspace.CurrentCamera
	S.t += dt
	if S.stage == "boat" then boatTick(dt, cam)
	elseif S.stage ~= "win" and not (S.stage == "dead" and S.before == "boat") then footTick(dt, cam) end
	if S.stage == "boat" or S.stage == "win" or S.before == "boat" and S.stage == "dead" then gun.Parent = nil end
	if S.stage == "dead" then
		if not panel.Visible then
			pTitle.Text, pText.Text = S.before == "boat" and "Лодка потоплена" or "Вы погибли", "Сейчас начнём ещё раз"
			panel.Visible, again.Visible = true, false
		end
		S.deadT -= dt
		if S.deadT <= 0 then
			again.Visible = true
			if S.before == "boat" then crossing() else beach() end
			S.before = nil
		end
	end
	hud(dt, cam)
end

local function onCharacter(c)
	S.stage = "none"
	char = c
	hum, root = c:WaitForChild("Humanoid"), c:WaitForChild("HumanoidRootPart")
	gun = gun or RS.ViewGun:Clone()
	filter()
	S.sight = RaycastParams.new()
	S.sight.FilterType = Enum.RaycastFilterType.Exclude
	S.sight.FilterDescendantsInstances = { char, live, gun }
	task.wait(0.2) -- ждём, пока Roblox сам поставит игрока на место
	if S.sailing then crossing() else beach() end
end
player.CharacterAdded:Connect(function(c)
	S.sailing = S.stage == "boat" or (S.stage == "dead" and S.before == "boat")
	onCharacter(c)
end)
if player.Character then onCharacter(player.Character) end
RunService:BindToRenderStep("Bereg", Enum.RenderPriority.Camera.Value + 1, step)
