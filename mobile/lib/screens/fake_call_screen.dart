import 'dart:async';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../i18n.dart';
import '../services/fake_call.dart';
import '../theme.dart';
import '../widgets.dart';

const _delays = [0, 10, 30, 60, 120, 300]; // seconds

/// Schedules a pretend incoming call. Nothing is dialled — it is only a screen she can "answer"
/// as an excuse to leave. Shown with guidance first: startling an attacker can raise the danger.
class FakeCallScreen extends StatefulWidget {
  const FakeCallScreen({super.key});
  @override
  State<FakeCallScreen> createState() => _FakeCallScreenState();
}

class _FakeCallScreenState extends State<FakeCallScreen> {
  final nameCtrl = TextEditingController();
  final numberCtrl = TextEditingController();
  int delay = 30;
  Timer? _tick;

  @override
  void initState() {
    super.initState();
    _load();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted) setState(() {});
    });
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    final prefs = await SharedPreferences.getInstance();
    nameCtrl.text = prefs.getString('fake_caller') ?? tr('fake_presets').split('|').first;
    numberCtrl.text = prefs.getString('fake_number') ?? FakeCall.randomNumber();
    if (!(prefs.getBool('fake_guide_seen') ?? false)) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _guide(first: true));
    }
  }

  Future<void> _guide({bool first = false}) async {
    await showDialog(
      context: context,
      barrierDismissible: !first,
      builder: (ctx) => AlertDialog(
        icon: const Icon(Icons.info_outline, color: AlenColors.plum, size: 36),
        title: Text(tr('fake_guide_title')),
        content: SingleChildScrollView(child: Text(tr('fake_guide_body'))),
        actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: Text(tr('fake_understand')))],
      ),
    );
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('fake_guide_seen', true);
  }

  Future<void> _schedule() async {
    final name = nameCtrl.text.trim().isEmpty ? tr('fake_presets').split('|').first : nameCtrl.text.trim();
    final prefs = await SharedPreferences.getInstance();
    final number = numberCtrl.text.trim();
    await prefs.setString('fake_caller', name);
    await prefs.setString('fake_number', number);
    if (delay == 0) {
      await FakeCall.ringNow(name, number);
    } else {
      FakeCall.schedule(name, number, Duration(seconds: delay));
      if (mounted) toast(context, tr('fake_scheduled', {'time': _label(delay)}));
    }
    setState(() {});
  }

  String _label(int s) => s == 0 ? tr('fake_now') : s < 60 ? '$s s' : tr('minutes_short', {'n': s ~/ 60});

  @override
  Widget build(BuildContext context) {
    final at = FakeCall.scheduledFor;
    final presets = tr('fake_presets').split('|');
    return Scaffold(
      appBar: AppBar(title: Text(tr('fake_title')), actions: [
        IconButton(icon: const Icon(Icons.help_outline), onPressed: _guide),
      ]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        if (at != null) ...[
          SectionCard(
            color: AlenColors.lavender,
            child: Column(children: [
              const Icon(Icons.phone_callback, size: 40, color: AlenColors.plum),
              const SizedBox(height: 8),
              Text(fmtDuration(at.difference(DateTime.now())),
                  style: const TextStyle(fontSize: 44, fontWeight: FontWeight.w800, color: AlenColors.plumDark)),
              Text(fmtClock(at), style: const TextStyle(color: AlenColors.muted)),
              const SizedBox(height: 12),
              OutlinedButton(onPressed: () => setState(FakeCall.cancel), child: Text(tr('fake_cancel_scheduled'))),
            ]),
          ),
          const SizedBox(height: 20),
        ],
        Text(tr('fake_caller'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, children: [
          for (final p in presets)
            ActionChip(label: Text(p), onPressed: () => setState(() => nameCtrl.text = p)),
        ]),
        const SizedBox(height: 8),
        TextField(controller: nameCtrl, decoration: const InputDecoration(prefixIcon: Icon(Icons.person_outline))),
        const SizedBox(height: 12),
        TextField(
          controller: numberCtrl,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(
            labelText: tr('fake_number'),
            helperText: tr('fake_number_hint'),
            prefixIcon: const Icon(Icons.dialpad),
            suffixIcon: IconButton(icon: const Icon(Icons.casino_outlined), onPressed: () => setState(() => numberCtrl.text = FakeCall.randomNumber())),
          ),
        ),
        const SizedBox(height: 20),
        Text(tr('fake_when'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final d in _delays)
            ChoiceChip(
              label: Text(_label(d)),
              selected: delay == d,
              labelStyle: TextStyle(color: delay == d ? Colors.white : AlenColors.plumDark),
              onSelected: (_) => setState(() => delay = d),
            ),
        ]),
        const SizedBox(height: 28),
        FilledButton.icon(onPressed: _schedule, icon: const Icon(Icons.phone_in_talk), label: Text(tr('fake_schedule'))),
      ]),
    );
  }
}

