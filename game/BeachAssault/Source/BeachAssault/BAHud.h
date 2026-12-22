#pragma once

#include "CoreMinimal.h"
#include "Widgets/DeclarativeSyntaxSupport.h"
#include "Widgets/SCompoundWidget.h"

class ABAGameMode;

/** Весь интерфейс на экране. Данные берёт из ABAGameMode. */
class SBAHud : public SCompoundWidget
{
public:
	SLATE_BEGIN_ARGS(SBAHud) {}
		SLATE_ARGUMENT(TWeakObjectPtr<ABAGameMode>, Game)
	SLATE_END_ARGS()

	void Construct(const FArguments& InArgs);

private:
	TWeakObjectPtr<ABAGameMode> Mode;

	float HealthShare() const;
	FText HealthText() const;
	FText AmmoText() const;
	FText AmmoHint() const;
	FText CrosshairText() const;
	FSlateColor CrosshairColor() const;
};
