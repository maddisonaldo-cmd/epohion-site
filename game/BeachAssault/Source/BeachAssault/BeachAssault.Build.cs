using UnrealBuildTool;

public class BeachAssault : ModuleRules
{
	public BeachAssault(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		PublicDependencyModuleNames.AddRange(new string[]
		{
			"Core", "CoreUObject", "Engine", "InputCore",
			"Slate", "SlateCore", "ProceduralMeshComponent"
		});
	}
}
