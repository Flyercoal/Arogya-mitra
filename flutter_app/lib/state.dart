// App-wide state: server address, login, language, text size, chosen city.
import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'i18n_strings.dart';

// Live server on Render (free tier, data in Turso). For a laptop server on the
// same Wi-Fi, change it in the app: Profile → Server address.
const kDefaultServer = 'https://arogyamitra-aus4.onrender.com';

class AppState extends ChangeNotifier {
  AppState(this._prefs) : api = Api(_prefs.getString('am_server') ?? kDefaultServer) {
    api.token = _prefs.getString('am_token');
    lang = _prefs.getString('am_lang') ?? 'en';
    largeText = _prefs.getBool('am_large') ?? false;
    final lat = _prefs.getDouble('am_lat');
    final lng = _prefs.getDouble('am_lng');
    if (lat != null && lng != null) location = Loc(lat, lng, _prefs.getString('am_loc') ?? '');
  }

  final SharedPreferences _prefs;
  final Api api;

  bool ready = false;
  bool online = true;
  Map<String, dynamic>? user;
  Map<String, dynamic>? meta;
  String lang = 'en';
  bool largeText = false;
  Loc? location;

  String t(String key) => tr(lang, key);
  String spec(String? s) => s == null ? '' : t('spec_$s');
  bool get isPatient => user?['role'] == 'patient';

  /// Load meta data and the logged-in user. Safe to call again (e.g. after changing server).
  Future<void> init() async {
    await Future.wait([loadMeta(), refreshUser()]);
    ready = true;
    notifyListeners();
  }

  Future<void> loadMeta() async {
    try {
      meta = await api('/meta');
      online = true;
    } on ApiError {
      online = false;
    }
    notifyListeners();
  }

  Future<void> refreshUser() async {
    if (api.token == null) {
      user = null;
      return;
    }
    try {
      final r = await api('/me');
      _setUser(r['user'] as Map<String, dynamic>);
    } on ApiError catch (e) {
      if (e.status == 401) await _saveToken(null);
      if (e.status == 0) online = false;
      user = null;
    }
    notifyListeners();
  }

  void _setUser(Map<String, dynamic> u) {
    user = u;
    lang = (u['lang'] as String?) ?? lang;
    largeText = u['large_text'] == true;
    _prefs.setString('am_lang', lang);
    _prefs.setBool('am_large', largeText);
  }

  void setUser(Map<String, dynamic> u) {
    _setUser(u);
    notifyListeners();
  }

  Future<void> _saveToken(String? token) async {
    api.token = token;
    if (token == null) {
      await _prefs.remove('am_token');
    } else {
      await _prefs.setString('am_token', token);
    }
  }

  Future<void> login(Map<String, dynamic> r) async {
    await _saveToken(r['token'] as String);
    setUser(r['user'] as Map<String, dynamic>);
  }

  Future<void> logout() async {
    final hadToken = api.token != null;
    if (hadToken) {
      try {
        await api('/auth/logout', method: 'POST');
      } on ApiError {
        // already logged out on the server — fine
      }
    }
    await _saveToken(null);
    user = null;
    notifyListeners();
  }

  Future<void> setLang(String l) async {
    lang = l;
    await _prefs.setString('am_lang', l);
    notifyListeners();
    if (user != null) {
      try {
        await api('/me', method: 'PATCH', body: {'lang': l});
      } on ApiError {
        // keep the local choice
      }
    }
  }

  Future<void> toggleLarge() async {
    largeText = !largeText;
    await _prefs.setBool('am_large', largeText);
    notifyListeners();
    if (user != null) {
      try {
        await api('/me', method: 'PATCH', body: {'large_text': largeText});
      } on ApiError {
        // keep the local choice
      }
    }
  }

  Future<void> chooseCity(Map<String, dynamic> c) async {
    location = Loc((c['lat'] as num).toDouble(), (c['lng'] as num).toDouble(), c['city'] as String);
    await _prefs.setDouble('am_lat', location!.lat);
    await _prefs.setDouble('am_lng', location!.lng);
    await _prefs.setString('am_loc', location!.label);
    notifyListeners();
  }

  Future<void> setServer(String url) async {
    api.baseUrl = url.trim().replaceAll(RegExp(r'/+$'), '');
    await _prefs.setString('am_server', api.baseUrl);
    await init();
  }
}

class Loc {
  const Loc(this.lat, this.lng, this.label);
  final double lat;
  final double lng;
  final String label;
}

/// Gives every widget below it access to [AppState] and rebuilds them when it changes.
class AppScope extends InheritedNotifier<AppState> {
  const AppScope({super.key, required AppState state, required super.child}) : super(notifier: state);

  static AppState of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<AppScope>()!.notifier!;

  /// Read without subscribing to changes (for callbacks).
  static AppState read(BuildContext context) => context.getInheritedWidgetOfExactType<AppScope>()!.notifier!;
}
