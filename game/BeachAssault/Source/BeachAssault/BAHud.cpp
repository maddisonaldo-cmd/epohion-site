#include "BAHud.h"
#include "BABoat.h"
#include "BAConfig.h"
#include "BAGameMode.h"
#include "BASoldier.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Notifications/SProgressBar.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

static FSlateFontInfo BAFont(int32 Size)
{
	return FCoreStyle::GetDefaultFontStyle("Bold", Size);
}

float SBAHud::HealthShare() const
{
	const ABAGameMode* Game = Mode.Get();
	if (!Game)
	{
		return 0.f;
	}
	if (const ABASoldier* Soldier = Game->GetSoldier())
	{
		return Soldier->Health / BACfg::PlayerHealth;
	}
	return Game->GetBoat() ? Game->GetBoat()->Health / BACfg::BoatHealth : 0.f;
}

FText SBAHud::HealthText() const
{
	const ABAGameMode* Game = Mode.Get();
	const bool bOnFoot = Game && Game->GetSoldier();
	return FText::FromString(FString::Printf(TEXT("%s  %d"), bOnFoot ? TEXT("ЗДОРОВЬЕ") : TEXT("ПРОЧНОСТЬ ЛОДКИ"),
		FMath::CeilToInt32(HealthShare() * 100.f)));
}

FText SBAHud::AmmoText() const
{
	const ABAGameMode* Game = Mode.Get();
	if (!Game)
	{
		return FText::GetEmpty();
	}
	if (const ABASoldier* Soldier = Game->GetSoldier())
	{
		if (Soldier->ReloadLeft > 0.f)
		{
			return FText::FromString(TEXT("Перезарядка..."));
		}
		return FText::FromString(FString::Printf(TEXT("%d / %d"), Soldier->Mag, Soldier->Ammo));
	}
	return Game->GetBoat()
		? FText::FromString(FString::Printf(TEXT("Форсаж %d%%"), FMath::RoundToInt32(Game->GetBoat()->Boost * 100.f)))
		: FText::GetEmpty();
}

FText SBAHud::AmmoHint() const
{
	const ABAGameMode* Game = Mode.Get();
	if (!Game)
	{
		return FText::GetEmpty();
	}
	if (const ABASoldier* Soldier = Game->GetSoldier())
	{
		return FText::FromString(FString::Printf(TEXT("Гранаты [G]: %d"), Soldier->Grenades));
	}
	return FText::FromString(TEXT("Shift: ускорение"));
}

FText SBAHud::CrosshairText() const
{
	const ABAGameMode* Game = Mode.Get();
	const ABASoldier* Soldier = Game ? Game->GetSoldier() : nullptr;
	if (!Soldier || Soldier->Health <= 0.f)
	{
		return FText::GetEmpty();
	}
	if (Soldier->HitMarker > 0.f)
	{
		return FText::FromString(TEXT("X"));
	}
	return Soldier->AimAlpha > 0.6f ? FText::GetEmpty() : FText::FromString(TEXT("+"));
}

FSlateColor SBAHud::CrosshairColor() const
{
	const ABAGameMode* Game = Mode.Get();
	const ABASoldier* Soldier = Game ? Game->GetSoldier() : nullptr;
	const bool bHead = Soldier && Soldier->HitMarker > 0.f && Soldier->bLastHitWasHead;
	return FSlateColor(bHead ? FLinearColor(1.f, 0.1f, 0.05f, 1.f) : FLinearColor(1.f, 1.f, 1.f, 0.9f));
}

