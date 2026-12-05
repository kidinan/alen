import 'dart:async';
import 'dart:convert';
import 'package:flutter/widgets.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;
import '../api.dart';
import '../i18n.dart';
import 'firebase_bridge.dart';
import 'inbox.dart';

/// Local notifications work without Firebase: Arrive Safe prompts are scheduled on the phone AND sent
/// by the server (push), so she is asked even when one of the two fails. Push (FCM) is optional.
class Notifications {
  static final _plugin = FlutterLocalNotificationsPlugin();
  static final taps = StreamController<String>.broadcast(); // payloads like "trip" / "sos:<id>"

  static const _urgent = AndroidNotificationDetails(
    'alen_urgent',
    'ALEN safety alerts',
    channelDescription: 'Arrive Safe check-ins and SOS alerts',
    importance: Importance.max,
    priority: Priority.high,
    category: AndroidNotificationCategory.alarm,
    fullScreenIntent: true,
    playSound: true,
    enableVibration: true,
    // On the lock screen show only "ALEN" — someone glancing at her phone must not read "SOS" or "did you arrive?".
    visibility: NotificationVisibility.private,
    icon: '@drawable/ic_stat_alen', // white silhouette: a colour icon shows as a grey square in the status bar
    color: Color(0xFF7A2156),
  );
  static const _default = AndroidNotificationDetails('alen_default', 'ALEN',
      importance: Importance.defaultImportance, visibility: NotificationVisibility.private,
      icon: '@drawable/ic_stat_alen', color: Color(0xFF7A2156));

