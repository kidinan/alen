import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../api.dart';
import '../i18n.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets.dart';

class StoriesScreen extends StatefulWidget {
  const StoriesScreen({super.key});
  @override
  State<StoriesScreen> createState() => _StoriesScreenState();
}

class _StoriesScreenState extends State<StoriesScreen> {
  List<Map<String, dynamic>>? items;
  String? error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await api.get('/api/stories?locale=${context.read<AppState>().lang}');
      setState(() {
        items = List<Map<String, dynamic>>.from(res['items']);
        error = null;
      });
    } catch (e) {
      setState(() => error = errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('stories_title')), actions: [
        IconButton(
          tooltip: tr('stories_mine'),
          icon: const Icon(Icons.person_outline),
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const MyStoriesScreen())),
        ),
        const QuickExitButton(),
      ]),
      floatingActionButton: FloatingActionButton.extended(
        backgroundColor: AlenColors.plum,
        foregroundColor: Colors.white,
        onPressed: () async {
          await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const WriteStoryScreen()));
          _load();
        },
        icon: const Icon(Icons.edit_outlined),
        label: Text(tr('stories_write')),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.fromLTRB(16, 16, 16, 96), children: [
          InfoBanner(tr('stories_intro'), icon: Icons.favorite_border),
          const SizedBox(height: 16),
          if (error != null) ...[
            InfoBanner(error!, icon: Icons.error_outline, color: AlenColors.danger, background: AlenColors.dangerSoft),
            TextButton(onPressed: _load, child: Text(tr('retry'))),
          ] else if (items == null)
            const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
          else if (items!.isEmpty)
            Padding(padding: const EdgeInsets.all(32), child: Center(child: Text(tr('stories_empty'))))
          else
            for (final s in items!) _StoryCard(story: s),
        ]),
      ),
    );
  }
}

class _StoryCard extends StatelessWidget {
  final Map<String, dynamic> story;
  const _StoryCard({required this.story});
  @override
  Widget build(BuildContext context) {
    final lesson = story['lesson'] as Map?;
    final signs = List<String>.from(lesson?['warning_signs'] ?? []);
    final body = story['body'] as String;
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Card(
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => StoryDetailScreen(story: story))),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(story['title'], style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: AlenColors.plumDark)),
              const SizedBox(height: 6),
              Text(body.length > 180 ? '${body.substring(0, 180)}…' : body, style: const TextStyle(color: AlenColors.ink)),
              if (signs.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(spacing: 6, runSpacing: 6, children: [
                  for (final w in signs.take(3))
                    Chip(
                      visualDensity: VisualDensity.compact,
                      backgroundColor: AlenColors.coralSoft,
                      avatar: const Icon(Icons.flag_outlined, size: 16, color: AlenColors.coral),
                      label: Text(w, style: const TextStyle(fontSize: 12)),
                    ),
                ]),
              ],
              if (story['translated'] == true)
                Padding(
                  padding: const EdgeInsets.only(top: 8),
                  child: Text(tr('story_translated'), style: const TextStyle(fontSize: 12, color: AlenColors.muted)),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

class StoryDetailScreen extends StatefulWidget {
  final Map<String, dynamic> story;
  const StoryDetailScreen({super.key, required this.story});
  @override
  State<StoryDetailScreen> createState() => _StoryDetailScreenState();
}

class _StoryDetailScreenState extends State<StoryDetailScreen> {
  bool original = false;

  @override
  Widget build(BuildContext context) {
    final s = widget.story;
    final orig = s['original'] as Map?;
    final title = original && orig != null ? orig['title'] : s['title'];
    final body = original && orig != null ? orig['body'] : s['body'];
    final lesson = s['lesson'] as Map?;
    final signs = List<String>.from(lesson?['warning_signs'] ?? []);
    final helped = List<String>.from(lesson?['what_helped'] ?? []);
    return Scaffold(
      appBar: AppBar(actions: const [QuickExitButton()]),
      body: ListView(padding: const EdgeInsets.all(20), children: [
        Text(title, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800, color: AlenColors.plumDark)),
        if (orig != null)
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton(
              onPressed: () => setState(() => original = !original),
              child: Text(original ? tr('story_translated') : tr('story_show_original')),
            ),
          ),
        const SizedBox(height: 12),
        Text(body, style: const TextStyle(fontSize: 16, height: 1.5)),
        if (signs.isNotEmpty) ...[const SizedBox(height: 24), _list(tr('story_warning_signs'), signs, Icons.flag_outlined, AlenColors.coral, AlenColors.coralSoft)],
        if (helped.isNotEmpty) ...[const SizedBox(height: 12), _list(tr('story_what_helped'), helped, Icons.spa_outlined, AlenColors.sage, AlenColors.sageSoft)],
        const SizedBox(height: 24),
        OutlinedButton.icon(onPressed: () => showHelpSheet(context), icon: const Icon(Icons.support_agent), label: Text(tr('need_help_now'))),
      ]),
    );
  }

  Widget _list(String title, List<String> items, IconData icon, Color color, Color bg) => SectionCard(
        color: bg,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(title, style: TextStyle(fontWeight: FontWeight.w700, color: color)),
          const SizedBox(height: 8),
          for (final i in items)
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Icon(icon, size: 18, color: color),
                const SizedBox(width: 8),
                Expanded(child: Text(i)),
              ]),
            ),
        ]),
      );
}

