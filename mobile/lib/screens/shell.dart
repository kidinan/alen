import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../i18n.dart';
import '../services/guardian_presence.dart';
import '../services/notifications.dart';
import '../state.dart';
import '../theme.dart';
import 'contacts_screen.dart';
import 'fake_call_screen.dart';
import 'guardian_screen.dart';
import 'home_screen.dart';
import 'map_screen.dart';
import 'notifications_screen.dart';
import 'scam_screen.dart';
import 'settings_screen.dart';
import 'sos_screen.dart';
import 'stories_screen.dart';
import 'trip_screen.dart';

/// Main frame after onboarding: one header (app name + notification bell + menu), a side drawer with
/// the tools, and three bottom tabs — Home, Contacts, Safety map. The bottom bar sits in the Scaffold's
/// bottomNavigationBar slot, so it never covers page content.
class AppShell extends StatefulWidget {
  const AppShell({super.key});
  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  int tab = 0;
  final _built = <int>{0}; // build tabs lazily (the map asks for location only when opened)

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final s = context.read<AppState>();
      s.refresh().then((_) {
        // an on-duty guardian keeps sharing her rough area while the app is open, on any screen
        if (s.guardianStatus == 'approved' && s.guardianAvailable && !GuardianPresence.running) GuardianPresence.start();
      });
      if (s.activeSosId != null) {
        Navigator.of(context).push(MaterialPageRoute(builder: (_) => SosScreen(resumeId: s.activeSosId)));
      }
    });
  }

  void _select(int i) => setState(() {
        tab = i;
        _built.add(i);
      });

  @override
  Widget build(BuildContext context) {
    final titles = [null, tr('tab_contacts'), tr('tab_map')];
    return PopScope(
      // Back on Contacts / Map returns to Home instead of closing the app.
      canPop: tab == 0,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _select(0);
      },
      child: Scaffold(
        appBar: AppBar(
          title: titles[tab] == null ? const BrandTitle() : Text(titles[tab]!),
          actions: const [NotificationBell(), SizedBox(width: 4)],
        ),
        drawer: const AppDrawer(),
        body: IndexedStack(index: tab, children: [
          HomeTab(onOpenTab: _select),
          _built.contains(1) ? const ContactsTab() : const SizedBox.shrink(),
          _built.contains(2) ? const MapScreen(embedded: true) : const SizedBox.shrink(),
        ]),
        bottomNavigationBar: NavigationBar(
          selectedIndex: tab,
          onDestinationSelected: _select,
          destinations: [
            NavigationDestination(icon: const Icon(Icons.home_outlined), selectedIcon: const Icon(Icons.home_rounded), label: tr('tab_home')),
            NavigationDestination(icon: const Icon(Icons.people_outline), selectedIcon: const Icon(Icons.people), label: tr('tab_contacts')),
            NavigationDestination(icon: const Icon(Icons.map_outlined), selectedIcon: const Icon(Icons.map), label: tr('tab_map')),
          ],
        ),
      ),
    );
  }
}

/// "ALEN · አለን" with the logo mark, used in the home header and the drawer.
class BrandTitle extends StatelessWidget {
  final bool large;
  const BrandTitle({super.key, this.large = false});
  @override
  Widget build(BuildContext context) {
    final size = large ? 52.0 : 34.0;
    return Row(mainAxisSize: MainAxisSize.min, children: [
      Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [AlenColors.plumSoft, AlenColors.plum], begin: Alignment.topLeft, end: Alignment.bottomRight),
          borderRadius: BorderRadius.circular(size * 0.32),
        ),
        alignment: Alignment.center,
        child: Text('አ', style: TextStyle(fontSize: size * 0.52, color: Colors.white, fontWeight: FontWeight.w700)),
      ),
      const SizedBox(width: 10),
      Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Text('ALEN · አለን', style: TextStyle(fontSize: large ? 22 : 19, fontWeight: FontWeight.w800, color: AlenColors.plumDark, height: 1.1)),
        Text(tr('tagline'), style: TextStyle(fontSize: large ? 13 : 11.5, fontStyle: FontStyle.italic, color: AlenColors.plumSoft)),
      ]),
    ]);
  }
}