void SBAHud::Construct(const FArguments& InArgs)
{
	Mode = InArgs._Game;
	SetVisibility(EVisibility::HitTestInvisible);

	const FSlateBrush* White = FCoreStyle::Get().GetBrush("GenericWhiteBox");
	const FLinearColor Shadow(0.f, 0.f, 0.f, 0.8f);
	const FVector2D ShadowOffset(1.5, 1.5);

	ChildSlot
	[
		SNew(SOverlay)

		// Краснота при ранении
		+ SOverlay::Slot()
		[
			SNew(SBorder)
			.BorderImage(White)
			.BorderBackgroundColor_Lambda([this]()
			{
				return FSlateColor(FLinearColor(0.5f, 0.f, 0.f, Mode.IsValid() ? Mode->RedFlash() : 0.f));
			})
		]

		// Задача и расстояние
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Top).Padding(FMargin(0.f, 28.f))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
			[
				SNew(STextBlock)
				.Font(BAFont(17))
				.ShadowOffset(ShadowOffset)
				.ShadowColorAndOpacity(Shadow)
				.Text_Lambda([this]() { return FText::FromString(Mode.IsValid() ? Mode->ObjectiveText() : FString()); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(FMargin(0.f, 6.f))
			[
				SNew(STextBlock)
				.Font(BAFont(20))
				.ShadowOffset(ShadowOffset)
				.ShadowColorAndOpacity(Shadow)
				.ColorAndOpacity(FSlateColor(FLinearColor(1.f, 0.72f, 0.15f, 1.f)))
				.Text_Lambda([this]() { return FText::FromString(Mode.IsValid() ? Mode->DistanceText() : FString()); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
			[
				SNew(SBox)
				.WidthOverride(420.f)
				.HeightOverride(8.f)
				.Visibility_Lambda([this]()
				{
					return Mode.IsValid() && Mode->GetStage() == EBAStage::Boat ? EVisibility::HitTestInvisible : EVisibility::Collapsed;
				})
				[
					SNew(SProgressBar)
					.FillColorAndOpacity(FSlateColor(FLinearColor(1.f, 0.72f, 0.15f, 1.f)))
					.Percent_Lambda([this]() { return TOptional<float>(Mode.IsValid() ? Mode->CrossingProgress() : 0.f); })
				]
			]
		]

		// Крупное сообщение
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center).Padding(FMargin(0.f, 0.f, 0.f, 330.f))
		[
			SNew(STextBlock)
			.Font(BAFont(26))
			.Justification(ETextJustify::Center)
			.ShadowOffset(ShadowOffset)
			.ShadowColorAndOpacity(Shadow)
			.Text_Lambda([this]() { return FText::FromString(Mode.IsValid() ? Mode->MessageText() : FString()); })
		]

		// Прицел
		+ SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Center)
		[
			SNew(STextBlock)
			.Font(BAFont(18))
			.Text_Lambda([this]() { return CrosshairText(); })
			.ColorAndOpacity_Lambda([this]() { return CrosshairColor(); })
		]

		// Здоровье
		+ SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Bottom).Padding(FMargin(36.f, 32.f))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight()
			[
				SNew(STextBlock)
				.Font(BAFont(16))
				.ShadowOffset(ShadowOffset)
				.ShadowColorAndOpacity(Shadow)
				.Text_Lambda([this]() { return HealthText(); })
			]
			+ SVerticalBox::Slot().AutoHeight().Padding(FMargin(0.f, 6.f, 0.f, 0.f))
			[
				SNew(SBox)
				.WidthOverride(280.f)
				.HeightOverride(14.f)
				[
					SNew(SProgressBar)
					.Percent_Lambda([this]() { return TOptional<float>(HealthShare()); })
					.FillColorAndOpacity_Lambda([this]()
					{
						return FSlateColor(FMath::Lerp(FLinearColor(0.8f, 0.05f, 0.03f, 1.f), FLinearColor(0.25f, 0.65f, 0.2f, 1.f), HealthShare()));
					})
				]
			]
		]

		// Патроны или форсаж
		+ SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Bottom).Padding(FMargin(36.f, 32.f))
		[
			SNew(SVerticalBox)
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(STextBlock)
				.Font(BAFont(28))
				.ShadowOffset(ShadowOffset)
				.ShadowColorAndOpacity(Shadow)
				.Text_Lambda([this]() { return AmmoText(); })
			]
			+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Right)
			[
				SNew(STextBlock)
				.Font(BAFont(14))
				.ShadowOffset(ShadowOffset)
				.ShadowColorAndOpacity(Shadow)
				.Text_Lambda([this]() { return AmmoHint(); })
			]
		]

		// Экран гибели, победы и паузы
		+ SOverlay::Slot()
		[
			SNew(SBorder)
			.BorderImage(White)
			.BorderBackgroundColor(FSlateColor(FLinearColor(0.f, 0.f, 0.f, 0.72f)))
			.HAlign(HAlign_Center)
			.VAlign(VAlign_Center)
			.Visibility_Lambda([this]()
			{
				return Mode.IsValid() && !Mode->ScreenTitle().IsEmpty() ? EVisibility::HitTestInvisible : EVisibility::Collapsed;
			})
			[
				SNew(SVerticalBox)
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center)
				[
					SNew(STextBlock)
					.Font(BAFont(48))
					.Text_Lambda([this]() { return FText::FromString(Mode.IsValid() ? Mode->ScreenTitle() : FString()); })
				]
				+ SVerticalBox::Slot().AutoHeight().HAlign(HAlign_Center).Padding(FMargin(0.f, 24.f, 0.f, 0.f))
				[
					SNew(STextBlock)
					.Font(BAFont(18))
					.Justification(ETextJustify::Center)
					.Text_Lambda([this]() { return FText::FromString(Mode.IsValid() ? Mode->ScreenDetails() : FString()); })
				]
			]
		]
	];
}
