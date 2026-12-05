import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

/// Server address. Override at build time:  flutter run --dart-define=API_URL=http://192.168.1.6:3100
/// 10.0.2.2 is "this computer" from the Android emulator.
const defaultApiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3100');

class ApiException implements Exception {
  final int status;
  final String code;
  final String? message;
  ApiException(this.status, this.code, [this.message]);
  bool get isNetwork => status == 0;
  @override
  String toString() => 'ApiException($status, $code, $message)';
}

class Api {
  static const _storage = FlutterSecureStorage();
  static const _tokenKey = 'alen_token';
  static const _urlKey = 'alen_api_url';

  String baseUrl = defaultApiUrl;
  String? _token;

  bool get hasSession => _token != null;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    baseUrl = prefs.getString(_urlKey) ?? defaultApiUrl;
    _token = await _storage.read(key: _tokenKey);
  }

  Future<void> setBaseUrl(String url) async {
    baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_urlKey, baseUrl);
  }

  /// Anonymous account: no name, phone or email needed. The bearer token lasts 90 days and refreshes on use.
  Future<void> ensureSession() async {
    if (_token != null) {
      try {
        await get('/api/me');
        return;
      } on ApiException catch (e) {
        if (e.status != 401) rethrow;
      }
    }
    final res = await _send('POST', '/api/auth/sign-in/anonymous', {}, auth: false);
    final token = res.headers['set-auth-token'];
    if (token == null || token.isEmpty) throw ApiException(res.statusCode, 'no_token');
    _token = token;
    await _storage.write(key: _tokenKey, value: token);
  }

  Future<dynamic> get(String path) async => _decode(await _send('GET', path, null));
  Future<dynamic> post(String path, [Object? body]) async => _decode(await _send('POST', path, body ?? {}));
  Future<dynamic> put(String path, Object body) async => _decode(await _send('PUT', path, body));
  Future<dynamic> patch(String path, Object body) async => _decode(await _send('PATCH', path, body));
  Future<dynamic> delete(String path) async => _decode(await _send('DELETE', path, null));

  Future<http.Response> _send(String method, String path, Object? body, {bool auth = true}) async {
    final req = http.Request(method, Uri.parse('$baseUrl$path'));
    req.headers['content-type'] = 'application/json';
    req.headers['origin'] = baseUrl; // Better Auth checks the origin on auth routes
    if (auth && _token != null) req.headers['authorization'] = 'Bearer $_token';
    if (body != null) req.body = jsonEncode(body);
    try {
      final streamed = await req.send().timeout(const Duration(seconds: 25));
      final res = await http.Response.fromStream(streamed);
      // Better Auth may rotate the token
      final rotated = res.headers['set-auth-token'];
      if (auth && rotated != null && rotated.isNotEmpty && rotated != _token) {
        _token = rotated;
        await _storage.write(key: _tokenKey, value: rotated);
      }
      return res;
    } catch (e) {
      throw ApiException(0, 'network', '$e');
    }
  }

  dynamic _decode(http.Response res) {
    final text = utf8.decode(res.bodyBytes);
    final data = text.isEmpty ? null : jsonDecode(text);
    if (res.statusCode >= 400) {
      final map = data is Map ? data : const {};
      throw ApiException(res.statusCode, '${map['error'] ?? 'http_${res.statusCode}'}', map['message']?.toString());
    }
    return data;
  }
}

final api = Api();
