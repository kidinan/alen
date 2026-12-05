import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';
import 'i18n.dart';
import 'state.dart';
import 'theme.dart';
import 'package:url_launcher/url_launcher.dart';
import 'screens/contacts_screen.dart';
import 'screens/fake_call_screen.dart';
import 'screens/guardian_screen.dart';
import 'screens/lock_screen.dart';
import 'screens/onboarding_screen.dart';
import 'screens/shell.dart';
import 'screens/sos_screen.dart';
import 'screens/stories_screen.dart';
import 'screens/trip_screen.dart';
import 'services/app_lock.dart';
import 'services/fake_call.dart';
import 'services/notifications.dart';

final navigatorKey = GlobalKey<NavigatorState>();

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // Status bar and the phone's own navigation bar (back / home / recent) match the app; content is
  // kept clear of both (see the builder in AlenApp).
  SystemChrome.setSystemUIOverlayStyle(const SystemUiOverlayStyle(
    statusBarColor: Colors.transparent,
    statusBarIconBrightness: Brightness.dark,
    systemNavigationBarColor: Colors.white,
    systemNavigationBarIconBrightness: Brightness.dark,
  ));
  final state = AppState();
  await state.boot();
  FakeCall.init();
  await AppLock.init();
  // notifications after the session exists so the push token can be registered
  Notifications.init();

  Notifications.taps.stream.listen((payload) => _openFromNotification(state, payload));
  FakeCall.answered.stream.listen((caller) {
    navigatorKey.currentState?.push(MaterialPageRoute(builder: (_) => InCallScreen(caller: caller)));
  });

  runApp(ChangeNotifierProvider.value(value: state, child: const AlenApp()));
}

/// Opens the screen a notification belongs to. Works for every prompt (1/3, 2/3, 3/3), from the bell list,
/// and when the tap launched the app: if the app is not ready yet (still loading / onboarding) it retries.
/// Always returns to the main screen first, so repeated taps never stack several copies of the same page.
void _openFromNotification(AppState state, String payload, [int attempt = 0]) {
  if (payload.startsWith('url:')) {
    // an emergency contact's alert: open her location in the maps app
    launchUrl(Uri.parse(payload.substring(4)), mode: LaunchMode.externalApplication);
    return;
  }
  final Widget? screen = switch (payload) {
    'contacts' || 'contact_request' || 'contact_linked' => const ContactsScreen(),
    'trip' || 'trip_prompt' || 'trip_alert' => const TripScreen(),
    'guardian' || 'sos_nearby' => const GuardianScreen(),
    'sos_update' => state.activeSosId != null ? SosScreen(resumeId: state.activeSosId) : null,
    'story_status' => const StoriesScreen(),
    _ => null,
  };
  if (screen == null) return;
  final nav = navigatorKey.currentState;
  if (nav == null || !state.ready || !state.onboarded) {
    if (attempt < 30) Future.delayed(const Duration(milliseconds: 300), () => _openFromNotification(state, payload, attempt + 1));
    return;
  }
  nav.popUntil((r) => r.isFirst);
  nav.push(MaterialPageRoute(builder: (_) => screen));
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
      // Android 15+ draws apps edge-to-edge. Reserve the system navigation bar area for every screen
      // (pages, dialogs, bottom sheets) so the phone's back/home/recent buttons never cover content.
      builder: (context, child) => ColoredBox(
        color: Colors.white,
        child: SafeArea(
          top: false,
          left: false,
          right: false,
          child: ValueListenableBuilder<bool>(
            valueListenable: AppLock.locked,
            builder: (context, locked, _) => Stack(children: [
              child ?? const SizedBox.shrink(),
              // app lock covers everything (incl. dialogs); SOS on the lock screen works without the PIN
              if (locked && state.ready && state.onboarded)
                Positioned.fill(
                  // own Navigator: the lock sits above the app's navigator, and its text field / dialog need one
                  child: Navigator(
                    onGenerateRoute: (_) => MaterialPageRoute(
                      builder: (_) => LockScreen(onSos: () {
                        AppLock.locked.value = false;
                        navigatorKey.currentState?.push(MaterialPageRoute(builder: (_) => const SosScreen()));
                      }),
                    ),
                  ),
                ),
            ]),
          ),
        ),
      ),
      home: !state.ready
          ? const Scaffold(body: Center(child: CircularProgressIndicator()))
          : state.onboarded
              ? AppShell(key: ValueKey(appLang))
              : const OnboardingScreen(),
    );
  }
}
