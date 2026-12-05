import 'package:flutter/material.dart';
import '../i18n.dart';
import '../services/app_lock.dart';
import '../services/notifications.dart';
import '../theme.dart';
import 'home_screen.dart';
import 'shell.dart';

/// Shown over the whole app while the app lock is on. SOS works without the PIN — in danger she must never
/// be slowed down by a lock.
class LockScreen extends StatefulWidget {
  final VoidCallback onSos;
  const LockScreen({super.key, required this.onSos});
  @override
  State<LockScreen> createState() => _LockScreenState();
}

class _LockScreenState extends State<LockScreen> {
  final ctrl = TextEditingController();
  String? error;

  Future<void> _unlock() async {
    final ok = await AppLock.check(ctrl.text.trim());
    if (!mounted) return;
    ctrl.clear();
    setState(() => error = ok ? null : tr('lock_wrong'));
  }

  Future<void> _forgot() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(tr('lock_forgot')),
        content: Text(tr('lock_forgot_body')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(tr('cancel'))),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: Text(tr('lock_forgot_confirm'))),
        ],
      ),
    );
    if (yes == true) {
      await Notifications.clearHistory();
      await AppLock.disable();
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: ListView(padding: const EdgeInsets.fromLTRB(24, 32, 24, 24), children: [
            const Center(child: BrandTitle(large: true)),
            const SizedBox(height: 28),
            Center(child: SosHoldButton(onTriggered: widget.onSos)),
            const SizedBox(height: 8),
            Text(tr('lock_sos_note'), textAlign: TextAlign.center, style: const TextStyle(color: AlenColors.muted, fontSize: 13)),
            const SizedBox(height: 28),
            TextField(
              controller: ctrl,
              obscureText: true,
              keyboardType: TextInputType.number,
              maxLength: 8,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 22, letterSpacing: 8),
              decoration: InputDecoration(labelText: tr('lock_enter'), errorText: error, counterText: ''),
              onSubmitted: (_) => _unlock(),
            ),
            const SizedBox(height: 12),
            FilledButton(onPressed: _unlock, child: Text(tr('lock_unlock'))),
            TextButton(onPressed: _forgot, child: Text(tr('lock_forgot'))),
          ]),
        ),
      );
}
