// Shared look & feel: colours, emergency banner, chips, cards, loading/error
// handling and the two small charts (adherence bars, vitals trend).
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api.dart';
import 'screens/server.dart';
import 'state.dart';

class C {
  static const cream = Color(0xFFF3EBDD);
  static const paper = Color(0xFFFBF6EE);
  static const card = Color(0xFFFFFDF8);
  static const green = Color(0xFF0E4A3F);
  static const sage = Color(0xFF5E7F6E);
  static const terra = Color(0xFFC8553D);
  static const terraSoft = Color(0xFFF6DDD5);
  static const mustard = Color(0xFFC9A24A);
  static const ink = Color(0xFF1F2A27);
  static const muted = Color(0xFF6B6F68);
  static const line = Color(0xFFE3D9C6);
  static const ok = Color(0xFF2F7D5B);
  // Chart series (validated for colour-blind separation on the card surface).
  static const series1 = Color(0xFF257DE0);
  static const series2 = Color(0xFFF47230);
}

ThemeData appTheme() {
  final scheme = ColorScheme.fromSeed(seedColor: C.green, primary: C.green, secondary: C.terra, surface: C.paper);
  return ThemeData(
    useMaterial3: true,
    colorScheme: scheme,
    scaffoldBackgroundColor: C.paper,
    appBarTheme: const AppBarTheme(backgroundColor: C.paper, foregroundColor: C.green, elevation: 0, scrolledUnderElevation: 0),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: Colors.white,
      isDense: true,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: C.line)),
      enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(10), borderSide: const BorderSide(color: C.line)),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(backgroundColor: C.green, shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(foregroundColor: C.green, side: const BorderSide(color: C.line), shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10))),
    ),
  );
}

Future<void> openUrl(String url) async {
  await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
}

void toast(BuildContext context, String msg, {bool error = false}) {
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg), backgroundColor: error ? C.terra : C.green));
}

/// Red "call 112" strip shown at the top of every screen.
class EmergencyBanner extends StatelessWidget {
  const EmergencyBanner({super.key});
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Material(
      color: C.terra,
      child: InkWell(
        onTap: () => openUrl('tel:112'),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Row(children: [
            Expanded(child: Text(app.t('emergency_banner'), style: const TextStyle(color: Colors.white, fontSize: 12))),
            const SizedBox(width: 8),
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(99)),
              child: const Text('📞 112', style: TextStyle(color: C.terra, fontWeight: FontWeight.bold)),
            ),
          ]),
        ),
      ),
    );
  }
}

/// Screen frame: optional app bar, emergency banner, scrolling padded body, pull-to-refresh.
class AmScaffold extends StatelessWidget {
  const AmScaffold({super.key, this.title, required this.children, this.onRefresh, this.actions, this.showBar = true});
  final String? title;
  final List<Widget> children;
  final Future<void> Function()? onRefresh;
  final List<Widget>? actions;
  final bool showBar;

  @override
  Widget build(BuildContext context) {
    Widget list = ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 40), children: children);
    if (onRefresh != null) list = RefreshIndicator(onRefresh: onRefresh!, color: C.green, child: list);
    return Scaffold(
      appBar: showBar ? AppBar(title: Text(title ?? '', style: const TextStyle(fontFamily: 'serif')), actions: actions) : null,
      body: SafeArea(top: !showBar, child: Column(children: [const EmergencyBanner(), Expanded(child: list)])),
    );
  }
}

class H1 extends StatelessWidget {
  const H1(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Text(text, style: const TextStyle(fontSize: 26, fontFamily: 'serif', color: C.green)),
      );
}

class H2 extends StatelessWidget {
  const H2(this.text, {super.key});
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8, bottom: 6),
        child: Text(text, style: const TextStyle(fontSize: 19, fontFamily: 'serif', fontWeight: FontWeight.bold, color: C.green)),
      );
}

class Eyebrow extends StatelessWidget {
  const Eyebrow(this.text, {super.key, this.color = C.terra});
  final String text;
  final Color color;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 4),
        child: Text(text.toUpperCase(), style: TextStyle(fontSize: 11, letterSpacing: 1.5, fontWeight: FontWeight.bold, color: color)),
      );
}

class Muted extends StatelessWidget {
  const Muted(this.text, {super.key, this.size = 13});
  final String text;
  final double size;
  @override
  Widget build(BuildContext context) => Text(text, style: TextStyle(fontSize: size, color: C.muted));
}

