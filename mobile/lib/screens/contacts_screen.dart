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

  bool get _botAvailable => context.read<AppState>().meta['telegramBot'] != null;

  /// A fresh link every time: the previous link stops working, so an old forwarded link is useless.
  Future<void> _shareLink(Contact c) async {
    try {
      final res = await api.post('/api/contacts/${c.id}/link', {});
      final link = res['telegramLink'] as String?;
      if (link == null) return;
      await SharePlus.instance.share(ShareParams(text: tr('contact_share_text', {'link': link})));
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
              if (c.telegramLinked) ...[
                Text(tr('contact_telegram_linked'), style: const TextStyle(color: AlenColors.sage, fontWeight: FontWeight.w600)),
                if (c.telegramName != null)
                  Text(tr('contact_linked_as', {'name': c.telegramName}), style: const TextStyle(color: AlenColors.muted, fontSize: 12.5)),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(onPressed: () => _unlink(c), child: Text(tr('contact_unlink'))),
                ),
              ] else if (_botAvailable) ...[
                TextButton.icon(
                  onPressed: () => _shareLink(c),
                  icon: const Icon(Icons.send_outlined),
                  label: Text(tr('contact_telegram_share')),
                ),
                Text(c.phone != null ? tr('contact_link_safety_phone') : tr('contact_link_safety_nophone'),
                    style: const TextStyle(color: AlenColors.muted, fontSize: 12)),
              ] else
                Text(tr('contact_sms_fallback'), style: const TextStyle(color: AlenColors.muted, fontSize: 12)),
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
    ]);
  }
}
