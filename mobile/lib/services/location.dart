import 'package:geolocator/geolocator.dart';

class LocationService {
  /// Asks for permission when needed. Returns null when location is off or denied.
  static Future<Position?> current({bool precise = true}) async {
    if (!await ensurePermission()) return null;
    try {
      return await Geolocator.getCurrentPosition(
        locationSettings: LocationSettings(accuracy: precise ? LocationAccuracy.high : LocationAccuracy.medium, timeLimit: const Duration(seconds: 15)),
      );
    } catch (_) {
      return Geolocator.getLastKnownPosition();
    }
  }

  static Future<bool> ensurePermission() async {
    if (!await Geolocator.isLocationServiceEnabled()) return false;
    var p = await Geolocator.checkPermission();
    if (p == LocationPermission.denied) p = await Geolocator.requestPermission();
    return p == LocationPermission.always || p == LocationPermission.whileInUse;
  }

  static Stream<Position> stream({int distanceFilterM = 15}) => Geolocator.getPositionStream(
        locationSettings: LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: distanceFilterM),
      );

  static Map<String, double> toJson(Position p) => {'lat': p.latitude, 'lng': p.longitude};
}
