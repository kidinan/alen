import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import '../services/app_lock.dart';
import 'contacts_screen.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});
  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  late final nameCtrl = TextEditingController(text: context.read<AppState>().displayName ?? '');
  final urlCtrl = TextEditingController(text: api.baseUrl);
  bool privacyOn = true;
  bool lockOn = AppLock.enabled;

  @override
  void initState() {
    super.initState();
    PrivacyScreen.isOn.then((v) => mounted ? setState(() => privacyOn = v) : null);
  }

  Future<void> _togglePrivacy(bool on) async {
    await PrivacyScreen.set(on);
    setState(() => privacyOn = on);
  }

  Future<void> _toggleLock(bool on) async {
    if (!on) {
      await AppLock.disable();
      setState(() => lockOn = false);
      return;
    }
    final first = await askPin(context, title: tr('lock_new'));
    if (first == null || !mounted) return;
    if (!RegExp(r'^\d{4,8}$').hasMatch(first)) {
      toast(context, tr('pin_format'));
      return;
    }
    final again = await askPin(context, title: tr('lock_repeat'));
    if (!mounted) return;
    if (again != first) {
      toast(context, tr('lock_mismatch'));
      return;
    }
    await AppLock.setPin(first);
    setState(() => lockOn = true);
    if (mounted) toast(context, tr('lock_on_toast'));
  }

  Future<void> _saveName() async {
    try {
      await context.read<AppState>().setDisplayName(nameCtrl.text);
      if (mounted) toast(context, tr('saved'));
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _saveUrl() async {
    await api.setBaseUrl(urlCtrl.text);
    if (!mounted) return;
    await context.read<AppState>().refresh();
    if (mounted) toast(context, tr('saved'));
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<AppState>();
    return Scaffold(
      appBar: AppBar(title: Text(tr('settings_title'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Text(tr('language'), style: const TextStyle(fontWeight: FontWeight.w700)),
        const SizedBox(height: 8),
        SegmentedButton<String>(
          segments: [for (final e in languages.entries) ButtonSegment(value: e.key, label: Text(e.value))],
          selected: {state.lang},
          onSelectionChanged: (s) => state.setLang(s.first),
        ),
        const SizedBox(height: 24),
        TextField(
          controller: nameCtrl,
          maxLength: 60,
          decoration: InputDecoration(
            labelText: tr('settings_name'),
            suffixIcon: IconButton(icon: const Icon(Icons.check), onPressed: _saveName),
          ),
          onSubmitted: (_) => _saveName(),
        ),
        const SizedBox(height: 12),
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: const Icon(Icons.people_outline, color: AlenColors.plum),
          title: Text(tr('contacts_title')),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const ContactsScreen())),
        ),
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: const Icon(Icons.pin_outlined, color: AlenColors.plum),
          title: Text(tr('pins_title')),
          subtitle: Text(state.hasSafetyPin ? (state.hasDuressPin ? '✓ ✓' : '✓') : tr('pins_not_set')),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const PinsScreen())),
        ),
        const Divider(height: 32),
        Text(tr('privacy_title'), style: const TextStyle(fontWeight: FontWeight.w700)),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: lockOn,
          onChanged: _toggleLock,
          title: Text(tr('lock_setting')),
          subtitle: Text(tr('lock_setting_sub'), style: const TextStyle(fontSize: 12.5)),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: privacyOn,
          onChanged: _togglePrivacy,
          title: Text(tr('privacy_screen')),
          subtitle: Text(tr('privacy_screen_sub'), style: const TextStyle(fontSize: 12.5)),
        ),
        const SizedBox(height: 8),
        InfoBanner(tr('settings_privacy'), icon: Icons.lock_outline),
        const SizedBox(height: 24),
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: Text(tr('settings_server'), style: const TextStyle(color: AlenColors.muted, fontSize: 14)),
          children: [
            TextField(
              controller: urlCtrl,
              keyboardType: TextInputType.url,
              decoration: InputDecoration(suffixIcon: IconButton(icon: const Icon(Icons.check), onPressed: _saveUrl)),
            ),
          ],
        ),
      ]),
    );
  }
}

class PinsScreen extends StatefulWidget {
  const PinsScreen({super.key});
  @override
  State<PinsScreen> createState() => _PinsScreenState();
}

class _PinsScreenState extends State<PinsScreen> {
  final currentCtrl = TextEditingController();
  final safetyCtrl = TextEditingController();
  final duressCtrl = TextEditingController();
  bool busy = false;

  Future<void> _save() async {
    final state = context.read<AppState>();
    final safety = safetyCtrl.text.trim();
    final duress = duressCtrl.text.trim();
    final valid = RegExp(r'^\d{4,8}$');
    if (safety.isNotEmpty && !valid.hasMatch(safety) || duress.isNotEmpty && !valid.hasMatch(duress)) {
      toast(context, tr('pin_format'));
      return;
    }
    if (duress.isNotEmpty && duress == safety) {
      toast(context, tr('pin_must_differ'));
      return;
    }
    setState(() => busy = true);
    try {
      await api.put('/api/me/pins', {
        if (state.hasSafetyPin) 'currentPin': currentCtrl.text.trim(),
        if (safety.isNotEmpty) 'safetyPin': safety,
        if (duress.isNotEmpty) 'duressPin': duress,
      });
      await state.reloadProfile();
      if (!mounted) return;
      toast(context, tr('pins_saved'));
      Navigator.of(context).pop();
    } on ApiException catch (e) {
      if (!mounted) return;
      toast(context, switch (e.code) {
        'wrong_pin' => tr('pin_wrong'),
        'duress_must_differ' => tr('pin_must_differ'),
        _ => errorText(e),
      });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Widget _pinField(TextEditingController c, String label) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextField(
          controller: c,
          obscureText: true,
          keyboardType: TextInputType.number,
          maxLength: 8,
          decoration: InputDecoration(labelText: label, counterText: ''),
        ),
      );

  @override
  Widget build(BuildContext context) {
    final has = context.watch<AppState>().hasSafetyPin;
    return Scaffold(
      appBar: AppBar(title: Text(tr('pins_title'))),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoBanner(tr('pins_body'), icon: Icons.shield_outlined),
        const SizedBox(height: 20),
        if (has) _pinField(currentCtrl, tr('pin_current')),
        _pinField(safetyCtrl, tr('pin_new_safety')),
        _pinField(duressCtrl, tr('pin_new_duress')),
        const SizedBox(height: 8),
        FilledButton(onPressed: busy ? null : _save, child: Text(tr('save'))),
      ]),
    );
  }
}
