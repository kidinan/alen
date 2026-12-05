import 'dart:async';
import '../api.dart';
import 'location.dart';

/// While a guardian is "on duty", send her ROUGH area (rounded to ~110 m on the server) every 10 minutes.
/// Lives outside the Guardian screen so it keeps running while she uses the rest of the app; the server
/// ignores areas older than 30 min, so a guardian whose phone stopped updating is not counted as nearby.
class GuardianPresence {
  static Timer? _timer;
  static bool get running => _timer != null;

  /// Returns false when no location could be read (she is then not counted as nearby).
  static Future<bool> start() async {
    _timer?.cancel();
    _timer = Timer.periodic(const Duration(minutes: 10), (_) => _send(true));
    return _send(true);
  }

  static Future<void> stop() async {
    _timer?.cancel();
    _timer = null;
    await _send(false);
  }

  static Future<bool> _send(bool available) async {
    final pos = available ? await LocationService.current(precise: false) : null;
    if (available && pos == null) return false;
    try {
      await api.put('/api/me/guardian', {'available': available, if (pos != null) 'location': LocationService.toJson(pos)});
      return true;
    } catch (_) {
      return false;
    }
  }
}
