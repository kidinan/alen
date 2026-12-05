import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';
import 'trip_screen.dart';

class ScamScreen extends StatefulWidget {
  const ScamScreen({super.key});
  @override
  State<ScamScreen> createState() => _ScamScreenState();
}

class _ScamScreenState extends State<ScamScreen> {
  final textCtrl = TextEditingController();
  XFile? image;
  bool busy = false;
  Map<String, dynamic>? result;

  Future<void> _paste() async {
    final data = await Clipboard.getData(Clipboard.kTextPlain);
    if (data?.text != null) setState(() => textCtrl.text = data!.text!);
  }

  Future<void> _pick() async {
    final f = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1600, imageQuality: 80);
    if (f != null) setState(() => image = f);
  }

  Future<void> _check() async {
    if (textCtrl.text.trim().isEmpty && image == null) return;
    FocusScope.of(context).unfocus();
    final lang = context.read<AppState>().lang;
    setState(() {
      busy = true;
      result = null;
    });
    try {
      Map<String, dynamic>? img;
      if (image != null) {
        final bytes = await image!.readAsBytes();
        final name = image!.name.toLowerCase();
        img = {'mimeType': name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg', 'data': base64Encode(bytes)};
      }
      final res = await api.post('/api/scam-check', {
        if (textCtrl.text.trim().isNotEmpty) 'text': textCtrl.text.trim(),
        'image': ?img,
        'locale': lang,
      });
      setState(() => result = Map<String, dynamic>.from(res));
    } on ApiException catch (e) {
      if (mounted) toast(context, e.code == 'image_needs_ai' ? tr('scam_image_needs_ai') : errorText(e));
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('scam_title')), actions: const [QuickExitButton()]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoBanner(tr('scam_intro'), icon: Icons.work_outline),
        const SizedBox(height: 16),
        TextField(controller: textCtrl, minLines: 5, maxLines: 12, maxLength: 8000, decoration: InputDecoration(hintText: tr('scam_hint'))),
        Row(children: [
          TextButton.icon(onPressed: _paste, icon: const Icon(Icons.content_paste), label: Text(tr('scam_paste'))),
          TextButton.icon(onPressed: _pick, icon: const Icon(Icons.image_outlined), label: Text(tr('scam_screenshot'))),
        ]),
        if (image != null)
          Chip(
            avatar: const Icon(Icons.image, color: AlenColors.plum),
            label: Text(image!.name, overflow: TextOverflow.ellipsis),
            onDeleted: () => setState(() => image = null),
          ),
        const SizedBox(height: 8),
        FilledButton.icon(
          onPressed: busy ? null : _check,
          icon: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.search),
          label: Text(tr('scam_check')),
        ),
        if (result != null) ...[const SizedBox(height: 20), _result(result!)],
      ]),
    );
  }

  Widget _result(Map<String, dynamic> r) {
    final risk = r['risk'] as String;
    final (color, bg, icon) = switch (risk) {
      'high' => (AlenColors.danger, AlenColors.dangerSoft, Icons.gpp_bad_outlined),
      'caution' => (AlenColors.coral, AlenColors.coralSoft, Icons.warning_amber_rounded),
      _ => (AlenColors.sage, AlenColors.sageSoft, Icons.verified_outlined),
    };
    final flags = List<Map<String, dynamic>>.from(r['flags'] ?? []);
    final agency = r['agency'] as Map<String, dynamic>?;
    final steps = List<String>.from(r['safeSteps'] ?? []);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      SectionCard(
        color: bg,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(icon, color: color, size: 32),
            const SizedBox(width: 10),
            Expanded(child: Text(tr('risk_$risk'), style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: color))),
          ]),
          if (r['summary'] != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(r['summary'])),
          if (risk == 'low') Padding(padding: const EdgeInsets.only(top: 8), child: Text(tr('risk_low_note'))),
          if (r['mode'] == 'rules')
            Padding(padding: const EdgeInsets.only(top: 8), child: Text(tr('scam_basic_mode'), style: const TextStyle(fontSize: 12, color: AlenColors.muted))),
        ]),
      ),
      if (agency != null) ...[
        const SizedBox(height: 10),
        InfoBanner(
          agency['status'] == 'licensed' ? tr('scam_agency_licensed', {'name': agency['name']}) : tr('scam_agency_bad', {'name': agency['name']}),
          icon: agency['status'] == 'licensed' ? Icons.verified : Icons.report_outlined,
          color: agency['status'] == 'licensed' ? AlenColors.sage : AlenColors.danger,
          background: agency['status'] == 'licensed' ? AlenColors.sageSoft : AlenColors.dangerSoft,
        ),
      ],
      if (flags.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(tr('scam_warning_signs'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
        const SizedBox(height: 8),
        for (final f in flags)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: SectionCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(f['explanation'] ?? f['code'], style: const TextStyle(fontWeight: FontWeight.w600)),
                if ((f['evidence'] ?? '').toString().isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4),
                    child: Text('“${f['evidence']}”', style: const TextStyle(color: AlenColors.muted, fontStyle: FontStyle.italic)),
                  ),
              ]),
            ),
          ),
      ],
      if (steps.isNotEmpty) ...[
        const SizedBox(height: 16),
        Text(tr('scam_safe_steps'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
        const SizedBox(height: 8),
        for (final s in steps)
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Icon(Icons.check_circle_outline, color: AlenColors.sage, size: 20),
              const SizedBox(width: 8),
              Expanded(child: Text(s)),
            ]),
          ),
      ],
      const SizedBox(height: 12),
      OutlinedButton.icon(
        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const TripScreen())),
        icon: const Icon(Icons.local_taxi_outlined),
        label: Text(tr('scam_set_timer')),
      ),
      const SizedBox(height: 8),
      TextButton.icon(onPressed: () => callNumber('7711'), icon: const Icon(Icons.support_agent), label: Text(tr('helpline_gbv'))),
    ]);
  }
}
