import 'package:flutter/material.dart';

/// ALEN palette — calm, safe, feminine, not too pink. Keep in sync with backend/src/app/globals.css.
class AlenColors {
  static const plum = Color(0xFF6D3B7B);
  static const plumDark = Color(0xFF4E2959);
  static const plumSoft = Color(0xFF8E5C9C);
  static const lavender = Color(0xFFEFE7F5);
  static const lavenderDeep = Color(0xFFDCCBE8);
  static const coral = Color(0xFFE7836C);
  static const coralSoft = Color(0xFFFBE3DC);
  static const sage = Color(0xFF5E9C76);
  static const sageSoft = Color(0xFFE2F0E7);
  static const danger = Color(0xFFC8453B);
  static const dangerSoft = Color(0xFFF8DFDC);
  static const cream = Color(0xFFFBF7F4);
  static const ink = Color(0xFF2A2233);
  static const muted = Color(0xFF6F6479);
}

ThemeData alenTheme() {
  final scheme = ColorScheme.fromSeed(
    seedColor: AlenColors.plum,
    primary: AlenColors.plum,
    secondary: AlenColors.coral,
    surface: Colors.white,
    error: AlenColors.danger,
  );
  final radius = BorderRadius.circular(18);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: AlenColors.cream,
    fontFamilyFallback: const ['Noto Sans Ethiopic', 'Abyssinica SIL'],
    appBarTheme: const AppBarTheme(
      backgroundColor: AlenColors.cream,
      foregroundColor: AlenColors.plumDark,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: AlenColors.plumDark),
    ),
    cardTheme: CardThemeData(
      color: Colors.white,
      elevation: 0,
      margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: radius, side: const BorderSide(color: AlenColors.lavenderDeep)),
    ),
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
