// Vitals tracker: log BP, sugar, weight, pulse, SpO2; see the trend; out-of-range flags.
import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'login.dart';

const kVitalKinds = ['bp', 'sugar', 'weight', 'pulse', 'spo2'];
const _contexts = ['fasting', 'after_meal', 'random'];
const _unit = {'bp': 'mmHg', 'sugar': 'mg/dL', 'weight': 'kg', 'pulse': 'bpm', 'spo2': '%'};

class VitalsScreen extends StatefulWidget {
  const VitalsScreen({super.key});
  @override
  State<VitalsScreen> createState() => _VitalsScreenState();
}

class _VitalsScreenState extends State<VitalsScreen> {
  int? _member;
  String _kind = 'bp';
  Map<String, dynamic>? _selected;
  int _version = 0;

  Future<void> _add(AppState app) async {
    final r = await showAmSheet<Map<String, dynamic>>(context, app.t('add_reading'), (ctx) => _ReadingForm(kind: _kind, memberId: _member));
    if (r == null || !mounted) return;
    setState(() {
      _kind = r['kind'] as String;
      _member = (r['member_id'] as num?)?.toInt() ?? _member;
      _selected = null;
      _version++;
    });
    final level = r['level'] as String?;
    if (level == 'high' || level == 'low' || level == 'urgent') {
      showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text('${r['display']} — ${app.t('level_$level')}'),
          content: Text('${r['note']}'),
          actions: [
            if (level == 'urgent') TextButton(onPressed: () => openUrl('tel:112'), child: Text('📞 ${app.t('call_112')}')),
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK')),
          ],
        ),
      );
    }
  }

  Future<void> _delete(AppState app, Map<String, dynamic> r) async {
    try {
      await app.api('/vitals/${r['id']}', method: 'DELETE');
      setState(() {
        _selected = null;
        _version++;
      });
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    if (app.user == null) return AmScaffold(title: t('vitals_title'), children: const [NeedLogin()]);
    return AmScaffold(
      title: t('vitals_title'),
      onRefresh: () async => setState(() => _version++),
      actions: [IconButton(onPressed: () => _add(app), icon: const Icon(Icons.add), tooltip: t('add_reading'))],
      children: [
        Muted(t('vitals_sub')),
        const SizedBox(height: 10),
        ApiView(
          path: '/family',
          builder: (context, data, _) {
            final members = (data['members'] as List).cast<Map<String, dynamic>>();
            if (_member == null && members.isNotEmpty) {
              final self = members.firstWhere((m) => m['relation'] == 'self', orElse: () => members.first);
              final id = (self['id'] as num).toInt();
              // Pick the default member after this frame so the readings section appears.
              WidgetsBinding.instance.addPostFrameCallback((_) {
                if (mounted && _member == null) setState(() => _member = id);
              });
            }
            return Wrap(spacing: 6, runSpacing: 6, children: [
              for (final m in members)
                Pill('${m['name']}'.split(' ').first, on: _member == (m['id'] as num).toInt(), onTap: () => setState(() {
                      _member = (m['id'] as num).toInt();
                      _selected = null;
                    })),
            ]);
          },
        ),
        const SizedBox(height: 12),
        if (_member != null)
          ApiView(
            key: ValueKey('v$_version'),
            path: '/vitals?member_id=$_member&days=90',
            builder: (context, data, _) => _content(app, data),
          ),
        const SizedBox(height: 8),
        FilledButton(style: FilledButton.styleFrom(backgroundColor: C.terra), onPressed: () => _add(app), child: Text('+ ${t('add_reading')}')),
      ],
    );
  }

  Widget _content(AppState app, Map<String, dynamic> data) {
    final t = app.t;
    final latest = data['latest'] as Map<String, dynamic>;
    final readings = (data['readings'] as List).cast<Map<String, dynamic>>().where((r) => r['kind'] == _kind).toList();
    final oldestFirst = readings.reversed.toList();
    final ranges = data['ranges'] as Map<String, dynamic>;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      // One tile per kind with the latest value; tap to chart it.
      LayoutBuilder(builder: (context, box) {
        final w = (box.maxWidth - 8) / 2;
        return Wrap(spacing: 8, runSpacing: 8, children: [
          for (final k in kVitalKinds)
            SizedBox(
              width: w,
              child: Material(
                color: C.card,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(14),
                  side: BorderSide(color: _kind == k ? C.green : C.line, width: _kind == k ? 2 : 1),
                ),
                child: InkWell(
                  borderRadius: BorderRadius.circular(14),
                  onTap: () => setState(() {
                    _kind = k;
                    _selected = null;
                  }),
                  child: Padding(
                    padding: const EdgeInsets.all(10),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Eyebrow(t('vital_$k')),
                      if (latest[k] == null)
                        const Muted('—')
                      else ...[
                        Text('${latest[k]['display']}', style: const TextStyle(fontSize: 18, fontFamily: 'serif', color: C.green)),
                        const SizedBox(height: 4),
                        LevelChip(latest[k]['level'] as String?),
                        Muted(fmtWhen(latest[k]['measured_at'] as String), size: 11),
                      ],
                    ]),
                  ),
                ),
              ),
            ),
        ]);
      }),
      const SizedBox(height: 12),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${t('vital_$_kind')} · ${t('trend')} (${t('last_90d')})', style: const TextStyle(fontWeight: FontWeight.bold, color: C.green)),
          const SizedBox(height: 6),
          TrendChart(
            kind: _kind,
            readings: oldestFirst,
            selectedId: (_selected?['id'] as num?)?.toInt(),
            onSelect: (r) => setState(() => _selected = r),
          ),
          Muted('${_unit[_kind]} · tap a point for details', size: 11),
          if (_selected != null)
            Container(
              margin: const EdgeInsets.only(top: 10),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: C.cream, borderRadius: BorderRadius.circular(10)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Row(children: [
                  Expanded(child: Text('${_selected!['display']}', style: const TextStyle(fontWeight: FontWeight.bold))),
                  LevelChip(_selected!['level'] as String?),
                ]),
                Muted('${fmtWhen(_selected!['measured_at'] as String)}${_selected!['context'] != null ? ' · ${t('ctx_${_selected!['context']}')}' : ''}'),
                if ((_selected!['note'] as String? ?? '').isNotEmpty) Text('${_selected!['note']}', style: const TextStyle(fontSize: 13)),
              ]),
            ),
        ]),
      ),
      AppCard(
        color: C.cream,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('reference_ranges'), style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 13)),
          Text('${ranges[_kind]}', style: const TextStyle(fontSize: 13)),
          const SizedBox(height: 6),
          Muted('${t('vitals_note')} ${t('vitals_caregiver_note')}', size: 12),
        ]),
      ),
      H2(t('readings')),
      if (readings.isEmpty) Muted(t('no_readings')),
      for (final r in readings)
        AppCard(
          child: Row(children: [
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${r['display']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                Muted([
                  fmtWhen(r['measured_at'] as String),
                  if (r['context'] != null) t('ctx_${r['context']}'),
                  if ((r['notes'] as String? ?? '').isNotEmpty) r['notes'] as String,
                ].join(' · ')),
              ]),
            ),
            LevelChip(r['level'] as String?),
            IconButton(onPressed: () => _delete(app, r), icon: const Icon(Icons.close, size: 18), tooltip: t('delete')),
          ]),
        ),
    ]);
  }
}

