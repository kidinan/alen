import 'dart:async';
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api.dart';
import 'notifications.dart';

/// Server inbox: every alert for this user (as an emergency contact, a guardian, story updates…) is stored
/// on the server and fetched here when the app opens, comes back to the front, and every minute while open.
/// So alerts reach the bell list even without Firebase push. Each notice is added once (by id).
class Inbox {
  static Timer? _timer;
  static AppLifecycleListener? _lifecycle;
  static bool _busy = false;
  static const _lastKey = 'inbox_last_id';
  static const _seenKey = 'inbox_seen_ids';

  /// [pushOn]: when Firebase push works, the phone already showed the alert, so we only add it to the list.
  static void start({required bool Function() pushOn}) {
    _timer ??= Timer.periodic(const Duration(seconds: 60), (_) => sync(pushOn: pushOn()));
    _lifecycle ??= AppLifecycleListener(onResume: () => sync(pushOn: pushOn()));
    sync(pushOn: pushOn());
  }

  /// A push with this notice id was already shown and recorded — don't add it again.
  static Future<void> markSeen(String? id) async {
    if (id == null) return;
    final prefs = await SharedPreferences.getInstance();
    final seen = prefs.getStringList(_seenKey) ?? [];
    if (!seen.contains(id)) await prefs.setStringList(_seenKey, [...seen.take(99), id]);
  }

  static String payloadFor(String kind, Map<String, dynamic> data) => switch (kind) {
        'contact_alert' => data['url'] != null ? 'url:${data['url']}' : 'contacts',
        'contact_request' || 'contact_linked' => 'contacts',
        _ => kind,
      };

  static bool isUrgent(String kind) => kind == 'contact_alert' || kind.startsWith('sos');

  static Future<void> sync({bool pushOn = false}) async {
    if (_busy || !api.hasSession) return;
    _busy = true;
    try {
      final prefs = await SharedPreferences.getInstance();
      final last = prefs.getInt(_lastKey) ?? 0;
      final res = await api.get('/api/me/notices?after=$last');
      final items = List<Map<String, dynamic>>.from(res['items']);
      if (items.isEmpty) return;
      final seen = (prefs.getStringList(_seenKey) ?? []).toSet();
      var maxId = last;
      for (final n in items) {
        final id = (n['id'] as num).toInt();
        if (id > maxId) maxId = id;
        if (seen.contains('$id')) continue;
        final kind = n['kind'] as String;
        final data = Map<String, dynamic>.from(n['data'] ?? {});
        final at = DateTime.tryParse(n['createdAt'] ?? '')?.toLocal() ?? DateTime.now();
        final payload = payloadFor(kind, data);
        final fresh = DateTime.now().difference(at) < const Duration(minutes: 15);
        if (!pushOn && fresh) {
          // shows on the phone and records it in the bell list
          await Notifications.show(100000 + id % 100000, n['title'] ?? 'ALEN', n['body'] ?? '', urgent: isUrgent(kind), payload: payload);
        } else {
          await Notifications.record(n['title'] ?? 'ALEN', n['body'] ?? '', payload: payload, urgent: isUrgent(kind), at: at);
        }
      }
      await prefs.setInt(_lastKey, maxId);
    } catch (_) {
      // offline: try again next time
    } finally {
      _busy = false;
    }
  }
}
