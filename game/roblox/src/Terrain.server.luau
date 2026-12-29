-- Песок, дюны и море. Рисуется один раз при запуске.
local RS = game:GetService("ReplicatedStorage")
local C = require(RS.Config)
local T = workspace.Terrain
T.WaterColor = Color3.fromRGB(28, 66, 74)
T.WaterTransparency = 0.35
T.WaterReflectance = 0.6
T.WaterWaveSize = 0.35
T.WaterWaveSpeed = 14

local H = require(RS.Heights)
-- Полоса суши: вода лежит до нуля, песок по высоте холмов
local function land(x0, x1, z0, z1)
	local y0, y1 = -16, 64
	for x = x0, x1 - 64, 64 do
		local region = Region3.new(Vector3.new(x, y0, z0), Vector3.new(x + 64, y1, z1))
		local mats, occ = {}, {}
		for i = 1, 16 do
			mats[i], occ[i] = {}, {}
			for j = 1, (y1 - y0) / 4 do
				mats[i][j], occ[i][j] = {}, {}
			end
			for k = 1, (z1 - z0) / 4 do
				local wx, wz = x + i * 4 - 2, z0 + k * 4 - 2
				local h = H(wx, wz)
				local top = h > 13 and Enum.Material.Grass or Enum.Material.Sand
				for j = 1, (y1 - y0) / 4 do
					local y = y0 + (j - 1) * 4
					local o = math.clamp((h - y) / 4, 0, 1)
					if o > 0.05 then
						mats[i][j][k], occ[i][j][k] = top, o
					elseif y < 0 then
						mats[i][j][k], occ[i][j][k] = Enum.Material.Water, 1
					else
						mats[i][j][k], occ[i][j][k] = Enum.Material.Air, 0
					end
				end
			end
		end
		T:WriteVoxels(region, 4, mats, occ)
		task.wait()
	end
end
land(-128, 448, -192, 64)
workspace:SetAttribute("Ready", true)
land(C.PierX - 634, C.PierX + 646, C.FarZ - 60, C.FarZ + 196)
for z = 64, C.FarZ - 61, 128 do
	local d = math.min(128, C.FarZ - 60 - z)
	for x = -704, 1152, 128 do
		T:FillBlock(CFrame.new(x + 64, -8, z + d / 2), Vector3.new(128, 16, d), Enum.Material.Water)
	end
	task.wait()
end
-- Вода по бокам обоих берегов
local function side(x0, x1, z0, z1)
	T:FillBlock(CFrame.new((x0 + x1) / 2, -8, (z0 + z1) / 2), Vector3.new(x1 - x0, 16, z1 - z0), Enum.Material.Water)
end
side(-704, -128, -192, 64)
side(448, 1216, -192, 64)
side(-704, C.PierX - 634, C.FarZ - 60, C.FarZ + 196)
side(C.PierX + 646, 1216, C.FarZ - 60, C.FarZ + 196)