class AppCard extends StatelessWidget {
  const AppCard({super.key, required this.child, this.color = C.card, this.onTap, this.border});
  final Widget child;
  final Color color;
  final VoidCallback? onTap;
  final Color? border;
  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: Material(
          color: color,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(14),
            side: BorderSide(color: border ?? (color == C.card ? C.line : color), width: border != null ? 2 : 1),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(onTap: onTap, child: Padding(padding: const EdgeInsets.all(14), child: child)),
        ),
      );
}

/// Small rounded label; tappable when [onTap] is given. tone: ok | terra | mustard | urgent.
class Pill extends StatelessWidget {
  const Pill(this.label, {super.key, this.on = false, this.onTap, this.tone});
  final String label;
  final bool on;
  final VoidCallback? onTap;
  final String? tone;
  @override
  Widget build(BuildContext context) {
    final bg = on
        ? C.green
        : switch (tone) { 'ok' => const Color(0xFFE2EFE9), 'terra' => C.terraSoft, 'mustard' => const Color(0xFFF5ECD2), 'urgent' => C.terra, _ => C.cream };
    final fg = on
        ? Colors.white
        : switch (tone) { 'ok' => C.ok, 'terra' => C.terra, 'mustard' => const Color(0xFF8A6A1D), 'urgent' => Colors.white, _ => C.green };
    return Material(
      color: bg,
      borderRadius: BorderRadius.circular(99),
      child: InkWell(
        borderRadius: BorderRadius.circular(99),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
          child: Text(label, style: TextStyle(color: fg, fontSize: 12.5, fontWeight: FontWeight.w600)),
        ),
      ),
    );
  }
}

const _levelIcon = {'normal': '✓', 'raised': '↑', 'high': '▲', 'low': '▼', 'urgent': '⚠'};
const _levelTone = {'normal': 'ok', 'raised': 'mustard', 'high': 'terra', 'low': 'terra', 'urgent': 'urgent'};

/// Status of a vitals reading: icon + word, never colour alone.
class LevelChip extends StatelessWidget {
  const LevelChip(this.level, {super.key});
  final String? level;
  @override
  Widget build(BuildContext context) {
    if (level == null || level == 'none') return const SizedBox.shrink();
    return Pill('${_levelIcon[level]} ${AppScope.of(context).t('level_$level')}', tone: _levelTone[level]);
  }
}

class Loading extends StatelessWidget {
  const Loading({super.key});
  @override
  Widget build(BuildContext context) =>
      const Padding(padding: EdgeInsets.all(30), child: Center(child: CircularProgressIndicator(color: C.green)));
}

class ErrorBox extends StatelessWidget {
  const ErrorBox(this.error, {super.key, this.onRetry});
  final Object error;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final offline = error is ApiError && (error as ApiError).status == 0;
    return AppCard(
      color: C.cream,
      border: C.terra,
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(error.toString()),
        const SizedBox(height: 8),
        Wrap(spacing: 8, children: [
          if (onRetry != null) OutlinedButton(onPressed: onRetry, child: Text(app.t('retry'))),
          if (offline)
            OutlinedButton(
              onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const ServerScreen())),
              child: Text(app.t('server_url')),
            ),
        ]),
      ]),
    );
  }
}

/// Loads `path` from the API and builds with the result; shows loading/error states.
/// Changing [path] reloads. [builder] gets a `reload` callback.
class ApiView extends StatefulWidget {
  const ApiView({super.key, required this.path, required this.builder});
  final String path;
  final Widget Function(BuildContext context, Map<String, dynamic> data, Future<void> Function() reload) builder;
  @override
  State<ApiView> createState() => _ApiViewState();
}

class _ApiViewState extends State<ApiView> {
  Map<String, dynamic>? _data;
  Object? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(ApiView old) {
    super.didUpdateWidget(old);
    if (old.path != widget.path) _load();
  }

  Future<void> _load() async {
    if (!_loading) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final d = await AppScope.read(context).api(widget.path);
      if (!mounted) return;
      setState(() {
        _data = d;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e;
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_error != null) return ErrorBox(_error!, onRetry: _load);
    if (_data == null || (_loading && _data == null)) return const Loading();
    return widget.builder(context, _data!, _load);
  }
}

/// Bottom sheet with a title; scrolls and moves above the keyboard.
Future<T?> showAmSheet<T>(BuildContext context, String title, Widget Function(BuildContext ctx) build) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    backgroundColor: C.paper,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(18))),
    builder: (ctx) => Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.of(ctx).viewInsets.bottom),
      child: DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.75,
        maxChildSize: 0.95,
        builder: (ctx, scroll) => ListView(controller: scroll, padding: const EdgeInsets.fromLTRB(16, 14, 16, 30), children: [
          Row(children: [
            Expanded(child: H2(title)),
            IconButton(onPressed: () => Navigator.pop(ctx), icon: const Icon(Icons.close)),
          ]),
          build(ctx),
        ]),
      ),
    ),
  );
}

