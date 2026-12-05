import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../i18n.dart';
import '../services/location.dart';
import '../services/notifications.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'contacts_screen.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});
  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  int step = 0;
  final nameCtrl = TextEditingController();
  bool busy = false;

  Future<void> _connectAndNext() async {
    setState(() => busy = true);
    final state = context.read<AppState>();
    await state.refresh();
    if (!mounted) return;
    setState(() => busy = false);
    if (state.lastError != null) {
      toast(context, state.lastError!);
      return;
    }
    setState(() => step = 2);
  }

  Future<void> _saveName() async {
    setState(() => busy = true);
    try {
      await context.read<AppState>().setDisplayName(nameCtrl.text);
      if (mounted) setState(() => step = 3);
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _permissions() async {
    await LocationService.ensurePermission();
    await Notifications.requestPermission();
    await Notifications.registerPushToken();
    if (mounted) setState(() => step = 4);
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    return Scaffold(
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: AnimatedSwitcher(duration: const Duration(milliseconds: 250), child: _step(state)),
        ),
      ),
    );
  }

  Widget _step(AppState state) {
    switch (step) {
      case 0:
        return Column(key: const ValueKey(0), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Spacer(),
          const _Logo(),
          const SizedBox(height: 24),
          Text(tr('choose_language'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
          const SizedBox(height: 20),
          for (final e in languages.entries)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: OutlinedButton(
                style: OutlinedButton.styleFrom(
                  backgroundColor: state.lang == e.key ? AlenColors.lavender : Colors.white,
                  side: BorderSide(color: state.lang == e.key ? AlenColors.plum : AlenColors.lavenderDeep, width: 2),
                ),
                onPressed: () => state.setLang(e.key),
                child: Text(e.value, style: const TextStyle(fontSize: 18)),
              ),
            ),
          const Spacer(),
          FilledButton(onPressed: () => setState(() => step = 1), child: Text(tr('continue'))),
        ]);
      case 1:
        return Column(key: const ValueKey(1), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Spacer(),
          const _Logo(),
          const SizedBox(height: 24),
          Text(tr('welcome_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
          const SizedBox(height: 12),
          Text(tr('welcome_body'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 16, height: 1.5, color: AlenColors.muted)),
          const Spacer(),
          FilledButton(onPressed: busy ? null : _connectAndNext, child: busy ? const _Spinner() : Text(tr('continue'))),
        ]);
      case 2:
        return Column(key: const ValueKey(2), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Spacer(),
          Text(tr('your_name_title'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
          const SizedBox(height: 8),
          Text(tr('your_name_hint'), style: const TextStyle(color: AlenColors.muted)),
          const SizedBox(height: 16),
          TextField(controller: nameCtrl, textCapitalization: TextCapitalization.words, maxLength: 60),
          const Spacer(),
          FilledButton(onPressed: busy ? null : _saveName, child: busy ? const _Spinner() : Text(tr('continue'))),
          TextButton(onPressed: () => setState(() => step = 3), child: Text(tr('skip'))),
        ]);
      case 3:
        return Column(key: const ValueKey(3), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Spacer(),
          const Icon(Icons.shield_moon_outlined, size: 64, color: AlenColors.plum),
          const SizedBox(height: 16),
          Text(tr('permissions_title'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
          const SizedBox(height: 12),
          Text(tr('permissions_body'), style: const TextStyle(fontSize: 15, height: 1.6, color: AlenColors.ink)),
          const SizedBox(height: 12),
          Text(tr('settings_privacy'), style: const TextStyle(fontSize: 13, height: 1.5, color: AlenColors.muted)),
          const Spacer(),
          FilledButton(onPressed: _permissions, child: Text(tr('allow'))),
        ]);
      default:
        return Column(key: const ValueKey(4), crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(child: ContactsBody(embedded: true)),
          FilledButton(
            onPressed: () => state.finishOnboarding(),
            child: Text(state.contacts.isEmpty ? tr('skip') : tr('continue')),
          ),
        ]);
    }
  }
}

class _Logo extends StatelessWidget {
  const _Logo();
  @override
  Widget build(BuildContext context) => Column(children: [
        Container(
          width: 88,
          height: 88,
          decoration: BoxDecoration(color: AlenColors.plum, borderRadius: BorderRadius.circular(28)),
          alignment: Alignment.center,
          child: const Text('አ', style: TextStyle(fontSize: 44, color: Colors.white, fontWeight: FontWeight.w700)),
        ),
        const SizedBox(height: 12),
        Text(tr('app_name'), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: AlenColors.plumDark)),
        Text(tr('tagline'), style: const TextStyle(color: AlenColors.plumSoft)),
      ]);
}

class _Spinner extends StatelessWidget {
  const _Spinner();
  @override
  Widget build(BuildContext context) =>
      const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.5, color: Colors.white));
}
