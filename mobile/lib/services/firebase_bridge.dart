import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

/// All Firebase calls live here. Firebase.initializeApp() throws when the project has no
/// google-services.json — callers catch that and the app keeps working with local notifications.
class FirebaseBridge {
  static Future<void> initialize() async {
    if (Firebase.apps.isEmpty) await Firebase.initializeApp();
    await FirebaseMessaging.instance.requestPermission();
  }

  static Future<String?> token() => FirebaseMessaging.instance.getToken();

  static void onMessage(void Function(String? title, String? body, Map<String, String> data) cb) {
    FirebaseMessaging.onMessage.listen((m) {
      cb(m.notification?.title, m.notification?.body, m.data.map((k, v) => MapEntry(k, '$v')));
    });
  }

  static void onTap(void Function(Map<String, String> data) cb) {
    FirebaseMessaging.onMessageOpenedApp.listen((m) => cb(m.data.map((k, v) => MapEntry(k, '$v'))));
    FirebaseMessaging.instance.getInitialMessage().then((m) {
      if (m != null) cb(m.data.map((k, v) => MapEntry(k, '$v')));
    });
  }
}
