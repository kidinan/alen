import 'dart:async';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../services/location.dart';
import '../services/notifications.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'contacts_screen.dart';
import 'sos_screen.dart';

const _vehicles = ['taxi', 'bajaj', 'minibus', 'bus', 'ride_hail', 'other'];
const _minuteChoices = [10, 15, 20, 30, 45, 60, 90];

class TripScreen extends StatefulWidget {
  const TripScreen({super.key});
  @override
  State<TripScreen> createState() => _TripScreenState();
}

class _TripScreenState extends State<TripScreen> {
  final plateCtrl = TextEditingController();
  final destCtrl = TextEditingController();
  String vehicle = 'taxi';
  int minutes = 20;
  bool busy = false;
  Timer? _tick;
  Timer? _locationTimer;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
    WidgetsBinding.instance.addPostFrameCallback((_) => _syncTrip());
    _poll = Timer.periodic(const Duration(seconds: 20), (_) => _syncTrip());
  }

  @override
  void dispose() {
    _tick?.cancel();
    _locationTimer?.cancel();
    _poll?.cancel();
    super.dispose();
  }

  int get _intervalSec => (context.read<AppState>().meta['tripPromptIntervalSec'] as num?)?.toInt() ?? 180;

  Future<void> _syncTrip() async {
    final state = context.read<AppState>();
    try {
      final res = await api.get('/api/trips');
      state.setTrip(res['trip']);
      if (state.activeTrip != null) {
        _ensureLocationLoop();
      } else {
        _locationTimer?.cancel();
      }
    } catch (_) {}
  }

  void _ensureLocationLoop() {
    if (_locationTimer != null) return;
    _sendLocation();
    _locationTimer = Timer.periodic(const Duration(seconds: 60), (_) => _sendLocation());
  }

  Future<void> _sendLocation() async {
    final trip = context.read<AppState>().activeTrip;
    if (trip == null) return;
    final pos = await LocationService.current(precise: false);
    if (pos == null) return;
    try {
      await api.post('/api/trips/${trip.id}/location', LocationService.toJson(pos));
    } catch (_) {}
  }

  Future<void> _start() async {
    final state = context.read<AppState>();
    if (state.contacts.isEmpty) {
      toast(context, tr('trip_need_contact'));
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ContactsScreen()));
      return;
    }
    if (plateCtrl.text.trim().length < 2) return;
    setState(() => busy = true);
    try {
      final pos = await LocationService.current(precise: false);
      final res = await api.post('/api/trips', {
        'plate': plateCtrl.text.trim(),
        'vehicleType': vehicle,
        if (destCtrl.text.trim().isNotEmpty) 'destination': destCtrl.text.trim(),
        'minutes': minutes,
        if (pos != null) 'location': LocationService.toJson(pos),
      });
      state.setTrip(res['trip']);
      await Notifications.scheduleTripPrompts(state.activeTrip!.dueAt, intervalSec: _intervalSec);
      _ensureLocationLoop();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _extend(int mins) async {
    final state = context.read<AppState>();
    final trip = state.activeTrip!;
    try {
      final res = await api.post('/api/trips/${trip.id}/extend', {'minutes': mins});
      state.setTrip(res['trip']);
      await Notifications.scheduleTripPrompts(state.activeTrip!.dueAt, intervalSec: _intervalSec);
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  /// Arrived / cancel. With a safety PIN set, asks for it. The duress PIN looks exactly like success.
  Future<void> _close(String action) async {
    final state = context.read<AppState>();
    final trip = state.activeTrip!;
    String? pin;
    if (state.hasSafetyPin) {
      pin = await askPin(context);
      if (pin == null || pin.isEmpty) return;
    }
    try {
      await api.post('/api/trips/${trip.id}/$action', {'pin': ?pin});
      await Notifications.cancelTripPrompts();
      _locationTimer?.cancel();
      _locationTimer = null;
      state.setTrip(null);
      if (mounted && action == 'arrived') toast(context, tr('trip_done'));
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.code == 'wrong_pin' || e.code == 'pin_required') {
        toast(context, tr('pin_wrong'));
      } else if (e.code == 'trip_not_active') {
        state.setTrip(null);
        toast(context, tr('trip_alerted'));
      } else {
        toast(context, errorText(e));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final trip = context.watch<AppState>().activeTrip;
    return Scaffold(
      appBar: AppBar(title: Text(tr('trip_title')), actions: const [QuickExitButton()]),
      body: trip == null ? _form() : _active(trip),
    );
  }

  Widget _form() => ListView(padding: const EdgeInsets.all(16), children: [
        InfoBanner(tr('trip_intro'), icon: Icons.local_taxi_outlined),
        const SizedBox(height: 20),
        Text(tr('trip_vehicle'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final v in _vehicles)
            ChoiceChip(
              label: Text(tr('veh_$v')),
              selected: vehicle == v,
              onSelected: (_) => setState(() => vehicle = v),
              labelStyle: TextStyle(color: vehicle == v ? Colors.white : AlenColors.plumDark),
            ),
        ]),
        const SizedBox(height: 16),
        TextField(
          controller: plateCtrl,
          textCapitalization: TextCapitalization.characters,
          decoration: InputDecoration(labelText: tr('trip_plate'), hintText: '3-A12345', prefixIcon: const Icon(Icons.pin_outlined)),
        ),
        const SizedBox(height: 12),
        TextField(controller: destCtrl, decoration: InputDecoration(labelText: tr('trip_destination'), prefixIcon: const Icon(Icons.place_outlined))),
        const SizedBox(height: 16),
        Text(tr('trip_arrive_in'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final m in _minuteChoices)
            ChoiceChip(
              label: Text(tr('minutes_short', {'n': m})),
              selected: minutes == m,
              onSelected: (_) => setState(() => minutes = m),
              labelStyle: TextStyle(color: minutes == m ? Colors.white : AlenColors.plumDark),
            ),
        ]),
        const SizedBox(height: 28),
        FilledButton.icon(
          onPressed: busy ? null : _start,
          icon: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.play_arrow_rounded),
          label: Text(tr('trip_start')),
        ),
      ]);

  Widget _active(Trip trip) {
    final left = trip.dueAt.difference(DateTime.now());
    final overdue = left.isNegative;
    return ListView(padding: const EdgeInsets.all(16), children: [
      SectionCard(
        color: overdue ? AlenColors.coralSoft : Colors.white,
        child: Column(children: [
          Icon(overdue ? Icons.notifications_active : Icons.local_taxi, size: 40, color: overdue ? AlenColors.coral : AlenColors.plum),
          const SizedBox(height: 8),
          Text('${tr('veh_${trip.vehicleType}')} · ${trip.plate}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
          if (trip.destination != null) Text(trip.destination!, style: const TextStyle(color: AlenColors.muted)),
          const SizedBox(height: 16),
          Text(overdue ? tr('trip_overdue') : fmtDuration(left),
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: overdue ? 20 : 48, fontWeight: FontWeight.w800, color: overdue ? AlenColors.coral : AlenColors.plumDark)),
          const SizedBox(height: 4),
          Text(tr('trip_due', {'time': fmtClock(trip.dueAt)}), style: const TextStyle(color: AlenColors.muted)),
          if (trip.promptsSent > 0)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: Text(tr('trip_prompt_n', {'n': trip.promptsSent, 'max': trip.maxPrompts}),
                  style: const TextStyle(color: AlenColors.danger, fontWeight: FontWeight.w700)),
            ),
        ]),
      ),
      const SizedBox(height: 20),
      FilledButton.icon(
        style: FilledButton.styleFrom(backgroundColor: AlenColors.sage, minimumSize: const Size.fromHeight(60)),
        onPressed: () => _close('arrived'),
        icon: const Icon(Icons.check_circle_outline),
        label: Text(tr('trip_arrived'), style: const TextStyle(fontSize: 18)),
      ),
      const SizedBox(height: 16),
      Text(tr('trip_extend'), style: const TextStyle(fontWeight: FontWeight.w700)),
      const SizedBox(height: 8),
      Row(children: [
        for (final m in [10, 20, 30])
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 4),
              child: OutlinedButton(onPressed: () => _extend(m), child: Text('+${tr('minutes_short', {'n': m})}')),
            ),
          ),
      ]),
      const SizedBox(height: 20),
      FilledButton.icon(
        style: FilledButton.styleFrom(backgroundColor: AlenColors.danger),
        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => SosScreen(tripId: trip.id))),
        icon: const Icon(Icons.sos),
        label: Text(tr('trip_in_danger')),
      ),
      const SizedBox(height: 8),
      TextButton(onPressed: () => _close('cancel'), child: Text(tr('trip_cancel'))),
    ]);
  }
}
