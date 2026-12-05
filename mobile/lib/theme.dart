import 'package:flutter/material.dart';

/// ALEN palette — deep wine-plum on soft lavender: calm, safe, feminine, not too pink.
/// (Design reference: team mockup, Dec 2026.) Semantic colours (danger/sage/coral) stay for meaning.
class AlenColors {
  static const plum = Color(0xFF7A2156); // primary: buttons, SOS, active tab
  static const plumDark = Color(0xFF55133B); // headings
  static const plumSoft = Color(0xFFA0628F); // secondary text / icons
  static const lavender = Color(0xFFF2E8F6); // tinted surfaces, chips
  static const lavenderDeep = Color(0xFFE2D0EA); // borders
  static const lilac = Color(0xFFC9A7D8); // decorative accents
  static const background = Color(0xFFF8F2FA); // page background
  static const coral = Color(0xFFE7836C);
  static const coralSoft = Color(0xFFFBE3DC);
  static const sage = Color(0xFF5E9C76);
  static const sageSoft = Color(0xFFE2F0E7);
  static const danger = Color(0xFFC8453B);
  static const dangerSoft = Color(0xFFF8DFDC);
  static const cream = background; // kept for older call sites
  static const ink = Color(0xFF2A1A2E);
  static const muted = Color(0xFF75677D);
}

const alenCardShadow = [BoxShadow(color: Color(0x14552047), blurRadius: 18, offset: Offset(0, 6))];

ThemeData alenTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AlenColors.plum,
    primary: AlenColors.plum,
    secondary: AlenColors.plumSoft,
    surface: Colors.white,
    error: AlenColors.danger,
  );
  final radius = BorderRadius.circular(20);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AlenColors.background,
    fontFamilyFallback: const ['Noto Sans Ethiopic', 'Abyssinica SIL'],
    appBarTheme: const AppBarTheme(
      backgroundColor: AlenColors.background,
      surfaceTintColor: Colors.transparent,
      foregroundColor: AlenColors.plumDark,
      elevation: 0,
      scrolledUnderElevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AlenColors.plumDark),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius, side: const BorderSide(color: AlenColors.lavenderDeep)),
    ),
    drawerTheme: const DrawerThemeData(
      backgroundColor: AlenColors.background,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.horizontal(right: Radius.circular(28))),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: Colors.white,
      surfaceTintColor: Colors.transparent,
      indicatorColor: AlenColors.lavender,
      height: 68,
      labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
            fontSize: 12,
            fontWeight: s.contains(WidgetState.selected) ? FontWeight.w700 : FontWeight.w500,
            color: s.contains(WidgetState.selected) ? AlenColors.plum : AlenColors.muted,
          )),
      iconTheme: WidgetStateProperty.resolveWith(
          (s) => IconThemeData(color: s.contains(WidgetState.selected) ? AlenColors.plum : AlenColors.muted)),
    ),
    listTileTheme: const ListTileThemeData(iconColor: AlenColors.plum, textColor: AlenColors.ink),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        backgroundColor: AlenColors.plum,
        foregroundColor: Colors.white,
        minimumSize: const Size(64, 52),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
        textStyle: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        foregroundColor: AlenColors.plumDark,
        minimumSize: const Size(64, 52),
        side: const BorderSide(color: AlenColors.lavenderDeep, width: 1.5),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(26)),
      ),
    ),
    floatingActionButtonTheme: const FloatingActionButtonThemeData(backgroundColor: AlenColors.plum, foregroundColor: Colors.white),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AlenColors.lavenderDeep)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AlenColors.lavenderDeep)),
      focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: const BorderSide(color: AlenColors.plum, width: 2)),
    ),
    chipTheme: ChipThemeData(
      backgroundColor: AlenColors.lavender,
      selectedColor: AlenColors.plum,
      labelStyle: const TextStyle(color: AlenColors.plumDark),
      secondaryLabelStyle: const TextStyle(color: Colors.white),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      side: BorderSide.none,
    ),
    snackBarTheme: const SnackBarThemeData(behavior: SnackBarBehavior.floating, backgroundColor: AlenColors.plumDark),
  );
}
