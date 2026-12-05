import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'settings_screen.dart';
import 'sos_screen.dart';
import 'stories_screen.dart';
import 'trip_screen.dart';

/// Home tab: greeting, status banners, the SOS button, her safety setup, recent stories, helplines.
/// The tools (job-ad check, Arrive Safe, fake call, stories, guardians) live in the side drawer.
class HomeTab extends StatefulWidget {
  /// Switch the shell's bottom tab (1 = Contacts, 2 = Safety map).
  final ValueChanged<int> onOpenTab;
  const HomeTab({super.key, required this.onOpenTab});
  @override
  State<HomeTab> createState() => _HomeTabState();
}

class _HomeTabState extends State<HomeTab> {
  List<Map<String, dynamic>>? stories;

  @override
  void initState() {
    super.initState();
    _loadStories();
  }

  Future<void> _loadStories() async {
    try {
      final res = await api.get('/api/stories?locale=$appLang');
      if (mounted) setState(() => stories = List<Map<String, dynamic>>.from(res['items']).take(3).toList());
    } catch (_) {
      if (mounted) setState(() => stories = const []);
    }
  }

  Future<void> _refresh() async {
    await Future.wait([context.read<AppState>().refresh(), _loadStories()]);
  }

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final linked = s.contacts.any((c) => c.telegramLinked);
    return RefreshIndicator(
      onRefresh: _refresh,
      child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
        // ── greeting ──
        Text(
          s.displayName == null ? '${tr('home_hello_anon')} 👋' : '${tr('home_hello', {'name': s.displayName})} 👋',
          style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: AlenColors.ink),
        ),
        const SizedBox(height: 2),
        Text(tr('home_subtitle'), style: const TextStyle(fontSize: 15, color: AlenColors.muted)),
        const SizedBox(height: 14),

        // ── status banners ──
        if (s.lastError != null)
          _gap(InfoBanner(s.lastError!, icon: Icons.wifi_off, color: AlenColors.danger, background: AlenColors.dangerSoft, onTap: s.refresh)),
        if (s.activeTrip != null)
          _gap(InfoBanner(tr('active_trip_banner', {'time': fmtClock(s.activeTrip!.dueAt)}), icon: Icons.local_taxi, onTap: () => _open(const TripScreen()))),

        // ── SOS ──
        const SizedBox(height: 6),
        Center(child: SosHoldButton(onTriggered: () => _open(const SosScreen()))),
        const SizedBox(height: 22),

        // ── safety setup checklist ──
        _Card(
          title: tr('ready_title'),
          child: Column(children: [
            _Check(done: s.contacts.isNotEmpty, text: s.contacts.isNotEmpty ? tr('ready_contacts') : tr('ready_contacts_todo'), onTap: () => widget.onOpenTab(1)),
            _Check(done: linked, text: linked ? tr('ready_telegram') : tr('ready_telegram_todo'), onTap: () => widget.onOpenTab(1)),
            _Check(done: s.hasSafetyPin, text: s.hasSafetyPin ? tr('ready_pin') : tr('ready_pin_todo'), onTap: () => _open(const PinsScreen())),
          ]),
        ),
        const SizedBox(height: 16),

        // ── recent stories ──
        Row(children: [
          Expanded(child: Text(tr('recent_stories'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AlenColors.ink))),
          TextButton(
            onPressed: () => _open(const StoriesScreen()),
            child: Row(mainAxisSize: MainAxisSize.min, children: [Text(tr('see_all')), const SizedBox(width: 4), const Icon(Icons.arrow_forward, size: 16)]),
          ),
        ]),
        const SizedBox(height: 4),
        if (stories == null)
          const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator()))
        else if (stories!.isEmpty)
          Padding(padding: const EdgeInsets.symmetric(vertical: 12), child: Text(tr('stories_empty'), style: const TextStyle(color: AlenColors.muted)))
        else
          for (final st in stories!) StoryCard(story: st),
        const SizedBox(height: 8),

        // ── helplines with what each one is for ──
        _Card(
          title: tr('helplines_title'),
          tinted: true,
          child: Column(children: [
            _Helpline(number: '7711', icon: Icons.support_agent, color: AlenColors.plum, desc: tr('helpline_7711_desc')),
            const Divider(height: 20, color: AlenColors.lavenderDeep),
            _Helpline(number: '991', icon: Icons.local_police_outlined, color: AlenColors.danger, desc: tr('helpline_991_desc')),
          ]),
        ),
      ]),
    );
  }

  Widget _gap(Widget w) => Padding(padding: const EdgeInsets.only(bottom: 10), child: w);
}

