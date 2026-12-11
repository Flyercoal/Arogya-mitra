import 'package:flutter/material.dart';

import '../state.dart';
import '../widgets.dart';
import 'ai.dart';
import 'clinic.dart';

class FindScreen extends StatefulWidget {
  const FindScreen({super.key});
  @override
  State<FindScreen> createState() => _FindScreenState();
}

class _FindScreenState extends State<FindScreen> {
  final _q = TextEditingController();
  String _query = '';
  String? _specialty;
  bool _video = false;

  @override
  void dispose() {
    _q.dispose();
    super.dispose();
  }

  String _path(AppState app) {
    final p = <String, String>{
      if (_query.isNotEmpty) 'q': _query,
      if (_specialty != null) 'specialty': _specialty!,
      if (_video) 'video': '1',
      if (app.location != null) 'lat': '${app.location!.lat}',
      if (app.location != null) 'lng': '${app.location!.lng}',
    };
    return '/clinics${p.isEmpty ? '' : '?${Uri(queryParameters: p).query}'}';
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final cities = (app.meta?['cities'] as List?) ?? [];
    final specs = (app.meta?['specialties'] as List?)?.cast<String>() ?? [];
    return AmScaffold(showBar: false, onRefresh: () => app.loadMeta(), children: [
      Eyebrow(t('app_name')),
      H1(t('hero_title')),
      // AI Doctor: talking 3D doctor with voice + camera, opened in the phone's browser
      // (already logged in through the link), where mic, camera and 3D work best.
      AppCard(
        color: C.terra,
        onTap: () {
          final tok = app.api.token;
          final hash = tok == null ? 'lang=${app.lang}' : 'token=${Uri.encodeComponent(tok)}&lang=${app.lang}';
          openUrl('${app.api.baseUrl}/consult#$hash');
        },
        child: Row(children: [
          const Text('🩺', style: TextStyle(fontSize: 30)),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(t('consult_title'), style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold, fontSize: 16)),
              Text(t('consult_point1'), style: const TextStyle(color: Colors.white, fontSize: 12)),
            ]),
          ),
          const Icon(Icons.open_in_new, color: Colors.white),
        ]),
      ),
      AppCard(
        color: C.green,
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const AiScreen())),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('✨ ${t('ai_title')}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              Text(t('nav_ai'), style: const TextStyle(color: C.cream, fontSize: 12)),
            ]),
          ),
          const Icon(Icons.chevron_right, color: C.cream),
        ]),
      ),
      TextField(
        controller: _q,
        textInputAction: TextInputAction.search,
        onSubmitted: (v) => setState(() => _query = v.trim()),
        decoration: InputDecoration(
          hintText: t('search_placeholder'),
          prefixIcon: const Icon(Icons.search),
          suffixIcon: _query.isEmpty
              ? null
              : IconButton(icon: const Icon(Icons.clear), onPressed: () => setState(() {
                    _q.clear();
                    _query = '';
                  })),
        ),
      ),
      const SizedBox(height: 10),
      if (cities.isNotEmpty) ...[
        Muted(t('city')),
        const SizedBox(height: 4),
        Wrap(spacing: 6, runSpacing: 6, children: [
          for (final c in cities)
            Pill('📍 ${c['city']}', on: app.location?.label == c['city'], onTap: () => app.chooseCity(c as Map<String, dynamic>)),
        ]),
        const SizedBox(height: 8),
      ],
      SizedBox(
        height: 36,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          Padding(padding: const EdgeInsets.only(right: 6), child: Pill(t('all_specialties'), on: _specialty == null, onTap: () => setState(() => _specialty = null))),
          Padding(padding: const EdgeInsets.only(right: 6), child: Pill('🎥 ${t('video_only')}', on: _video, onTap: () => setState(() => _video = !_video))),
          for (final s in specs)
            Padding(padding: const EdgeInsets.only(right: 6), child: Pill(app.spec(s), on: _specialty == s, onTap: () => setState(() => _specialty = s))),
        ]),
      ),
      const SizedBox(height: 10),
      ApiView(
        path: _path(app),
        builder: (context, data, reload) {
          final list = (data['clinics'] as List).cast<Map<String, dynamic>>();
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            if (data['emergency'] == true)
              AppCard(
                color: C.terra,
                onTap: () => openUrl('tel:112'),
                child: Text('🚨 ${t('ai_emergency')}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
              ),
            Muted('${list.length} ${t('results')}'),
            const SizedBox(height: 6),
            if (list.isEmpty) AppCard(child: Muted(t('no_results'))),
            for (final c in list)
              ClinicTile(c, onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ClinicScreen(id: (c['id'] as num).toInt())))),
          ]);
        },
      ),
    ]);
  }
}
