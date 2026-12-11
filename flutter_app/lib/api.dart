// HTTP client for the locally hosted ArogyaMitra server (same API as the website).
// The phone and the laptop must be on the same Wi-Fi; the server address is set
// in Profile → Server address and stored on the phone.
import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

class ApiError implements Exception {
  ApiError(this.status, this.message);
  final int status; // 0 = server not reachable
  final String message;
  @override
  String toString() => message;
}

class Api {
  Api(this.baseUrl);

  String baseUrl;
  String? token;
  final http.Client _client = http.Client();

  /// Calls `/api<path>` and returns the decoded JSON. Throws [ApiError].
  Future<Map<String, dynamic>> call(
    String path, {
    String method = 'GET',
    Object? body,
    // Long enough for a free Render server to wake up (~50 s) after sleeping.
    Duration timeout = const Duration(seconds: 75),
  }) async {
    final req = http.Request(method, Uri.parse('$baseUrl/api$path'));
    req.headers['Accept'] = 'application/json';
    if (token != null) req.headers['Authorization'] = 'Bearer $token';
    if (body != null) {
      req.headers['Content-Type'] = 'application/json';
      req.body = jsonEncode(body);
    }
    http.Response res;
    try {
      res = await http.Response.fromStream(await _client.send(req).timeout(timeout));
    } catch (_) {
      throw ApiError(0, 'Cannot reach the server at $baseUrl. Check Wi-Fi and Profile → Server address.');
    }
    Map<String, dynamic> data = {};
    try {
      final decoded = jsonDecode(utf8.decode(res.bodyBytes));
      if (decoded is Map<String, dynamic>) data = decoded;
    } catch (_) {}
    if (res.statusCode >= 400) {
      final err = data['error'];
      throw ApiError(res.statusCode, err is String ? err : 'Request failed (${res.statusCode})');
    }
    return data;
  }
}

// ---- Date helpers (local time, like the server) --------------------------------

String _p(int n) => n.toString().padLeft(2, '0');

String todayStr([DateTime? d]) {
  final x = d ?? DateTime.now();
  return '${x.year}-${_p(x.month)}-${_p(x.day)}';
}

String nowStr() {
  final x = DateTime.now();
  return '${todayStr(x)} ${_p(x.hour)}:${_p(x.minute)}';
}

String addDays(String ymd, int n) => todayStr(DateTime.parse(ymd).add(Duration(days: n)));

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const kDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/// "08:30" → "8:30 AM"
String fmtTime(String hm) {
  final parts = hm.split(':');
  final h = int.parse(parts[0]);
  return '${(h + 11) % 12 + 1}:${parts[1]} ${h < 12 ? 'AM' : 'PM'}';
}

/// "2026-12-11" → "Fri 11 Dec"
String fmtDate(String ymd) {
  final d = DateTime.parse(ymd);
  return '${kDays[d.weekday % 7]} ${d.day} ${_months[d.month - 1]}';
}

/// "2026-12-11 08:30" → "11 Dec, 08:30"
String fmtWhen(String s) {
  final d = DateTime.parse(s.replaceFirst(' ', 'T'));
  return '${d.day} ${_months[d.month - 1]}, ${_p(d.hour)}:${_p(d.minute)}';
}

/// Day of week 0 = Sunday … 6 = Saturday (same numbering as the server).
int dow(String ymd) => DateTime.parse(ymd).weekday % 7;
