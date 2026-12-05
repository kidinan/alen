import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_callkit_incoming/entities/entities.dart';
import 'package:flutter_callkit_incoming/flutter_callkit_incoming.dart';

/// Shows the phone's own full-screen incoming-call UI. Nothing is dialled — it is only a screen.
class FakeCall {
  static Timer? _timer;
  static DateTime? scheduledFor;
  static String? _currentId;
  static final answered = StreamController<String>.broadcast(); // caller name
  static String number = ''; // number shown under the name (display only, never dialled)

  static void init() {
    FlutterCallkitIncoming.onEvent.listen((CallEvent? event) {
      switch (event) {
        case CallEventActionCallAccept(:final callKitParams):
          number = callKitParams.handle ?? number;
          answered.add(callKitParams.nameCaller ?? '');
        case CallEventActionCallDecline() || CallEventActionCallEnded() || CallEventActionCallTimeout():
          _currentId = null;
        default:
          break;
      }
    });
  }

  static void schedule(String callerName, String callerNumber, Duration delay) {
    cancel();
    scheduledFor = DateTime.now().add(delay);
    _timer = Timer(delay, () => ringNow(callerName, callerNumber));
  }

  static void cancel() {
    _timer?.cancel();
    _timer = null;
    scheduledFor = null;
  }

  /// A random, realistic-looking Ethiopian mobile number for the call screen (display only).
  static String randomNumber() {
    final r = DateTime.now().microsecondsSinceEpoch;
    String d(int n, int seed) => List.generate(n, (i) => ((seed ~/ (i + 3) + i * 7) % 10).toString()).join();
    final mid = d(3, r ~/ 7);
    final end = d(4, r ~/ 13);
    return '+251 9${(r % 2 == 0) ? '1' : '2'} $mid $end';
  }

  static Future<void> ringNow(String callerName, [String? callerNumber]) async {
    number = (callerNumber ?? '').trim();
    _timer = null;
    scheduledFor = null;
    final id = DateTime.now().millisecondsSinceEpoch.toString();
    _currentId = id;
    final params = CallKitParams(
      id: id,
      nameCaller: callerName,
      appName: 'Phone',
      handle: number.isEmpty ? callerName : number,
      type: 0, // audio
      duration: 45000,
      android: const AndroidParams(
        textAccept: 'Accept',
        textDecline: 'Decline',
        isCustomNotification: true,
        isShowLogo: false,
        isShowCallID: true, // shows the number under the name, like a real incoming call
        ringtonePath: 'system_ringtone_default',
        backgroundColor: '#1F2125',
        actionColor: '#2E7D32',
        textColor: '#ffffff',
        incomingCallNotificationChannelName: 'Incoming call',
        isShowFullLockedScreen: true,
      ),
    );
    try {
      await FlutterCallkitIncoming.showCallkitIncoming(params);
    } catch (e) {
      debugPrint('callkit failed: $e');
      answered.add(callerName); // fallback: open the in-app call screen directly
    }
  }

  static Future<void> endCurrent() async {
    final id = _currentId;
    _currentId = null;
    try {
      if (id != null) {
        await FlutterCallkitIncoming.endCall(id);
      } else {
        await FlutterCallkitIncoming.endAllCalls();
      }
    } catch (_) {}
  }
}
