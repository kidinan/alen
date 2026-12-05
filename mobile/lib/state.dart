import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'api.dart';
import 'i18n.dart';

class Contact {
  final String id;
  final String name;
  final String? phone;
  final bool telegramLinked;
  final String? telegramName;
  final String? telegramLink;
  final bool appLinked; // contact uses ALEN and she approved it: alerts arrive in their app too
  final String? appPendingName; // someone entered the app code and waits for her approval
  final String? appCode; // code the contact types in their ALEN app (shared with the invitation)
  Contact.fromJson(Map<String, dynamic> j)
      : id = j['id'],
        name = j['name'],
        phone = j['phone'],
        telegramLinked = j['telegramLinked'] == true,
        telegramName = j['telegramName'],
        telegramLink = j['telegramLink'],
        appLinked = j['appLinked'] == true,
        appPendingName = j['appPendingName'],
        appCode = j['appCode'];
}

class Trip {
  final String id;
  final String plate;
  final String vehicleType;
  final String? destination;
  final DateTime dueAt;
  final String status;
  final int promptsSent;
  final int maxPrompts;
  Trip.fromJson(Map<String, dynamic> j)
      : id = j['id'],
        plate = j['plate'],
        vehicleType = j['vehicleType'],
        destination = j['destination'],
        dueAt = DateTime.parse(j['dueAt']).toLocal(),
        status = j['status'],
        promptsSent = j['promptsSent'] ?? 0,
        maxPrompts = j['maxPrompts'] ?? 3;
}

/// App-wide state (profile, contacts, active trip). Screens listen with `context.watch<AppState>()`.
class AppState extends ChangeNotifier {
  bool ready = false;
  bool onboarded = false;
  String lang = 'am';
  String? displayName;
  bool hasSafetyPin = false;
  bool hasDuressPin = false;
  String guardianStatus = 'none';
  bool guardianAvailable = false;
  bool pushRegistered = false; // Firebase push works on this phone (server has its token)
  List<Contact> contacts = [];
  Trip? activeTrip;
  String? activeSosId;
  Map<String, dynamic> meta = {};
  String? lastError;

  Future<void> boot() async {
    final prefs = await SharedPreferences.getInstance();
    onboarded = prefs.getBool('onboarded') ?? false;
    lang = prefs.getString('lang') ?? 'am';
    appLang = lang;
    activeSosId = prefs.getString('active_sos');
    await api.init();
    ready = true;
    notifyListeners();
    if (onboarded) await refresh();
  }

  Future<void> setLang(String l) async {
    lang = l;
    appLang = l;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('lang', l);
    notifyListeners();
    if (api.hasSession) {
      try {
        await api.patch('/api/me', {'locale': l});
      } catch (_) {}
    }
  }

  Future<void> finishOnboarding() async {
    onboarded = true;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('onboarded', true);
    notifyListeners();
  }

  /// Pulls profile, contacts and active trip. Errors are kept in [lastError] (offline must not crash the app).
  Future<void> refresh() async {
    try {
      await api.ensureSession();
      final results = await Future.wait([api.get('/api/me'), api.get('/api/contacts'), api.get('/api/trips'), api.get('/api/meta')]);
      _applyProfile(results[0]);
      contacts = (results[1]['items'] as List).map((e) => Contact.fromJson(e)).toList();
      final t = results[2]['trip'];
      activeTrip = t == null ? null : Trip.fromJson(t);
      meta = Map<String, dynamic>.from(results[3]);
      if (results[0]['locale'] != lang) await api.patch('/api/me', {'locale': lang});
      lastError = null;
    } on ApiException catch (e) {
      lastError = e.isNetwork ? tr('error_network') : e.code;
    }
    notifyListeners();
  }

  void _applyProfile(dynamic me) {
    displayName = me['displayName'];
    hasSafetyPin = me['hasSafetyPin'] == true;
    hasDuressPin = me['hasDuressPin'] == true;
    guardianStatus = me['guardianStatus'] ?? 'none';
    guardianAvailable = me['guardianAvailable'] == true;
    pushRegistered = me['pushRegistered'] == true && (meta['features']?['push'] == true);
  }

  Future<void> setDisplayName(String? name) async {
    final me = await api.patch('/api/me', {'displayName': (name ?? '').trim().isEmpty ? null : name!.trim()});
    _applyProfile(me);
    notifyListeners();
  }

  Future<void> reloadContacts() async {
    final res = await api.get('/api/contacts');
    contacts = (res['items'] as List).map((e) => Contact.fromJson(e)).toList();
    notifyListeners();
  }

  Future<void> reloadProfile() async {
    _applyProfile(await api.get('/api/me'));
    notifyListeners();
  }

  void setTrip(Map<String, dynamic>? json) {
    activeTrip = json == null || json['status'] != 'active' ? null : Trip.fromJson(json);
    notifyListeners();
  }

  Future<void> setActiveSos(String? id) async {
    activeSosId = id;
    final prefs = await SharedPreferences.getInstance();
    if (id == null) {
      await prefs.remove('active_sos');
    } else {
      await prefs.setString('active_sos', id);
    }
    notifyListeners();
  }
}
