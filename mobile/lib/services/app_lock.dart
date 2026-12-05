import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Optional app lock: a PIN kept only on this phone (salted hash in secure storage). Asked when the app opens
/// and when she comes back after 30 s away, so someone picking up her unlocked phone can't read her contacts,
/// trips or notification list. The lock screen always keeps the SOS button usable without the PIN.
class AppLock {
  static const _storage = FlutterSecureStorage();
  static const _hashKey = 'app_lock_hash';
  static const _saltKey = 'app_lock_salt';
  static final locked = ValueNotifier<bool>(false);
  static bool enabled = false;
  static DateTime? _leftAt;
  static AppLifecycleListener? _lifecycle;

  static Future<void> init() async {
    enabled = (await _storage.read(key: _hashKey)) != null;
    locked.value = enabled;
    _lifecycle ??= AppLifecycleListener(
      onHide: () => _leftAt = DateTime.now(),
      onShow: () {
        if (enabled && _leftAt != null && DateTime.now().difference(_leftAt!) > const Duration(seconds: 30)) locked.value = true;
        _leftAt = null;
      },
    );
  }

  static String _hash(String pin, String salt) => sha256.convert(utf8.encode('$salt:$pin')).toString();

  static Future<void> setPin(String pin) async {
    final r = Random.secure();
    final salt = base64Url.encode(List.generate(16, (_) => r.nextInt(256)));
    await _storage.write(key: _saltKey, value: salt);
    await _storage.write(key: _hashKey, value: _hash(pin, salt));
    enabled = true;
  }

  static Future<bool> check(String pin) async {
    final salt = await _storage.read(key: _saltKey);
    final hash = await _storage.read(key: _hashKey);
    if (salt == null || hash == null) return true;
    final ok = _hash(pin, salt) == hash;
    if (ok) locked.value = false;
    return ok;
  }

  static Future<void> disable() async {
    await _storage.delete(key: _hashKey);
    await _storage.delete(key: _saltKey);
    enabled = false;
    locked.value = false;
  }
}

/// Recent-apps privacy screen (Android FLAG_SECURE): blank card in the app switcher, screenshots blocked.
class PrivacyScreen {
  static const _channel = MethodChannel('alen/privacy');
  static const _key = 'privacy_screen'; // read by MainActivity at start-up (default on)

  static Future<bool> get isOn async => (await SharedPreferences.getInstance()).getBool(_key) ?? true;

  static Future<void> set(bool on) async {
    await (await SharedPreferences.getInstance()).setBool(_key, on);
    try {
      await _channel.invokeMethod('setSecure', on);
    } catch (_) {}
  }
}
