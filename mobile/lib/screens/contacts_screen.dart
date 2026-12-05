import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';
import '../api.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class ContactsScreen extends StatelessWidget {
  const ContactsScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(tr('contacts_title'))),
        body: const Padding(padding: EdgeInsets.fromLTRB(16, 16, 16, 0), child: ContactsBody()),
      );
}

/// The Contacts tab inside the main shell (the shell provides the header).
class ContactsTab extends StatelessWidget {
  const ContactsTab({super.key});
  @override
  Widget build(BuildContext context) => RefreshIndicator(
        onRefresh: context.read<AppState>().reloadContacts,
        child: const Padding(padding: EdgeInsets.fromLTRB(16, 8, 16, 0), child: ContactsBody()),
      );
}

class ContactsBody extends StatefulWidget {
  final bool embedded;
  const ContactsBody({super.key, this.embedded = false});
  @override
  State<ContactsBody> createState() => _ContactsBodyState();
}

class _ContactsBodyState extends State<ContactsBody> {
  final nameCtrl = TextEditingController();
  final phoneCtrl = TextEditingController();
  bool busy = false;

  Future<void> _add() async {
    if (nameCtrl.text.trim().isEmpty) return;
    setState(() => busy = true);
    try {
      await api.post('/api/contacts', {
        'name': nameCtrl.text.trim(),
        if (phoneCtrl.text.trim().isNotEmpty) 'phone': phoneCtrl.text.trim(),
      });
      nameCtrl.clear();
      phoneCtrl.clear();
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  /// One invitation with both ways to connect: the Telegram link and the ALEN app code. Both are fresh every
  /// time (the previous ones stop working), so an old forwarded invitation is useless.
  Future<void> _shareInvite(Contact c) async {
    try {
      final res = await api.post('/api/contacts/${c.id}/link', {});
      final link = res['telegramLink'] as String?;
      final code = res['appCode'] as String?;
      final text = link != null && code != null
          ? tr('contact_invite_text', {'link': link, 'code': code})
          : link != null
              ? tr('contact_share_text', {'link': link})
              : code != null
                  ? tr('contact_invite_text_app', {'code': code})
                  : null;
      if (text == null) {
        if (mounted) toast(context, tr('contact_invite_none'));
        return;
      }
      await SharePlus.instance.share(ShareParams(text: text));
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _unlink(Contact c) async {
    try {
      await api.delete('/api/contacts/${c.id}/link');
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _unlinkApp(Contact c) async {
    try {
      await api.delete('/api/contacts/${c.id}/app');
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _decide(Contact c, bool approve) async {
    try {
      await api.post('/api/contacts/${c.id}/app', {'approve': approve});
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  Future<void> _remove(Contact c) async {
    try {
      await api.delete('/api/contacts/${c.id}');
      if (mounted) await context.read<AppState>().reloadContacts();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    final contacts = context.watch<AppState>().contacts;
    return ListView(padding: const EdgeInsets.only(bottom: 24), children: [
      if (widget.embedded) ...[
        Text(tr('contacts_title'), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
        const SizedBox(height: 8),
      ],
      Text(tr('contacts_intro'), style: const TextStyle(color: AlenColors.muted)),
      const SizedBox(height: 16),
      for (final c in contacts)
        Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: SectionCard(
            padding: const EdgeInsets.fromLTRB(16, 10, 8, 10),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Row(children: [
                const CircleAvatar(backgroundColor: AlenColors.lavender, child: Icon(Icons.person, color: AlenColors.plum)),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(c.name, style: const TextStyle(fontWeight: FontWeight.w700)),
                    if (c.phone != null) Text(c.phone!, style: const TextStyle(color: AlenColors.muted, fontSize: 13)),
                  ]),
                ),
                IconButton(icon: const Icon(Icons.delete_outline, color: AlenColors.muted), onPressed: () => _remove(c)),
              ]),
              const SizedBox(height: 6),
              if (c.appPendingName != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 8, right: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(color: AlenColors.coralSoft, borderRadius: BorderRadius.circular(14)),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tr('contact_app_pending', {'name': c.appPendingName}), style: const TextStyle(fontWeight: FontWeight.w600, color: AlenColors.ink)),
                    const SizedBox(height: 8),
                    Row(children: [
                      FilledButton(onPressed: () => _decide(c, true), child: Text(tr('contact_app_approve'))),
                      const SizedBox(width: 8),
                      OutlinedButton(onPressed: () => _decide(c, false), child: Text(tr('contact_app_refuse'))),
                    ]),
                  ]),
                ),
              if (c.telegramLinked) ...[
                Text(tr('contact_telegram_linked'), style: const TextStyle(color: AlenColors.sage, fontWeight: FontWeight.w600)),
                if (c.telegramName != null)
                  Text(tr('contact_linked_as', {'name': c.telegramName}), style: const TextStyle(color: AlenColors.muted, fontSize: 12.5)),
                Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => _unlink(c), child: Text(tr('contact_unlink')))),
              ],
              if (c.appLinked) ...[
                Text(tr('contact_app_linked'), style: const TextStyle(color: AlenColors.sage, fontWeight: FontWeight.w600)),
                Align(alignment: Alignment.centerLeft, child: TextButton(onPressed: () => _unlinkApp(c), child: Text(tr('contact_unlink')))),
              ],
              if (!c.telegramLinked || !c.appLinked) ...[
                TextButton.icon(
                  onPressed: () => _shareInvite(c),
                  icon: const Icon(Icons.send_outlined),
                  label: Text(tr('contact_send_invite')),
                ),
                Text(c.phone != null ? tr('contact_link_safety_phone') : tr('contact_link_safety_nophone'),
                    style: const TextStyle(color: AlenColors.muted, fontSize: 12)),
              ],
              if (!c.telegramLinked && !c.appLinked)
                Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(c.phone != null ? tr('contact_sms_until_linked') : tr('contact_no_channel'),
                      style: TextStyle(color: c.phone != null ? AlenColors.muted : AlenColors.danger, fontSize: 12)),
                ),
            ]),
          ),
        ),
      if (contacts.length < 5) ...[
        const SizedBox(height: 8),
        TextField(controller: nameCtrl, decoration: InputDecoration(labelText: tr('contact_name'), prefixIcon: const Icon(Icons.person_outline))),
        const SizedBox(height: 10),
        TextField(
          controller: phoneCtrl,
          keyboardType: TextInputType.phone,
          decoration: InputDecoration(labelText: tr('contact_phone'), hintText: '+2519…', prefixIcon: const Icon(Icons.phone_outlined)),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(onPressed: busy ? null : _add, icon: const Icon(Icons.person_add_alt), label: Text(tr('contact_add'))),
      ],
      const SizedBox(height: 28),
      const ProtectingSection(),
    ]);
  }
}


/// "Are you someone's emergency contact?" — paste the invitation (or just the code) she sent you.
/// She then approves you in her app, and her SOS / Arrive Safe alerts also reach you here.
class ProtectingSection extends StatefulWidget {
  const ProtectingSection({super.key});
  @override
  State<ProtectingSection> createState() => _ProtectingSectionState();
}

class _ProtectingSectionState extends State<ProtectingSection> {
  final codeCtrl = TextEditingController();
  List<Map<String, dynamic>> people = [];
  bool busy = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    codeCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final res = await api.get('/api/me/protecting');
      if (mounted) setState(() => people = List<Map<String, dynamic>>.from(res['items']));
    } catch (_) {}
  }

  Future<void> _connect() async {
    if (codeCtrl.text.trim().length < 4) return;
    setState(() => busy = true);
    try {
      final res = await api.post('/api/contacts/accept', {'code': codeCtrl.text.trim()});
      codeCtrl.clear();
      if (mounted) toast(context, res['status'] == 'linked' ? tr('protect_already') : tr('protect_sent'));
      await _load();
    } on ApiException catch (e) {
      if (!mounted) return;
      toast(context, switch (e.code) {
        'invalid_code' || 'code_not_found' => tr('protect_bad_code'),
        'own_code' => tr('protect_own_code'),
        'already_linked' => tr('protect_taken'),
        'too_many_requests' => tr('error_too_many'),
        _ => errorText(e),
      });
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> _leave(String id) async {
    try {
      await api.delete('/api/me/protecting/$id');
      await _load();
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) => SectionCard(
        color: AlenColors.lavender,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(tr('protect_title'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AlenColors.plumDark)),
          const SizedBox(height: 4),
          Text(tr('protect_intro'), style: const TextStyle(color: AlenColors.muted, fontSize: 13)),
          const SizedBox(height: 10),
          for (final p in people)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.shield_outlined, color: AlenColors.plum),
              title: Text(tr('protect_for', {'name': p['name'] ?? tr('someone')})),
              trailing: TextButton(onPressed: () => _leave(p['id']), child: Text(tr('protect_stop'))),
            ),
          TextField(
            controller: codeCtrl,
            minLines: 1,
            maxLines: 3,
            textCapitalization: TextCapitalization.characters,
            decoration: InputDecoration(labelText: tr('protect_code'), hintText: 'K7Q2-M9XA', prefixIcon: const Icon(Icons.key_outlined)),
          ),
          const SizedBox(height: 8),
          FilledButton(onPressed: busy ? null : _connect, child: Text(tr('protect_connect'))),
        ]),
      );
}