/// Bell with an unread badge; opens the in-app notification list.
class NotificationBell extends StatelessWidget {
  const NotificationBell({super.key});
  @override
  Widget build(BuildContext context) => ValueListenableBuilder<int>(
        valueListenable: Notifications.unread,
        builder: (context, n, _) => IconButton(
          tooltip: tr('notifications_title'),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
          icon: Badge(
            isLabelVisible: n > 0,
            backgroundColor: AlenColors.coral,
            label: Text(n > 9 ? '9+' : '$n'),
            child: const Icon(Icons.notifications_none_rounded, size: 28),
          ),
        ),
      );
}

class AppDrawer extends StatelessWidget {
  const AppDrawer({super.key});

  void _open(BuildContext context, Widget screen) {
    final nav = Navigator.of(context);
    nav.pop(); // close the drawer first
    nav.push(MaterialPageRoute(builder: (_) => screen));
  }

  @override
  Widget build(BuildContext context) {
    final s = context.watch<AppState>();
    return Drawer(
      child: SafeArea(
        child: ListView(padding: const EdgeInsets.fromLTRB(12, 8, 12, 16), children: [
          Padding(padding: const EdgeInsets.fromLTRB(8, 12, 8, 4), child: const BrandTitle(large: true)),
          if (s.displayName != null)
            Padding(
              padding: const EdgeInsets.fromLTRB(10, 6, 8, 0),
              child: Text(tr('home_hello', {'name': s.displayName}), style: const TextStyle(color: AlenColors.muted)),
            ),
          const SizedBox(height: 8),
          _Section(tr('drawer_before')),
          _Item(icon: Icons.work_outline, color: AlenColors.coral, title: tr('feature_scam'), subtitle: tr('sub_scam'), onTap: () => _open(context, const ScamScreen())),
          _Section(tr('drawer_during')),
          _Item(
            icon: Icons.local_taxi_outlined,
            color: AlenColors.plum,
            title: tr('feature_trip'),
            subtitle: s.activeTrip != null ? tr('active_trip_banner', {'time': _clock(s.activeTrip!.dueAt)}) : tr('sub_trip'),
            onTap: () => _open(context, const TripScreen()),
          ),
          _Item(icon: Icons.phone_in_talk_outlined, color: AlenColors.plumSoft, title: tr('feature_fake_call'), subtitle: tr('sub_fake_call'), onTap: () => _open(context, const FakeCallScreen())),
          _Section(tr('drawer_learn')),
          _Item(icon: Icons.auto_stories_outlined, color: AlenColors.coral, title: tr('feature_stories'), subtitle: tr('sub_stories'), onTap: () => _open(context, const StoriesScreen())),
          _Item(
            icon: Icons.volunteer_activism_outlined,
            color: AlenColors.sage,
            title: tr('guardian_drawer_title'),
            subtitle: tr('guardian_drawer_sub'),
            onTap: () => _open(context, const GuardianScreen()),
          ),
          _Section(tr('drawer_more')),
          _Item(icon: Icons.settings_outlined, color: AlenColors.plumDark, title: tr('feature_settings'), subtitle: tr('sub_settings'), onTap: () => _open(context, const SettingsScreen())),
          _Item(
            icon: Icons.close_rounded,
            color: AlenColors.danger,
            title: tr('quick_exit'),
            subtitle: tr('quick_exit_sub'),
            onTap: () {
              Navigator.of(context).popUntil((r) => r.isFirst);
              SystemNavigator.pop();
            },
          ),
        ]),
      ),
    );
  }

  static String _clock(DateTime d) => '${d.hour.toString().padLeft(2, '0')}:${d.minute.toString().padLeft(2, '0')}';
}

class _Section extends StatelessWidget {
  final String text;
  const _Section(this.text);
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(10, 18, 8, 6),
        child: Text(text, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AlenColors.plumSoft, letterSpacing: 0.3)),
      );
}

class _Item extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  const _Item({required this.icon, required this.color, required this.title, required this.subtitle, required this.onTap});
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Material(
          color: Colors.white,
          borderRadius: BorderRadius.circular(18),
          child: ListTile(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
            leading: CircleAvatar(backgroundColor: color.withValues(alpha: 0.13), child: Icon(icon, color: color)),
            title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700, color: AlenColors.ink)),
            subtitle: Text(subtitle, style: const TextStyle(fontSize: 12.5, color: AlenColors.muted)),
            onTap: onTap,
          ),
        ),
      );
}
