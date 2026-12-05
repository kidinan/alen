import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest.dart' as tzdata;
import 'package:timezone/timezone.dart' as tz;
import '../api.dart';
import '../i18n.dart';
import 'firebase_bridge.dart';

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
  );
  static const _default = AndroidNotificationDetails('alen_default', 'ALEN', importance: Importance.defaultImportance);

  static Future<void> init() async {
    tzdata.initializeTimeZones();
    try {
      tz.setLocalLocation(tz.getLocation('Africa/Addis_Ababa'));
    } catch (_) {}
    await _plugin.initialize(
      settings: const InitializationSettings(android: AndroidInitializationSettings('@mipmap/ic_launcher')),
      onDidReceiveNotificationResponse: (r) => taps.add(r.payload ?? ''),
    );
    final launch = await _plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp == true) {
      Future.delayed(const Duration(milliseconds: 800), () => taps.add(launch!.notificationResponse?.payload ?? ''));
    }
    await _initPush();
  }

  static Future<bool> requestPermission() async {
    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    return await android?.requestNotificationsPermission() ?? true;
  }

  static Future<void> show(int id, String title, String body, {bool urgent = false, String? payload}) =>
      _plugin.show(id: id, title: title, body: body, notificationDetails: NotificationDetails(android: urgent ? _urgent : _default), payload: payload);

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
      } catch (e) {
        debugPrint('schedule failed: $e');
      }
    }
  }

  static Future<void> cancelTripPrompts() async {
    for (final id in _tripIds) {
      await _plugin.cancel(id: id);
    }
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
        final urgent = kind == 'trip_prompt' || kind.startsWith('sos');
        show(DateTime.now().millisecondsSinceEpoch ~/ 1000 % 100000, title ?? 'ALEN', body ?? '',
            urgent: urgent, payload: kind == 'sos_nearby' ? 'guardian' : (kind.startsWith('trip') ? 'trip' : kind));
      });
      firebase.onTap((data) {
        final kind = data['kind'] ?? '';
        taps.add(kind == 'sos_nearby' ? 'guardian' : (kind.startsWith('trip') ? 'trip' : kind));
      });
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
