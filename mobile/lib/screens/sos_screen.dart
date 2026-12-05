import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../services/location.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

/// 5-second cancel window → SOS active: location every 10 s, responder count every 5 s.
class SosScreen extends StatefulWidget {
  final String? resumeId;
  final String? tripId;
  const SosScreen({super.key, this.resumeId, this.tripId});
  @override
  State<SosScreen> createState() => _SosScreenState();
}

class _SosScreenState extends State<SosScreen> {
  int countdown = 5;
  String? sosId;
  int contactsAlerted = 0;
  int guardiansNotified = 0;
  int guardiansComing = 0;
  String? error;
  Timer? _countdownTimer;
  Timer? _locationTimer;
  Timer? _pollTimer;

  @override
  void initState() {
    super.initState();
    if (widget.resumeId != null) {
      sosId = widget.resumeId;
      countdown = 0;
      _startLoops();
    } else {
      HapticFeedback.heavyImpact();
      _countdownTimer = Timer.periodic(const Duration(seconds: 1), (t) {
        if (countdown <= 1) {
          t.cancel();
          _send();
        } else {
          setState(() => countdown--);
          HapticFeedback.mediumImpact();
        }
      });
    }
  }

  @override
  void dispose() {
    _countdownTimer?.cancel();
    _locationTimer?.cancel();
    _pollTimer?.cancel();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      countdown = 0;
      error = null;
    });
    final pos = await LocationService.current();
    if (pos == null) {
      setState(() => error = tr('sos_no_location'));
      return;
    }
    try {
      final res = await api.post('/api/sos', {'location': LocationService.toJson(pos), if (widget.tripId != null) 'tripId': widget.tripId});
      sosId = res['id'];
      contactsAlerted = res['contactsAlerted'] ?? 0;
      guardiansNotified = res['guardiansNotified'] ?? 0;
      if (mounted) await context.read<AppState>().setActiveSos(sosId);
      _startLoops();
      setState(() {});
    } catch (e) {
      setState(() => error = errorText(e));
    }
  }

  void _startLoops() {
    _locationTimer = Timer.periodic(const Duration(seconds: 10), (_) async {
      final pos = await LocationService.current();
      if (pos != null && sosId != null) {
        try {
          await api.post('/api/sos/$sosId/location', LocationService.toJson(pos));
        } catch (_) {}
      }
    });
    _poll();
    _pollTimer = Timer.periodic(const Duration(seconds: 5), (_) => _poll());
  }

  Future<void> _poll() async {
    if (sosId == null) return;
    try {
      final res = await api.get('/api/sos/$sosId');
      final r = res['responders'] as Map;
      if (res['status'] != 'active') {
        await _finish();
        return;
      }
      setState(() {
        guardiansComing = (r['accepted'] ?? 0) + (r['arrived'] ?? 0);
        guardiansNotified = (r['notified'] ?? 0) + guardiansComing + (r['declined'] ?? 0);
      });
    } catch (_) {}
  }

  /// Safety PIN ends it. The server treats the duress PIN as "ok" too (so the screen closes normally)
  /// while it keeps the SOS active and warns her contacts.
  Future<void> _end() async {
    final state = context.read<AppState>();
    String? pin;
    if (state.hasSafetyPin) {
      pin = await askPin(context);
      if (pin == null || pin.isEmpty) return;
    }
    try {
      if (sosId != null) await api.post('/api/sos/$sosId/end', {'status': 'resolved', 'pin': ?pin});
    } on ApiException catch (e) {
      if (e.code == 'wrong_pin' || e.code == 'pin_required') {
        if (mounted) toast(context, tr('pin_wrong'));
        return;
      }
    } catch (_) {}
    await _finish();
  }

  Future<void> _finish() async {
    _locationTimer?.cancel();
    _pollTimer?.cancel();
    if (!mounted) return;
    await context.read<AppState>().setActiveSos(null);
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final sending = countdown > 0;
    return PopScope(
      canPop: sending || sosId == null,
      child: Scaffold(
        backgroundColor: sending ? AlenColors.coralSoft : AlenColors.dangerSoft,
        appBar: AppBar(backgroundColor: Colors.transparent, automaticallyImplyLeading: false, actions: const [QuickExitButton()]),
        body: SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: sending ? _countdownView() : _activeView(),
          ),
        ),
      ),
    );
  }

  Widget _countdownView() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Spacer(),
        Text('$countdown', textAlign: TextAlign.center, style: const TextStyle(fontSize: 120, fontWeight: FontWeight.w900, color: AlenColors.danger)),
        Text(tr('sos_sending_in', {'n': countdown}), textAlign: TextAlign.center, style: const TextStyle(fontSize: 18, color: AlenColors.ink)),
        const Spacer(),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: AlenColors.sage, minimumSize: const Size.fromHeight(64)),
          onPressed: () {
            _countdownTimer?.cancel();
            Navigator.of(context).pop();
          },
          child: Text(tr('sos_cancel'), style: const TextStyle(fontSize: 18)),
        ),
      ]);

  Widget _activeView() => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        const Icon(Icons.sos_rounded, size: 72, color: AlenColors.danger),
        const SizedBox(height: 8),
        Text(tr('sos_active'), textAlign: TextAlign.center, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, color: AlenColors.danger)),
        const SizedBox(height: 4),
        Text(tr('sos_sharing_location'), textAlign: TextAlign.center, style: const TextStyle(color: AlenColors.muted)),
        const SizedBox(height: 24),
        if (error != null) ...[
          InfoBanner(error!, icon: Icons.error_outline, color: AlenColors.danger, background: Colors.white),
          const SizedBox(height: 8),
          OutlinedButton(onPressed: _send, child: Text(tr('retry'))),
        ] else if (sosId == null)
          const Center(child: CircularProgressIndicator())
        else ...[
          _row(Icons.people, tr('sos_contacts_alerted', {'n': contactsAlerted})),
          _row(Icons.volunteer_activism, tr('sos_guardians_notified', {'n': guardiansNotified})),
          if (guardiansComing > 0) _row(Icons.directions_walk, tr('sos_guardian_coming', {'n': guardiansComing}), strong: true),
        ],
        const Spacer(),
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: AlenColors.danger, minimumSize: const Size.fromHeight(60)),
          onPressed: () => callNumber('991'),
          icon: const Icon(Icons.local_police),
          label: Text(tr('sos_call_police'), style: const TextStyle(fontSize: 18)),
        ),
        const SizedBox(height: 12),
        OutlinedButton(onPressed: _end, child: Text(tr('sos_end_safe'))),
      ]);

  Widget _row(IconData icon, String text, {bool strong = false}) => Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: SectionCard(
          color: strong ? AlenColors.sageSoft : Colors.white,
          child: Row(children: [
            Icon(icon, color: strong ? AlenColors.sage : AlenColors.plum),
            const SizedBox(width: 12),
            Expanded(child: Text(text, style: TextStyle(fontSize: 16, fontWeight: strong ? FontWeight.w700 : FontWeight.w500))),
          ]),
        ),
      );
}
