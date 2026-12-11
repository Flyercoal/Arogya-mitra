// Optional AI helper: suggests which kind of doctor to see (never a diagnosis).
import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'clinic.dart';
import 'health.dart';

class AiScreen extends StatefulWidget {
  const AiScreen({super.key});
  @override
  State<AiScreen> createState() => _AiScreenState();
}

class _AiScreenState extends State<AiScreen> {
  bool _agreed = false;
  late bool _consent = AppScope.read(context).user?['ai_consent'] == true;
  final _text = TextEditingController();
  bool _busy = false;
  Map<String, dynamic>? _res;
  String? _err;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _go() async {
    final app = AppScope.read(context);
    setState(() {
      _busy = true;
      _res = null;
      _err = null;
    });
    final loc = app.location ?? const Loc(26.8467, 80.9462, 'Lucknow');
    try {
      final r = await app.api('/ai/route',
          method: 'POST',
          body: {'symptoms': _text.text, 'lang': app.lang, 'consent': true, 'lat': loc.lat, 'lng': loc.lng},
          timeout: const Duration(seconds: 75));
      if (mounted) setState(() => _res = r);
    } on ApiError catch (e) {
      if (mounted) setState(() => _err = e.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final res = _res;
    return AmScaffold(title: t('nav_ai'), children: [
      Eyebrow('${t('nav_ai')} · optional'),
      H1(t('ai_title')),
      Muted(t('ai_intro')),
      const SizedBox(height: 12),
      if (!_consent)
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Text('• Suggests which kind of doctor to see — never a diagnosis or medicine.'),
            const Text('• Emergencies are detected first and sent to 112.'),
            const Text('• Every answer ends with a human booking link.'),
            CheckboxListTile(
              value: _agreed,
              onChanged: (v) => setState(() => _agreed = v ?? false),
              controlAffinity: ListTileControlAffinity.leading,
              contentPadding: EdgeInsets.zero,
              activeColor: C.green,
              title: Text(t('ai_consent_text'), style: const TextStyle(fontSize: 13)),
            ),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.terra),
              onPressed: _agreed ? () => setState(() => _consent = true) : null,
              child: Text(t('ai_agree')),
            ),
          ]),
        )
      else
        AppCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextField(controller: _text, maxLines: 3, maxLength: 1000, onChanged: (_) => setState(() {}), decoration: InputDecoration(hintText: t('ai_describe'))),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.terra),
              onPressed: _busy || _text.text.trim().length < 3 ? null : _go,
              child: Text(t('ai_route')),
            ),
          ]),
        ),
      if (_busy) const Loading(),
      if (_err != null) AppCard(color: C.cream, child: Text(_err!)),
      if (res != null && res['urgency'] == 'emergency')
        AppCard(
          color: C.terra,
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Text('🚨 ${t('ai_emergency')}', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.bold)),
            const SizedBox(height: 8),
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: C.terra),
              onPressed: () => openUrl('tel:112'),
              child: Text('📞 ${t('call_112')}'),
            ),
            const SizedBox(height: 8),
            Text('${res['disclaimer']}', style: const TextStyle(color: C.cream, fontSize: 12)),
          ]),
        ),
      if (res != null && res['urgency'] != 'emergency') ...[
        AppCard(
          color: C.green,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Eyebrow(t('ai_suggested'), color: C.mustard),
            Text(app.spec(res['specialty'] as String?), style: const TextStyle(fontSize: 24, fontFamily: 'serif', color: Colors.white)),
            if (res['explanation'] != null) Text('${res['explanation']}', style: const TextStyle(color: C.cream)),
            const SizedBox(height: 6),
            Text(res['urgency'] == 'soon' ? '⏱ ${t('urgency_soon')}' : t('urgency_routine'), style: const TextStyle(color: C.cream, fontSize: 13)),
            if ((res['alternatives'] as List?)?.isNotEmpty == true)
              Text('${t('ai_also')}: ${(res['alternatives'] as List).map((s) => app.spec(s as String)).join(', ')}', style: const TextStyle(color: C.cream, fontSize: 13)),
            const SizedBox(height: 6),
            Text(res['engine'] == 'claude' ? '✨ ${t('ai_engine_claude')}' : '⚙️ ${t('ai_engine_rules')}', style: const TextStyle(color: C.cream, fontSize: 11)),
          ]),
        ),
        for (final c in (res['clinics'] as List).cast<Map<String, dynamic>>())
          ClinicTile(c, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ClinicScreen(id: (c['id'] as num).toInt())))),
        if ((res['articles'] as List?)?.isNotEmpty == true)
          AppCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('related_reading'), style: const TextStyle(fontWeight: FontWeight.bold)),
              for (final a in (res['articles'] as List).cast<Map<String, dynamic>>())
                TextButton(
                  onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ArticleScreen(slug: a['slug'] as String))),
                  child: Text('${a['title']}'),
                ),
            ]),
          ),
        AppCard(color: C.cream, border: C.mustard, child: Text('⚠️ ${res['disclaimer']}', style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13))),
      ],
    ]);
  }
}