  static Future<void> init() async {
    await loadHistory();
    tzdata.initializeTimeZones();
    try {
      tz.setLocalLocation(tz.getLocation('Africa/Addis_Ababa'));
    } catch (_) {}
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('@drawable/ic_stat_alen')),
      onDidReceiveNotificationResponse: (r) => taps.add(r.payload ?? ''),
    );
    final launch = await _plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp == true) {
      Future.delayed(const Duration(milliseconds: 800), () => taps.add(launch!.notificationResponse?.payload ?? ''));
    }
    await recordDuePrompts();
    _lifecycle ??= AppLifecycleListener(onResume: recordDuePrompts);
    await _initPush();
  }

  static AppLifecycleListener? _lifecycle;

  static Future<bool> requestPermission() async {
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    return await android?.requestNotificationsPermission() ?? true;
  }

  static Future<void> show(int id, String title, String body, {bool urgent = false, String? payload}) {
    record(title, body, payload: payload, urgent: urgent);
    return _plugin.show(id: id, title: title, body: body, notificationDetails: NotificationDetails(android: urgent ? _urgent : _default), payload: payload);
  }

  // ── In-app notification history (the bell in the header). Kept only on this phone, last 50. ──
  static final history = ValueNotifier<List<NoticeItem>>([]);
  static final unread = ValueNotifier<int>(0);
  static const _historyKey = 'notice_history';
  static const _seenKey = 'notice_seen_at';

  static Future<void> loadHistory() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final list = (jsonDecode(prefs.getString(_historyKey) ?? '[]') as List).map((e) => NoticeItem.fromJson(Map<String, dynamic>.from(e))).toList();
      history.value = list;
      final seen = DateTime.fromMillisecondsSinceEpoch(prefs.getInt(_seenKey) ?? 0);
      unread.value = list.where((n) => n.at.isAfter(seen)).length;
    } catch (_) {}
  }

  static Future<void> record(String title, String body, {String? payload, bool urgent = false, DateTime? at}) async {
    final item = NoticeItem(title: title, body: body, payload: payload, urgent: urgent, at: at ?? DateTime.now());
    history.value = [item, ...history.value].take(50).toList();
    unread.value = unread.value + 1;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_historyKey, jsonEncode(history.value.map((n) => n.toJson()).toList()));
  }

  static Future<void> markAllSeen() async {
    unread.value = 0;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setInt(_seenKey, DateTime.now().millisecondsSinceEpoch);
  }

  static Future<void> clearHistory() async {
    history.value = [];
    unread.value = 0;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_historyKey);
  }

  // ── Arrive Safe: 3 local prompts at due, due+interval, due+2*interval ──
  static const _tripIds = [7001, 7002, 7003];

  static Future<void> scheduleTripPrompts(DateTime dueAt, {int intervalSec = 180, int max = 3}) async {
    await cancelTripPrompts();
    for (var i = 0; i < max && i < _tripIds.length; i++) {
      final at = dueAt.add(Duration(seconds: intervalSec * i));
      if (at.isBefore(DateTime.now())) continue;
      try {
        await _plugin.zonedSchedule(
          id: _tripIds[i],
          title: tr('notif_trip_title'),
          body: '${tr('notif_trip_body')} (${i + 1}/$max)',
          scheduledDate: tz.TZDateTime.from(at, tz.local),
          notificationDetails: const NotificationDetails(android: _urgent),
          androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
          payload: 'trip',
        );
        await _rememberPrompt(at, tr('notif_trip_title'), '${tr('notif_trip_body')} (${i + 1}/$max)');
      } catch (e) {
        debugPrint('schedule failed: $e');
      }
    }
  }

  static Future<void> cancelTripPrompts() async {
    for (final id in _tripIds) {
      await _plugin.cancel(id: id);
    }
    await recordDuePrompts(); // prompts that already rang stay in the bell list
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_promptKey);
  }

  // Scheduled prompts are shown by Android while the app may be closed, so they never pass through show().
  // We remember when each one is due and add it to the bell list once that time has passed.
  static const _promptKey = 'trip_prompt_due';

  static Future<void> _rememberPrompt(DateTime at, String title, String body) async {
    final prefs = await SharedPreferences.getInstance();
    final list = List<String>.from(prefs.getStringList(_promptKey) ?? const []);
    list.add(jsonEncode({'at': at.millisecondsSinceEpoch, 'title': title, 'body': body}));
    await prefs.setStringList(_promptKey, list);
  }

  static Future<void> recordDuePrompts() async {
    final prefs = await SharedPreferences.getInstance();
    final list = prefs.getStringList(_promptKey) ?? const [];
    if (list.isEmpty) return;
    final now = DateTime.now();
    final keep = <String>[];
    for (final raw in list) {
      try {
        final j = jsonDecode(raw) as Map<String, dynamic>;
        final at = DateTime.fromMillisecondsSinceEpoch(j['at'] as int);
        if (at.isAfter(now)) {
          keep.add(raw);
        } else {
          await record(j['title'] ?? '', j['body'] ?? '', payload: 'trip', urgent: true, at: at);
        }
      } catch (_) {}
    }
    await prefs.setStringList(_promptKey, keep);
  }

  // ── Firebase Cloud Messaging (optional: needs google-services.json via `flutterfire configure`) ──
  static Future<void> _initPush() async {
    try {
      final firebase = await _Firebase.init();
      if (firebase == null) return;
      final token = await firebase.token();
      if (token != null && api.hasSession) await api.patch('/api/me', {'fcmToken': token});
      firebase.onMessage((title, body, data) {
        final kind = data['kind'] ?? '';
        final urgent = kind == 'trip_prompt' || Inbox.isUrgent(kind);
        Inbox.markSeen(data['noticeId']); // the inbox poll must not add it a second time
        show(DateTime.now().millisecondsSinceEpoch ~/ 1000 % 100000, title ?? 'ALEN', body ?? '',
            urgent: urgent, payload: Inbox.payloadFor(kind, data));
      });
      firebase.onTap((data) => taps.add(Inbox.payloadFor(data['kind'] ?? '', data)));
    } catch (e) {
      debugPrint('push disabled: $e');
    }
  }

  static Future<void> registerPushToken() async {
    try {
      final firebase = await _Firebase.init();
      final token = await firebase?.token();
      if (token != null) await api.patch('/api/me', {'fcmToken': token});
    } catch (_) {}
  }
}

/// Isolates the Firebase calls so the app runs fine when Firebase is not configured.
class _Firebase {
  static _Firebase? _instance;
  static bool _tried = false;

  static Future<_Firebase?> init() async {
    if (_tried) return _instance;
    _tried = true;
    try {
      await FirebaseBridge.initialize();
      _instance = _Firebase();
    } catch (e) {
      debugPrint('Firebase not configured: $e');
    }
    return _instance;
  }

  Future<String?> token() => FirebaseBridge.token();
  void onMessage(void Function(String?, String?, Map<String, String>) cb) => FirebaseBridge.onMessage(cb);
  void onTap(void Function(Map<String, String>) cb) => FirebaseBridge.onTap(cb);
}

class NoticeItem {
  final String title;
  final String body;
  final String? payload;
  final bool urgent;
  final DateTime at;
  NoticeItem({required this.title, required this.body, this.payload, this.urgent = false, required this.at});
  NoticeItem.fromJson(Map<String, dynamic> j)
      : title = j['title'] ?? '',
        body = j['body'] ?? '',
        payload = j['payload'],
        urgent = j['urgent'] == true,
        at = DateTime.fromMillisecondsSinceEpoch(j['at'] ?? 0);
  Map<String, dynamic> toJson() => {'title': title, 'body': body, 'payload': payload, 'urgent': urgent, 'at': at.millisecondsSinceEpoch};
}
