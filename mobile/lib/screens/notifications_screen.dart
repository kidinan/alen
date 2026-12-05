import 'package:flutter/material.dart';
import '../i18n.dart';
import '../services/notifications.dart';
import '../theme.dart';
import '../widgets.dart';

/// Notifications received on this phone (danger-zone warnings, Arrive Safe, SOS, story updates).
/// Stored only on the phone; opening this screen marks them as read.
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});
  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  @override
  void initState() {
    super.initState();
    Notifications.markAllSeen();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('notifications_title')), actions: [
        ValueListenableBuilder<List<NoticeItem>>(
          valueListenable: Notifications.history,
          builder: (_, items, _) => items.isEmpty
              ? const SizedBox.shrink()
              : TextButton(onPressed: Notifications.clearHistory, child: Text(tr('notifications_clear'))),
        ),
      ]),
      body: ValueListenableBuilder<List<NoticeItem>>(
        valueListenable: Notifications.history,
        builder: (context, items, _) {
          if (items.isEmpty) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(32),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.notifications_none_rounded, size: 56, color: AlenColors.lilac),
                  const SizedBox(height: 12),
                  Text(tr('notifications_empty'), textAlign: TextAlign.center, style: const TextStyle(color: AlenColors.muted, height: 1.4)),
                ]),
              ),
            );
          }
          return ListView.separated(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            itemCount: items.length,
            separatorBuilder: (_, _) => const SizedBox(height: 10),
            itemBuilder: (context, i) => _NoticeTile(items[i]),
          );
        },
      ),
    );
  }
}

class _NoticeTile extends StatelessWidget {
  final NoticeItem n;
  const _NoticeTile(this.n);

  (IconData, Color) get _look {
    final p = n.payload ?? '';
    if (p.startsWith('zone') || (n.urgent && p.isEmpty)) return (Icons.warning_amber_rounded, AlenColors.coral);
    if (p.startsWith('trip')) return (Icons.local_taxi_outlined, AlenColors.plum);
    if (p == 'guardian' || p.startsWith('sos')) return (Icons.volunteer_activism_outlined, AlenColors.danger);
    if (p.startsWith('story')) return (Icons.auto_stories_outlined, AlenColors.plumSoft);
    return (Icons.notifications_none_rounded, AlenColors.plumSoft);
  }

  String _ago(DateTime at) {
    final d = DateTime.now().difference(at);
    if (d.inMinutes < 1) return fmtClock(at);
    if (d.inHours < 1) return '${d.inMinutes}m';
    if (d.inDays < 1) return '${d.inHours}h';
    return '${at.day}/${at.month}';
  }

  @override
  Widget build(BuildContext context) {
    final (icon, color) = _look;
    return Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        borderRadius: BorderRadius.circular(18),
        onTap: n.payload == null || n.payload!.isEmpty ? null : () => Notifications.taps.add(n.payload!),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(borderRadius: BorderRadius.circular(18), border: Border.all(color: AlenColors.lavenderDeep)),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(color: color.withValues(alpha: 0.13), borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, color: color),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(n.title, style: const TextStyle(fontWeight: FontWeight.w700, color: AlenColors.ink)),
                const SizedBox(height: 2),
                Text(n.body, style: const TextStyle(fontSize: 13.5, color: AlenColors.muted, height: 1.35)),
              ]),
            ),
            const SizedBox(width: 8),
            Text(_ago(n.at), style: const TextStyle(fontSize: 12, color: AlenColors.muted)),
          ]),
        ),
      ),
    );
  }
}