/// Taken vs scheduled doses per day.
class AdherenceBars extends StatelessWidget {
  const AdherenceBars(this.days, {super.key, this.light = false});
  final List<dynamic> days;
  final bool light;
  @override
  Widget build(BuildContext context) {
    final maxS = days.fold<int>(1, (m, d) => math.max(m, (d['scheduled'] as num).toInt()));
    return Column(children: [
      SizedBox(
        height: 80,
        child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          for (final d in days)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 3),
                child: FractionallySizedBox(
                  heightFactor: (d['scheduled'] as num).toDouble() / maxS,
                  alignment: Alignment.bottomCenter,
                  child: Container(
                    decoration: BoxDecoration(color: light ? Colors.white24 : C.cream, borderRadius: BorderRadius.circular(6)),
                    alignment: Alignment.bottomCenter,
                    clipBehavior: Clip.antiAlias,
                    child: FractionallySizedBox(
                      heightFactor: (d['scheduled'] as num) == 0 ? 0.0 : (d['taken'] as num) / (d['scheduled'] as num),
                      widthFactor: 1,
                      child: Container(color: light ? C.cream : C.green),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      ),
      const SizedBox(height: 4),
      Row(children: [
        for (final d in days)
          Expanded(
            child: Text('SMTWTFS'[dow(d['date'] as String)],
                textAlign: TextAlign.center, style: TextStyle(fontSize: 10, color: light ? C.cream : C.muted)),
          ),
      ]),
    ]);
  }
}

/// Vitals trend: one line (two for blood pressure). Tap a point to select it.
class TrendChart extends StatelessWidget {
  const TrendChart({super.key, required this.kind, required this.readings, this.selectedId, required this.onSelect});
  final String kind;
  final List<Map<String, dynamic>> readings; // oldest first
  final int? selectedId;
  final ValueChanged<Map<String, dynamic>> onSelect;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    if (readings.length < 2) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 20),
        child: Center(child: Muted(readings.isEmpty ? app.t('no_readings') : 'Add one more reading to see a trend.')),
      );
    }
    final keys = kind == 'bp' ? ['value1', 'value2'] : ['value1'];
    return Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      if (keys.length > 1)
        Padding(
          padding: const EdgeInsets.only(bottom: 6),
          child: Row(children: [
            _legend(C.series1, app.t('systolic').split(' (').first),
            const SizedBox(width: 14),
            _legend(C.series2, app.t('diastolic').split(' (').first),
          ]),
        ),
      LayoutBuilder(builder: (context, box) {
        final painter = _TrendPainter(readings, keys, selectedId);
        return GestureDetector(
          onTapDown: (d) {
            final i = painter.nearest(d.localPosition.dx, box.maxWidth);
            if (i != null) onSelect(readings[i]);
          },
          child: CustomPaint(size: Size(box.maxWidth, 180), painter: painter),
        );
      }),
    ]);
  }

  Widget _legend(Color c, String label) => Row(children: [
        Container(width: 14, height: 3, decoration: BoxDecoration(color: c, borderRadius: BorderRadius.circular(2))),
        const SizedBox(width: 4),
        Muted(label, size: 12),
      ]);
}

class _TrendPainter extends CustomPainter {
  _TrendPainter(this.pts, this.keys, this.selectedId);
  final List<Map<String, dynamic>> pts;
  final List<String> keys;
  final int? selectedId;
  static const padL = 34.0, padR = 44.0, padT = 10.0, padB = 22.0;

  List<double> get _xs => pts.map((p) => DateTime.parse((p['measured_at'] as String).replaceFirst(' ', 'T')).millisecondsSinceEpoch.toDouble()).toList();

  double _x(double v, double x0, double x1, double w) => padL + (x1 == x0 ? 0.5 : (v - x0) / (x1 - x0)) * (w - padL - padR);