class _Card extends StatelessWidget {
  final String title;
  final Widget child;
  final bool tinted;
  const _Card({required this.title, required this.child, this.tinted = false});
  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        decoration: BoxDecoration(
          color: tinted ? AlenColors.lavender : Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: AlenColors.lavenderDeep),
          boxShadow: tinted ? null : alenCardShadow,
        ),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AlenColors.plumDark)),
          const SizedBox(height: 10),
          child,
        ]),
      );
}

class _Check extends StatelessWidget {
  final bool done;
  final String text;
  final VoidCallback onTap;
  const _Check({required this.done, required this.text, required this.onTap});
  @override
  Widget build(BuildContext context) => InkWell(
        borderRadius: BorderRadius.circular(12),
        onTap: done ? null : onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 7),
          child: Row(children: [
            Icon(done ? Icons.check_circle_rounded : Icons.radio_button_unchecked, color: done ? AlenColors.sage : AlenColors.plumSoft, size: 22),
            const SizedBox(width: 10),
            Expanded(
              child: Text(text, style: TextStyle(color: done ? AlenColors.muted : AlenColors.ink, fontWeight: done ? FontWeight.w500 : FontWeight.w600)),
            ),
            if (!done) const Icon(Icons.chevron_right, color: AlenColors.plumSoft),
          ]),
        ),
      );
}

class _Helpline extends StatelessWidget {
  final String number;
  final IconData icon;
  final Color color;
  final String desc;
  const _Helpline({required this.number, required this.icon, required this.color, required this.desc});
  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        CircleAvatar(radius: 22, backgroundColor: color.withValues(alpha: 0.12), child: Icon(icon, color: color)),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(number, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800, color: color)),
            const SizedBox(height: 2),
            Text(desc, style: const TextStyle(fontSize: 13.5, color: AlenColors.ink, height: 1.35)),
          ]),
        ),
        const SizedBox(width: 8),
        IconButton.filled(
          tooltip: number,
          style: IconButton.styleFrom(backgroundColor: color, foregroundColor: Colors.white, minimumSize: const Size(48, 48)),
          onPressed: () => callNumber(number),
          icon: const Icon(Icons.call),
        ),
      ]);
}

/// Big SOS: press and hold 2 s (prevents pocket/accidental triggers), with a progress ring and vibration.
class SosHoldButton extends StatefulWidget {
  final VoidCallback onTriggered;
  const SosHoldButton({super.key, required this.onTriggered});
  @override
  State<SosHoldButton> createState() => _SosHoldButtonState();
}

class _SosHoldButtonState extends State<SosHoldButton> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(vsync: this, duration: const Duration(seconds: 2))
    ..addStatusListener((st) {
      if (st == AnimationStatus.completed) {
        HapticFeedback.heavyImpact();
        _c.reset();
        widget.onTriggered();
      }
    });

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTapDown: (_) {
        HapticFeedback.selectionClick();
        _c.forward();
      },
      onTapUp: (_) => _c.reverse(),
      onTapCancel: () => _c.reverse(),
      child: AnimatedBuilder(
        animation: _c,
        builder: (_, _) => SizedBox(
          width: 220,
          height: 220,
          child: Stack(alignment: Alignment.center, children: [
            // soft halo
            Container(
              width: 220,
              height: 220,
              decoration: BoxDecoration(shape: BoxShape.circle, color: AlenColors.lilac.withValues(alpha: 0.22 + 0.25 * _c.value)),
            ),
            Container(width: 192, height: 192, decoration: const BoxDecoration(shape: BoxShape.circle, color: Colors.white)),
            SizedBox(
              width: 192,
              height: 192,
              child: CircularProgressIndicator(value: _c.value, strokeWidth: 7, color: AlenColors.plum, backgroundColor: Colors.transparent),
            ),
            Container(
              width: 166,
              height: 166,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: const LinearGradient(colors: [Color(0xFF9A2E6C), AlenColors.plumDark], begin: Alignment.topLeft, end: Alignment.bottomRight),
                boxShadow: [BoxShadow(color: AlenColors.plum.withValues(alpha: 0.35), blurRadius: 24, offset: const Offset(0, 10))],
              ),
              alignment: Alignment.center,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.shield_outlined, color: Colors.white, size: 30),
                const Text('SOS', style: TextStyle(color: Colors.white, fontSize: 38, fontWeight: FontWeight.w900, letterSpacing: 2, height: 1.1)),
                Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 18),
                  child: Text(tr('sos_hold_hint'), textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 12)),
                ),
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}
