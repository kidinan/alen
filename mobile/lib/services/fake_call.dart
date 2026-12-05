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

  static void init() {
    FlutterCallkitIncoming.onEvent.listen((CallEvent? event) {
      switch (event) {
        case CallEventActionCallAccept(:final callKitParams):
          answered.add(callKitParams.nameCaller ?? '');
        case CallEventActionCallDecline() || CallEventActionCallEnded() || CallEventActionCallTimeout():
          _currentId = null;
        default:
          break;
      }
    });
  }

  static void schedule(String callerName, Duration delay) {
    cancel();
    scheduledFor = DateTime.now().add(delay);
    _timer = Timer(delay, () => ringNow(callerName));
  }

  static void cancel() {
    _timer?.cancel();
    _timer = null;
    scheduledFor = null;
  }

  static Future<void> ringNow(String callerName) async {
    _timer = null;
    scheduledFor = null;
    final id = DateTime.now().millisecondsSinceEpoch.toString();
    _currentId = id;
    final params = CallKitParams(
      id: id,
      nameCaller: callerName,
      appName: 'Phone',
      handle: callerName,
      type: 0, // audio
      duration: 45000,
      android: const AndroidParams(
        textAccept: 'Accept',
        textDecline: 'Decline',
        isCustomNotification: true,
        isShowLogo: false,
        ringtonePath: 'system_ringtone_default',
        backgroundColor: '#2A2233',
        actionColor: '#5E9C76',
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