/// What she sees after "answering": a plain call screen with a running timer. No buttons do anything
/// except End (and End only closes the screen).
class InCallScreen extends StatefulWidget {
  final String caller;
  const InCallScreen({super.key, required this.caller});
  @override
  State<InCallScreen> createState() => _InCallScreenState();
}

class _InCallScreenState extends State<InCallScreen> {
  final _started = DateTime.now();
  Timer? _tick;
  bool muted = false;
  bool speaker = false;

  @override
  void initState() {
    super.initState();
    _tick = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
  }

  @override
  void dispose() {
    _tick?.cancel();
    super.dispose();
  }

  Future<void> _end() async {
    await FakeCall.endCurrent();
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final name = widget.caller.isEmpty ? tr('fake_presets').split('|').first : widget.caller;
    final number = FakeCall.number;
    // Looks like the phone's own dialer: neutral grey avatar with a person silhouette, name, "Mobile · number",
    // call timer, the usual button grid and a red end button. No app colours, no ALEN branding.
    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: const Color(0xFF1F2125),
        body: SafeArea(
          child: Column(children: [
            const SizedBox(height: 56),
            Container(
              width: 104,
              height: 104,
              decoration: const BoxDecoration(color: Color(0xFF5F6368), shape: BoxShape.circle),
              child: const Icon(Icons.person, size: 72, color: Color(0xFFDADCE0)),
            ),
            const SizedBox(height: 20),
            Text(name, style: const TextStyle(color: Colors.white, fontSize: 30, fontWeight: FontWeight.w400)),
            if (number.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text('${tr('call_mobile')}  $number', style: const TextStyle(color: Colors.white70, fontSize: 16, letterSpacing: 0.3)),
            ],
            const SizedBox(height: 10),
            Text(fmtDuration(DateTime.now().difference(_started)), style: const TextStyle(color: Colors.white70, fontSize: 17)),
            const Spacer(),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 24),
              child: Column(children: [
                Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                  _btn(Icons.fiber_manual_record_outlined, tr('call_record'), false, () {}),
                  _btn(Icons.pause, tr('call_hold'), false, () {}),
                  _btn(Icons.person_add_alt, tr('call_add'), false, () {}),
                ]),
                const SizedBox(height: 22),
                Row(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                  _btn(muted ? Icons.mic_off : Icons.mic_none, tr('call_mute'), muted, () => setState(() => muted = !muted)),
                  _btn(Icons.dialpad, tr('call_keypad'), false, () {}),
                  _btn(Icons.volume_up_outlined, tr('call_speaker'), speaker, () => setState(() => speaker = !speaker)),
                ]),
              ]),
            ),
            const SizedBox(height: 44),
            GestureDetector(
              onTap: _end,
              child: Container(
                width: 72,
                height: 72,
                decoration: const BoxDecoration(color: Color(0xFFE53935), shape: BoxShape.circle),
                child: const Icon(Icons.call_end, color: Colors.white, size: 34),
              ),
            ),
            const SizedBox(height: 48),
          ]),
        ),
      ),
    );
  }

  Widget _btn(IconData icon, String label, bool on, VoidCallback onTap) => Column(children: [
        InkWell(
          onTap: onTap,
          customBorder: const CircleBorder(),
          child: Container(
            width: 64,
            height: 64,
            decoration: BoxDecoration(color: on ? Colors.white : Colors.white12, shape: BoxShape.circle),
            child: Icon(icon, color: on ? const Color(0xFF1F2125) : Colors.white, size: 28),
          ),
        ),
        const SizedBox(height: 6),
        Text(label, style: const TextStyle(color: Colors.white70, fontSize: 13)),
      ]);
}
