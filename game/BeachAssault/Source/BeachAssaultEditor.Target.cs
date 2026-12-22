using UnrealBuildTool;

public class BeachAssaultEditorTarget : TargetRules
{
	public BeachAssaultEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("BeachAssault");
	}
}
