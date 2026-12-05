import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api.dart';
import '../i18n.dart';
import '../services/location.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// Guardian = an admin-approved volunteer who gets nearby SOS alerts.
/// While "on duty" the app sends a ROUGH area (rounded server-side) every 10 minutes.
class GuardianScreen extends StatefulWidget {
  const GuardianScreen({super.key});
  @override
  State<GuardianScreen> createState() => _GuardianScreenState();
}

class _GuardianScreenState extends State<GuardianScreen> {
  final noteCtrl = TextEditingController();
  bool busy = false;
  List<Map<String, dynamic>> alerts = [];
  Timer? _poll;
  Timer? _presence;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      final state = context.read<AppState>();
      try {
        await state.reloadProfile();
      } catch (_) {}
      if (state.guardianStatus == 'approved') {
        _loadAlerts();
        _poll = Timer.periodic(const Duration(seconds: 10), (_) => _loadAlerts());
        if (state.guardianAvailable) _startPresence();
      }
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    _presence?.cancel();
    super.dispose();
  }

  Future<void> _request() async {
    if (noteCtrl.text.trim().length < 10) {
      toast(context, tr('guardian_note_short'));
      return;
    }
    setState(() => busy = true);
    try {
      await api.post('/api/me/guardian', {'note': noteCtrl.text.trim()});
      if (mounted) await context.read<AppState>().reloadProfile();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void _startPresence() {
    _presence?.cancel();
    _sendPresence(true);
    _presence = Timer.periodic(const Duration(minutes: 10), (_) => _sendPresence(true));
  }

  Future<void> _sendPresence(bool available) async {
    final pos = available ? await LocationService.current(precise: false) : null;
    if (available && pos == null) {
      if (mounted) toast(context, tr('sos_no_location'));
      return;
    }
    try {
      await api.put('/api/me/guardian', {'available': available, if (pos != null) 'location': LocationService.toJson(pos)});
      if (mounted) await context.read<AppState>().reloadProfile();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _toggle(bool on) async {
    if (on) {
      _startPresence();
    } else {
      _presence?.cancel();
      await _sendPresence(false);
    }
  }

  Future<void> _loadAlerts() async {
    try {
      final res = await api.get('/api/sos/guardian');
      if (mounted) setState(() => alerts = List<Map<String, dynamic>>.from(res['items']));
    } catch (_) {}
  }

  Future<void> _respond(String id, String status) async {
    try {
      await api.post('/api/sos/$id/respond', {'status': status});
      await _loadAlerts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  void _openMaps(Map<String, dynamic> a) =>
      launchUrl(Uri.parse('https://www.google.com/maps/search/?api=1&query=${a['lat']},${a['lng']}'), mode: LaunchMode.externalApplication);

  String _dist(num? m) => m == null ? '?' : m < 1000 ? '${(m / 10).round() * 10} m' : '${(m / 1000).toStringAsFixed(1)} km';

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(tr('guardian_title')), actions: const [QuickExitButton()]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoBanner(tr('guardian_intro'), icon: Icons.volunteer_activism_outlined),
        const SizedBox(height: 12),
        SectionCard(
          color: AlenColors.coralSoft,
          child: Text(tr('guardian_rules'), style: const TextStyle(fontWeight: FontWeight.w600, color: AlenColors.ink)),
        ),
        const SizedBox(height: 20),
        ...switch (state.guardianStatus) {
          'approved' => _approved(state),
          'pending' => [InfoBanner(tr('guardian_pending'), icon: Icons.hourglass_top)],
          'suspended' || 'rejected' => [InfoBanner(tr('guardian_rejected'), icon: Icons.block, color: AlenColors.muted)],
          _ => _requestForm(),
        },
      ]),
    );
  }

  List<Widget> _requestForm() => [
        TextField(controller: noteCtrl, minLines: 3, maxLines: 6, maxLength: 500, decoration: InputDecoration(labelText: tr('guardian_why'), alignLabelWithHint: true)),
        const SizedBox(height: 8),
        FilledButton(onPressed: busy ? null : _request, child: Text(tr('guardian_request'))),
      ];

  List<Widget> _approved(AppState state) => [
        SectionCard(
          padding: const EdgeInsets.fromLTRB(16, 4, 8, 4),
          child: SwitchListTile(
            contentPadding: EdgeInsets.zero,
            activeThumbColor: AlenColors.sage,
            title: Text(tr('guardian_on_duty'), style: const TextStyle(fontWeight: FontWeight.w700)),
            value: state.guardianAvailable,
            onChanged: _toggle,
          ),
        ),
        const SizedBox(height: 20),
        Text(tr('guardian_alerts'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
        const SizedBox(height: 8),
        if (alerts.isEmpty) Text(tr('guardian_no_alerts'), style: const TextStyle(color: AlenColors.muted)),
        for (final a in alerts)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: SectionCard(
              color: AlenColors.dangerSoft,
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Row(children: [
                  const Icon(Icons.sos, color: AlenColors.danger),
                  const SizedBox(width: 8),
                  Expanded(child: Text(tr('guardian_distance', {'d': _dist(a['distanceM'] as num?)}), style: const TextStyle(fontWeight: FontWeight.w700))),
                  Text(fmtClock(DateTime.parse(a['startedAt']).toLocal()), style: const TextStyle(color: AlenColors.muted)),
                ]),
                const SizedBox(height: 10),
                if (a['response'] == 'notified')
                  Row(children: [
                    Expanded(
                      child: FilledButton(
                        style: FilledButton.styleFrom(backgroundColor: AlenColors.sage),
                        onPressed: () => _respond(a['id'], 'accepted'),
                        child: Text(tr('guardian_accept')),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(child: OutlinedButton(onPressed: () => _respond(a['id'], 'declined'), child: Text(tr('guardian_decline')))),
                  ])
                else ...[
                  FilledButton.icon(onPressed: () => _openMaps(a), icon: const Icon(Icons.map_outlined), label: Text(tr('guardian_open_maps'))),
                  const SizedBox(height: 6),
                  Row(children: [
                    Expanded(
                      child: OutlinedButton.icon(onPressed: () => callNumber('991'), icon: const Icon(Icons.local_police), label: Text(tr('helpline_police'))),
                    ),
                    if (a['response'] == 'accepted') ...[
                      const SizedBox(width: 8),
                      Expanded(child: OutlinedButton(onPressed: () => _respond(a['id'], 'arrived'), child: Text(tr('guardian_arrived')))),
                    ],
                  ]),
                ],
              ]),
            ),
          ),
      ];
}
