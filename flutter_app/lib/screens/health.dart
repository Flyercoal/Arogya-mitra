import 'package:flutter/material.dart';

import '../state.dart';
import '../widgets.dart';

class HealthScreen extends StatefulWidget {
  const HealthScreen({super.key});
  @override
  State<HealthScreen> createState() => _HealthScreenState();
}

class _HealthScreenState extends State<HealthScreen> {
  String? _category;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final qs = 'lang=${app.lang}${_category != null ? '&category=${Uri.encodeQueryComponent(_category!)}' : ''}';
    return AmScaffold(showBar: false, children: [
      H1(t('health_info')),
      Muted(t('not_advice')),
      const SizedBox(height: 10),
      ApiView(
        path: '/articles?$qs',
        builder: (context, data, _) {
          final cats = (data['categories'] as List).cast<String>();
          final list = (data['articles'] as List).cast<Map<String, dynamic>>();
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Wrap(spacing: 6, runSpacing: 6, children: [
              Pill(t('all_topics'), on: _category == null, onTap: () => setState(() => _category = null)),
              for (final c in cats) Pill(c, on: _category == c, onTap: () => setState(() => _category = c)),
            ]),
            const SizedBox(height: 12),
            for (final a in list)
              AppCard(
                onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ArticleScreen(slug: a['slug'] as String))),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Eyebrow('${a['category']} · ${a['read_minutes']} ${t('min_read')}'),
                  Text('${a['title']}', style: const TextStyle(fontSize: 17, fontFamily: 'serif', color: C.green)),
                  const SizedBox(height: 4),
                  Text('${a['summary']}', style: const TextStyle(fontSize: 13)),
                ]),
              ),
          ]);
        },
      ),
    ]);
  }
}

class ArticleScreen extends StatelessWidget {
  const ArticleScreen({super.key, required this.slug});
  final String slug;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    return Scaffold(
      appBar: AppBar(),
      body: Column(children: [
        const EmergencyBanner(),
        Expanded(
          child: ApiView(
            path: '/articles/$slug?lang=${app.lang}',
            builder: (context, data, _) {
              final a = data['article'] as Map<String, dynamic>;
              return ListView(padding: const EdgeInsets.fromLTRB(16, 12, 16, 40), children: [
                Eyebrow('${a['category']} · ${a['read_minutes']} ${t('min_read')}'),
                H1('${a['title']}'),
                Muted('${t('reviewed_by')}: ${a['reviewed_by']}', size: 12),
                const SizedBox(height: 12),
                Text('${a['body']}', style: const TextStyle(fontSize: 15, height: 1.5)),
                const SizedBox(height: 16),
                AppCard(color: C.cream, child: Text('⚠️ ${t('not_advice')}', style: const TextStyle(fontSize: 13))),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}