class WriteStoryScreen extends StatefulWidget {
  const WriteStoryScreen({super.key});
  @override
  State<WriteStoryScreen> createState() => _WriteStoryScreenState();
}

class _WriteStoryScreenState extends State<WriteStoryScreen> {
  final titleCtrl = TextEditingController();
  final bodyCtrl = TextEditingController();
  late String language = context.read<AppState>().lang;
  bool busy = false;

  Future<void> _submit() async {
    if (titleCtrl.text.trim().length < 3 || bodyCtrl.text.trim().length < 40) {
      toast(context, tr('story_too_short'));
      return;
    }
    setState(() => busy = true);
    try {
      final res = await api.post('/api/stories', {'language': language, 'title': titleCtrl.text.trim(), 'body': bodyCtrl.text.trim()});
      if (!mounted) return;
      Navigator.of(context).pop();
      if (res['crisis'] == true) {
        await showHelpSheet(context, message: tr('story_crisis'));
      } else {
        toast(context, res['status'] == 'published' ? tr('story_published') : tr('story_in_review'));
      }
    } catch (e) {
      if (mounted) toast(context, errorText(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('stories_write')), actions: const [QuickExitButton()]),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        InfoBanner(tr('story_write_guidelines'), icon: Icons.shield_outlined),
        const SizedBox(height: 16),
        SegmentedButton<String>(
          segments: [for (final e in languages.entries) ButtonSegment(value: e.key, label: Text(e.value))],
          selected: {language},
          onSelectionChanged: (s) => setState(() => language = s.first),
        ),
        const SizedBox(height: 16),
        TextField(controller: titleCtrl, maxLength: 140, decoration: InputDecoration(labelText: tr('story_title_label'))),
        const SizedBox(height: 8),
        TextField(
          controller: bodyCtrl,
          minLines: 8,
          maxLines: 20,
          maxLength: 5000,
          decoration: InputDecoration(labelText: tr('story_body_label'), alignLabelWithHint: true),
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: busy ? null : _submit,
          icon: busy ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)) : const Icon(Icons.send),
          label: Text(tr('story_submit')),
        ),
      ]),
    );
  }
}

class MyStoriesScreen extends StatefulWidget {
  const MyStoriesScreen({super.key});
  @override
  State<MyStoriesScreen> createState() => _MyStoriesScreenState();
}

class _MyStoriesScreenState extends State<MyStoriesScreen> {
  List<Map<String, dynamic>>? items;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    try {
      final res = await api.get('/api/stories/mine?locale=${context.read<AppState>().lang}');
      setState(() => items = List<Map<String, dynamic>>.from(res['items']));
    } catch (e) {
      if (mounted) toast(context, errorText(e));
      setState(() => items = []);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(tr('stories_mine')), actions: const [QuickExitButton()]),
      body: items == null
          ? const Center(child: CircularProgressIndicator())
          : items!.isEmpty
              ? Center(child: Text(tr('stories_empty')))
              : ListView(padding: const EdgeInsets.all(16), children: [
                  for (final s in items!)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: SectionCard(
                        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                          Row(children: [
                            Expanded(child: Text(s['title'], style: const TextStyle(fontWeight: FontWeight.w700))),
                            _status(s['status']),
                          ]),
                          if (s['reviewNote'] != null)
                            Padding(padding: const EdgeInsets.only(top: 6), child: Text(s['reviewNote'], style: const TextStyle(color: AlenColors.muted))),
                        ]),
                      ),
                    ),
                ]),
    );
  }

  Widget _status(String status) {
    final (color, bg) = switch (status) {
      'published' => (AlenColors.sage, AlenColors.sageSoft),
      'rejected' => (AlenColors.danger, AlenColors.dangerSoft),
      _ => (AlenColors.plum, AlenColors.lavender),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(12)),
      child: Text(tr('status_$status'), style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}