class _ReadingForm extends StatefulWidget {
  const _ReadingForm({required this.kind, this.memberId});
  final String kind;
  final int? memberId;
  @override
  State<_ReadingForm> createState() => _ReadingFormState();
}

class _ReadingFormState extends State<_ReadingForm> {
  late String _kind = widget.kind;
  late int? _member = widget.memberId;
  String _context = 'fasting';
  final _v1 = TextEditingController();
  final _v2 = TextEditingController();
  final _when = TextEditingController(text: nowStr());
  final _notes = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_v1, _v2, _when, _notes]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _save() async {
    final app = AppScope.read(context);
    setState(() => _busy = true);
    try {
      final r = await app.api('/vitals', method: 'POST', body: {
        'kind': _kind,
        'value1': _v1.text.trim(),
        if (_kind == 'bp') 'value2': _v2.text.trim(),
        if (_kind == 'sugar') 'context': _context,
        'member_id': _member,
        'measured_at': _when.text.trim(),
        'notes': _notes.text.trim(),
      });
      if (mounted) Navigator.pop(context, r['reading'] as Map<String, dynamic>);
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final number = TextInputType.numberWithOptions(decimal: _kind == 'weight');
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(spacing: 6, runSpacing: 6, children: [
        for (final k in kVitalKinds) Pill(t('vital_$k'), on: _kind == k, onTap: () => setState(() => _kind = k)),
      ]),
      const SizedBox(height: 12),
      if (_kind == 'bp')
        Row(children: [
          Expanded(child: TextField(controller: _v1, keyboardType: number, decoration: InputDecoration(labelText: t('systolic'), hintText: '120'))),
          const SizedBox(width: 8),
          Expanded(child: TextField(controller: _v2, keyboardType: number, decoration: InputDecoration(labelText: t('diastolic'), hintText: '80'))),
        ])
      else
        TextField(
          controller: _v1,
          keyboardType: number,
          decoration: InputDecoration(
            labelText: '${t('vital_$_kind')} · ${_unit[_kind]}',
            hintText: const {'sugar': '110', 'weight': '62.5', 'pulse': '72', 'spo2': '98'}[_kind],
          ),
        ),
      const SizedBox(height: 10),
      if (_kind == 'sugar') ...[
        Wrap(spacing: 6, children: [for (final c in _contexts) Pill(t('ctx_$c'), on: _context == c, onTap: () => setState(() => _context = c))]),
        const SizedBox(height: 10),
      ],
      Muted(t('for_whom')),
      const SizedBox(height: 6),
      ApiView(
        path: '/family',
        builder: (context, data, _) => Wrap(spacing: 6, runSpacing: 6, children: [
          for (final m in (data['members'] as List).cast<Map<String, dynamic>>())
            Pill('${m['name']}'.split(' ').first, on: _member == (m['id'] as num).toInt(), onTap: () => setState(() => _member = (m['id'] as num).toInt())),
        ]),
      ),
      const SizedBox(height: 10),
      TextField(controller: _when, keyboardType: TextInputType.datetime, decoration: InputDecoration(labelText: '${t('measured_at')} (YYYY-MM-DD HH:MM)')),
      const SizedBox(height: 10),
      TextField(controller: _notes, decoration: InputDecoration(labelText: t('notes'), hintText: 'e.g. after walk')),
      const SizedBox(height: 8),
      Muted(t('vitals_note'), size: 12),
      const SizedBox(height: 10),
      FilledButton(onPressed: _busy ? null : _save, child: Text(t('save'))),
    ]);
  }
}
