import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';
import '../api.dart';
import '../i18n.dart';
import '../services/guardian_presence.dart';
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
  final nameCtrl = TextEditingController();
  final phoneCtrl = TextEditingController();
  final areaCtrl = TextEditingController();
  final orgCtrl = TextEditingController();
  final refNameCtrl = TextEditingController();
  final refPhoneCtrl = TextEditingController();
  bool agreeConduct = false, agreePrivacy = false, agreeVerification = false;
  bool busy = false;
  List<Map<String, dynamic>> alerts = [];
  Timer? _poll;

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
        if (state.guardianAvailable && !GuardianPresence.running) GuardianPresence.start();
      }
    });
  }

  @override
  void dispose() {
    _poll?.cancel();
    for (final c in [noteCtrl, nameCtrl, phoneCtrl, areaCtrl, orgCtrl, refNameCtrl, refPhoneCtrl]) {
      c.dispose();
    }
    super.dispose();
  }

  static final _phoneRe = RegExp(r'^(\+?251|0)?[79]\d{8}$');
  bool _phoneOk(String v) => _phoneRe.hasMatch(v.replaceAll(RegExp(r'[\s-]'), ''));

  Future<void> _request() async {
    final problem = nameCtrl.text.trim().length < 3
        ? tr('guardian_err_name')
        : !_phoneOk(phoneCtrl.text)
            ? tr('guardian_err_phone')
            : areaCtrl.text.trim().length < 2
                ? tr('guardian_err_area')
                : refNameCtrl.text.trim().length < 3 || !_phoneOk(refPhoneCtrl.text)
                    ? tr('guardian_err_ref')
                    : noteCtrl.text.trim().length < 10
                        ? tr('guardian_note_short')
                        : !(agreeConduct && agreePrivacy && agreeVerification)
                            ? tr('guardian_err_agree')
                            : null;
    if (problem != null) {
      toast(context, problem);
      return;
    }
    setState(() => busy = true);
    try {
      await api.post('/api/me/guardian', {
        'fullName': nameCtrl.text.trim(),
        'phone': phoneCtrl.text.trim(),
        'area': areaCtrl.text.trim(),
        'organisation': orgCtrl.text.trim(),
        'referenceName': refNameCtrl.text.trim(),
        'referencePhone': refPhoneCtrl.text.trim(),
        'note': noteCtrl.text.trim(),
        'agreeConduct': true,
        'agreePrivacy': true,
        'agreeVerification': true,
      });
      if (mounted) await context.read<AppState>().reloadProfile();
    } on ApiException catch (e) {
      if (mounted) toast(context, e.code == 'reference_must_be_someone_else' ? tr('guardian_err_ref_self') : errorText(e));
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _toggle(bool on) async {
    if (on) {
      final ok = await GuardianPresence.start();
      if (!ok && mounted) toast(context, tr('sos_no_location'));
    } else {
      await GuardianPresence.stop();
    }
    if (mounted) await context.read<AppState>().reloadProfile();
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
      appBar: AppBar(title: Text(tr('guardian_title'))),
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

  Widget _field(TextEditingController c, String label, {IconData? icon, TextInputType? type, int lines = 1, int? max}) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(
          controller: c,
          keyboardType: type,
          minLines: lines,
          maxLines: lines == 1 ? 1 : lines + 3,
          maxLength: max,
          decoration: InputDecoration(labelText: label, prefixIcon: icon == null ? null : Icon(icon), alignLabelWithHint: lines > 1),
        ),
      );

  Widget _agree(bool value, String text, ValueChanged<bool> onChanged) => CheckboxListTile(
        value: value,
        onChanged: (v) => setState(() => onChanged(v ?? false)),
        controlAffinity: ListTileControlAffinity.leading,
        contentPadding: EdgeInsets.zero,
        dense: true,
        title: Text(text, style: const TextStyle(fontSize: 14, color: AlenColors.ink)),
      );

  List<Widget> _requestForm() => [
        InfoBanner(tr('guardian_verify_intro'), icon: Icons.verified_user_outlined),
        const SizedBox(height: 16),
        _field(nameCtrl, tr('guardian_full_name'), icon: Icons.badge_outlined),
        _field(phoneCtrl, tr('guardian_phone'), icon: Icons.phone_outlined, type: TextInputType.phone),
        _field(areaCtrl, tr('guardian_area'), icon: Icons.place_outlined),
        _field(orgCtrl, tr('guardian_org'), icon: Icons.groups_outlined),
        Text(tr('guardian_ref_title'), style: const TextStyle(fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
        const SizedBox(height: 8),
        _field(refNameCtrl, tr('guardian_ref_name'), icon: Icons.person_outline),
        _field(refPhoneCtrl, tr('guardian_ref_phone'), icon: Icons.phone_outlined, type: TextInputType.phone),
        _field(noteCtrl, tr('guardian_why'), lines: 3, max: 500),
        _agree(agreeConduct, tr('guardian_agree_conduct'), (v) => agreeConduct = v),
        _agree(agreePrivacy, tr('guardian_agree_privacy'), (v) => agreePrivacy = v),
        _agree(agreeVerification, tr('guardian_agree_verify'), (v) => agreeVerification = v),
        const SizedBox(height: 12),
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
