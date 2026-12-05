import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';
import 'api.dart';
import 'i18n.dart';
import 'theme.dart';

/// Leaves the app immediately (shown on every screen). The task switcher shows the last screen,
/// so we also clear back to home first.
class QuickExitButton extends StatelessWidget {
  const QuickExitButton({super.key});
  @override
  Widget build(BuildContext context) => IconButton(
        tooltip: tr('quick_exit'),
        icon: const Icon(Icons.close_rounded, color: AlenColors.danger),
        onPressed: () {
          Navigator.of(context).popUntil((r) => r.isFirst);
          SystemNavigator.pop();
        },
      );
}

Future<void> callNumber(String number) async {
  await launchUrl(Uri(scheme: 'tel', path: number));
}

/// Shown when someone may be in danger now (crisis story, SOS end, etc).
Future<void> showHelpSheet(BuildContext context, {String? message}) => showModalBottomSheet(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text(message ?? tr('need_help_now'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
            const SizedBox(height: 16),
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: AlenColors.plum),
              onPressed: () => callNumber('7711'),
              icon: const Icon(Icons.support_agent),
              label: Text(tr('helpline_gbv')),
            ),
            const SizedBox(height: 10),
            FilledButton.icon(
              style: FilledButton.styleFrom(backgroundColor: AlenColors.danger),
              onPressed: () => callNumber('991'),
              icon: const Icon(Icons.local_police),
              label: Text(tr('helpline_police')),
            ),
          ]),
        ),
      ),
    );

String errorText(Object e) {
  if (e is ApiException) {
    if (e.isNetwork) return tr('error_network');
    if (e.code == 'too_many_requests') return tr('error_too_many');
    return e.message ?? e.code;
  }
  return tr('error_generic');
}

void toast(BuildContext context, String text) =>
    ScaffoldMessenger.of(context)..hideCurrentSnackBar()..showSnackBar(SnackBar(content: Text(text)));

/// PIN entry dialog. Returns the PIN or null if cancelled.
Future<String?> askPin(BuildContext context, {String? title}) {
  final ctrl = TextEditingController();
  return showDialog<String>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title ?? tr('pin_enter')),
      content: TextField(
        controller: ctrl,
        autofocus: true,
        obscureText: true,
        keyboardType: TextInputType.number,
        maxLength: 8,
        inputFormatters: [FilteringTextInputFormatter.digitsOnly],
        style: const TextStyle(fontSize: 24, letterSpacing: 8),
        textAlign: TextAlign.center,
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('cancel'))),
        FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text), child: Text(tr('continue'))),
      ],
    ),
  );
}

class SectionCard extends StatelessWidget {
  final Widget child;
  final Color? color;
  final EdgeInsets padding;
  const SectionCard({super.key, required this.child, this.color, this.padding = const EdgeInsets.all(16)});
  @override
  Widget build(BuildContext context) => Card(color: color, child: Padding(padding: padding, child: child));
}

class InfoBanner extends StatelessWidget {
  final String text;
  final IconData icon;
  final Color color;
  final Color background;
  final VoidCallback? onTap;
  const InfoBanner(this.text, {super.key, this.icon = Icons.info_outline, this.color = AlenColors.plumDark, this.background = AlenColors.lavender, this.onTap});
  @override
  Widget build(BuildContext context) => Material(
        color: background,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Row(children: [
              Icon(icon, color: color),
              const SizedBox(width: 12),
              Expanded(child: Text(text, style: TextStyle(color: color))),
              if (onTap != null) Icon(Icons.chevron_right, color: color),
            ]),
          ),
        ),
      );
}

String fmtClock(DateTime d) => '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';

String fmtDuration(Duration d) {
  final neg = d.isNegative;
  d = d.abs();
  final h = d.inHours;
  final m = d.inMinutes % 60;
  final s = d.inSeconds % 60;
  final body = h > 0 ? '$h:${m.toString().padLeft(2, '0')}:${s.toString().padLeft(2, '0')}' : '$m:${s.toString().padLeft(2, '0')}';
  return neg ? '-$body' : body;
}
