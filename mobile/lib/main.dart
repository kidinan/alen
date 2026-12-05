import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';
import 'i18n.dart';
import 'state.dart';
import 'theme.dart';
import 'screens/fake_call_screen.dart';
import 'screens/guardian_screen.dart';
import 'screens/home_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/trip_screen.dart';
import 'services/fake_call.dart';
import 'services/notifications.dart';

final navigatorKey = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final state = AppState();
  await state.boot();
  FakeCall.init();
  // notifications after the session exists so the push token can be registered
  Notifications.init();

  Notifications.taps.stream.listen((payload) {
    final nav = navigatorKey.currentState;
    if (nav == null) return;
    if (payload == 'trip') nav.push(MaterialPageRoute(builder: (_) => const TripScreen()));
    if (payload == 'guardian') nav.push(MaterialPageRoute(builder: (_) => const GuardianScreen()));
  });
  FakeCall.answered.stream.listen((caller) {
    navigatorKey.currentState?.push(MaterialPageRoute(builder: (_) => InCallScreen(caller: caller)));
  });

  runApp(ChangeNotifierProvider.value(value: state, child: const AlenApp()));
}

class AlenApp extends StatelessWidget {
  const AlenApp({super.key});

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    // Material widgets have no Afaan Oromo translations, so they fall back to English when 'om' is chosen.
    final materialLocale = Locale(state.lang == 'om' ? 'en' : state.lang);
    return MaterialApp(
      navigatorKey: navigatorKey,
      title: 'ALEN',
      debugShowCheckedModeBanner: false,
      theme: alenTheme(),
      locale: materialLocale,
      supportedLocales: const [Locale('am'), Locale('en')],
      localizationsDelegates: const [
        GlobalMaterialLocalizations.delegate,
        GlobalWidgetsLocalizations.delegate,
        GlobalCupertinoLocalizations.delegate,
      ],
      home: !state.ready
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : state.onboarded
              ? HomeScreen(key: ValueKey(appLang))
              : const OnboardingScreen(),
    );
  }
}
