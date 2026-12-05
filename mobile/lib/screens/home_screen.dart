import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'contacts_screen.dart';
import 'fake_call_screen.dart';
import 'guardian_screen.dart';
import 'map_screen.dart';
import 'scam_screen.dart';
import 'settings_screen.dart';
import 'sos_screen.dart';
import 'stories_screen.dart';
import 'trip_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});
  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final s = context.read<AppState>();
      s.refresh();
      // an SOS that was running when the app closed is resumed
      if (s.activeSosId != null) _open(SosScreen(resumeId: s.activeSosId));
    });
  }

  void _open(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    final features = [
      (Icons.map_outlined, tr('feature_map'), AlenColors.sage, const MapScreen()),
      (Icons.local_taxi_outlined, tr('feature_trip'), AlenColors.plum, const TripScreen()),
      (Icons.work_outline, tr('feature_scam'), AlenColors.coral, const ScamScreen()),
      (Icons.phone_in_talk_outlined, tr('feature_fake_call'), AlenColors.plumSoft, const FakeCallScreen()),
      (Icons.forum_outlined, tr('feature_stories'), AlenColors.coral, const StoriesScreen()),
      (Icons.people_outline, tr('feature_contacts'), AlenColors.sage, const ContactsScreen()),
    ];
    return Scaffold(
      appBar: AppBar(
        title: Text(s.displayName == null ? tr('home_hello_anon') : tr('home_hello', {'name': s.displayName})),
        actions: [
          IconButton(icon: const Icon(Icons.volunteer_activism_outlined), tooltip: tr('feature_guardian'), onPressed: () => _open(const GuardianScreen())),
          IconButton(icon: const Icon(Icons.settings_outlined), tooltip: tr('feature_settings'), onPressed: () => _open(const SettingsScreen())),
          const QuickExitButton(),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: s.refresh,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 4, 16, 24), children: [
          if (s.lastError != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: InfoBanner(s.lastError!, icon: Icons.wifi_off, color: AlenColors.danger, background: AlenColors.dangerSoft, onTap: s.refresh),
            ),
          if (s.activeTrip != null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: InfoBanner(tr('active_trip_banner', {'time': fmtClock(s.activeTrip!.dueAt)}),
                  icon: Icons.local_taxi, onTap: () => _open(const TripScreen())),
            ),
          if (s.contacts.isEmpty && s.lastError == null)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: InfoBanner(tr('no_contacts_banner'), icon: Icons.person_add_alt, color: AlenColors.coral, background: AlenColors.coralSoft,
                  onTap: () => _open(const ContactsScreen())),
            ),
          const SizedBox(height: 8),
          Center(child: SosHoldButton(onTriggered: () => _open(const SosScreen()))),
          const SizedBox(height: 28),
          GridView.count(
            crossAxisCount: 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            childAspectRatio: 1.35,
            children: [
              for (final f in features)
                Material(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: () => _open(f.$4),
                    child: Container(
                      decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: AlenColors.lavenderDeep)),
                      padding: const EdgeInsets.all(14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                        CircleAvatar(backgroundColor: f.$3.withValues(alpha: 0.14), child: Icon(f.$1, color: f.$3)),
                        Text(f.$2, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15, color: AlenColors.ink)),
                      ]),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 20),
          Row(children: [
            Expanded(
              child: OutlinedButton.icon(onPressed: () => callNumber('7711'), icon: const Icon(Icons.support_agent, size: 18), label: const Text('7711')),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: OutlinedButton.icon(
                style: OutlinedButton.styleFrom(foregroundColor: AlenColors.danger),
                onPressed: () => callNumber('991'),
                icon: const Icon(Icons.local_police_outlined, size: 18),
                label: const Text('991'),
              ),
            ),
          ]),
        ]),
      ),
    );
  }
}

/// Press-and-hold (2 s) so it is never triggered by accident in a pocket.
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
          width: 210,
          height: 210,
          child: Stack(alignment: Alignment.center, children: [
            Container(
              width: 210,
              height: 210,
              decoration: BoxDecoration(shape: BoxShape.circle, color: AlenColors.danger.withValues(alpha: 0.10 + 0.15 * _c.value)),
            ),
            SizedBox(
              width: 196,
              height: 196,
              child: CircularProgressIndicator(value: _c.value, strokeWidth: 8, color: AlenColors.danger, backgroundColor: AlenColors.dangerSoft),
            ),
            Container(
              width: 168,
              height: 168,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: const LinearGradient(colors: [AlenColors.coral, AlenColors.danger], begin: Alignment.topLeft, end: Alignment.bottomRight),
                boxShadow: [BoxShadow(color: AlenColors.danger.withValues(alpha: 0.35), blurRadius: 24, offset: const Offset(0, 8))],
              ),
              alignment: Alignment.center,
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Text('SOS', style: TextStyle(color: Colors.white, fontSize: 40, fontWeight: FontWeight.w900, letterSpacing: 2)),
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