  int? nearest(double dx, double w) {
    final xs = _xs;
    final x0 = xs.reduce(math.min), x1 = xs.reduce(math.max);
    int? best;
    var bestD = double.infinity;
    for (var i = 0; i < xs.length; i++) {
      final d = (_x(xs[i], x0, x1, w) - dx).abs();
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return bestD < 30 ? best : null;
  }

  @override
  void paint(Canvas canvas, Size size) {
    final xs = _xs;
    final x0 = xs.reduce(math.min), x1 = xs.reduce(math.max);
    final vals = [for (final p in pts) for (final k in keys) (p[k] as num).toDouble()];
    var lo = vals.reduce(math.min), hi = vals.reduce(math.max);
    final span = (hi - lo) == 0 ? 1.0 : hi - lo;
    final step = [1, 2, 5, 10, 20, 25, 50, 100].firstWhere((s) => span / s <= 4, orElse: () => 100).toDouble();
    lo = ((lo - span * 0.05) / step).floor() * step;
    hi = ((hi + span * 0.05) / step).ceil() * step;
    double y(double v) => padT + (1 - (v - lo) / (hi - lo == 0 ? 1 : hi - lo)) * (size.height - padT - padB);

    final grid = Paint()..color = const Color(0xFFEFE7D8);
    for (var v = lo; v <= hi + 1e-9; v += step) {
      canvas.drawLine(Offset(padL, y(v)), Offset(size.width - padR, y(v)), grid);
      _text(canvas, _fmt(v), Offset(padL - 6, y(v) - 7), C.muted, 10, align: TextAlign.right);
    }
    _text(canvas, fmtWhen(pts.first['measured_at'] as String).split(',').first, Offset(padL, size.height - 14), C.muted, 10);
    _text(canvas, fmtWhen(pts.last['measured_at'] as String).split(',').first, Offset(size.width - padR, size.height - 14), C.muted, 10, align: TextAlign.right);

    for (var s = 0; s < keys.length; s++) {
      final color = s == 0 ? C.series1 : C.series2;
      final line = Paint()
        ..color = color
        ..strokeWidth = 2
        ..style = PaintingStyle.stroke
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round;
      final path = Path();
      for (var i = 0; i < pts.length; i++) {
        final o = Offset(_x(xs[i], x0, x1, size.width), y((pts[i][keys[s]] as num).toDouble()));
        if (i == 0) {
          path.moveTo(o.dx, o.dy);
        } else {
          path.lineTo(o.dx, o.dy);
        }
      }
      canvas.drawPath(path, line);
      for (var i = 0; i < pts.length; i++) {
        final o = Offset(_x(xs[i], x0, x1, size.width), y((pts[i][keys[s]] as num).toDouble()));
        final r = pts[i]['id'] == selectedId ? 6.5 : 4.0;
        canvas.drawCircle(o, r + 2, Paint()..color = C.card);
        canvas.drawCircle(o, r, Paint()..color = color);
      }
      // Direct label at the end of each line.
      final last = (pts.last[keys[s]] as num).toDouble();
      _text(canvas, _fmt(last), Offset(size.width - padR + 6, y(last) - 7), C.ink, 11, bold: true);
    }
  }

  String _fmt(double v) => v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(1);

  void _text(Canvas c, String s, Offset at, Color color, double size, {TextAlign align = TextAlign.left, bool bold = false}) {
    final tp = TextPainter(
      text: TextSpan(text: s, style: TextStyle(color: color, fontSize: size, fontWeight: bold ? FontWeight.bold : FontWeight.normal)),
      textDirection: TextDirection.ltr,
    )..layout();
    final dx = align == TextAlign.right ? at.dx - tp.width : at.dx;
    tp.paint(c, Offset(dx, at.dy));
  }

  @override
  bool shouldRepaint(_TrendPainter old) => old.pts != pts || old.selectedId != selectedId || old.keys != keys;
}

/// Clinic row used in search results and AI suggestions.
class ClinicTile extends StatelessWidget {
  const ClinicTile(this.c, {super.key, required this.onTap});
  final Map<String, dynamic> c;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final id = (c['id'] as num).toInt();
    final swatch = [C.terra, C.mustard, C.sage, C.green][id % 4];
    final fee = (c['fee'] as num?) ?? 0;
    final bits = <String>[
      app.spec(c['specialty'] as String?),
      if (c['distance_km'] != null) '${c['distance_km']} ${app.t('km_away')}',
      fee > 0 ? '₹$fee' : app.t('free'),
      if (c['rating'] != null) '★ ${c['rating']}',
    ];
    return AppCard(
      onTap: onTap,
      child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Container(
          width: 44,
          height: 44,
          alignment: Alignment.center,
          decoration: BoxDecoration(color: swatch, borderRadius: BorderRadius.circular(10)),
          child: Text((c['name'] as String)[0], style: const TextStyle(color: Colors.white, fontSize: 18, fontFamily: 'serif')),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(c['name'] as String, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold, color: C.green)),
            Muted(bits.join(' · ')),
            const SizedBox(height: 6),
            Wrap(spacing: 4, runSpacing: 4, children: [
              if (c['verified'] == true) Pill('✓ ${app.t('verified')}', tone: 'ok'),
              if (c['video_consult'] == true) Pill('🎥 ${app.t('video_only')}', tone: 'mustard'),
            ]),
          ]),
        ),
      ]),
    );
  }
}
