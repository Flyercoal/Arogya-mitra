import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'login.dart';
import 'vitals.dart';

const _meals = ['before', 'after', 'with', 'any'];
const _quickTimes = ['07:00', '08:00', '09:00', '13:00', '14:00', '18:00', '20:00', '21:00', '22:00'];

class RemindersScreen extends StatefulWidget {
  const RemindersScreen({super.key});
  @override
  State<RemindersScreen> createState() => _RemindersScreenState();
}

class _RemindersScreenState extends State<RemindersScreen> {
  int _version = 0;
  void _reload() => setState(() => _version++);

  Future<void> _log(AppState app, Map<String, dynamic> d, String status) async {
    try {
      await app.api('/reminders/${d['reminder_id']}/log', method: 'POST', body: {'date': d['date'], 'time': d['time'], 'status': status});
      _reload();
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Future<void> _edit(AppState app, [Map<String, dynamic>? r]) async {
    final saved = await showAmSheet<bool>(context, r == null ? app.t('add_reminder') : app.t('edit'), (ctx) => _ReminderForm(initial: r));
    if (saved == true) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    if (app.user == null) return AmScaffold(showBar: false, children: [H1(t('reminders_today')), const NeedLogin()]);
    return AmScaffold(showBar: false, onRefresh: () async => _reload(), children: [
      Row(children: [
        Expanded(child: H1(t('reminders_today'))),
        FilledButton(style: FilledButton.styleFrom(backgroundColor: C.terra), onPressed: () => _edit(app), child: Text('+ ${t('add_reminder')}')),
      ]),
      ApiView(
        key: ValueKey('today$_version'),
        path: '/reminders/today',
        builder: (context, data, _) {
          final doses = (data['doses'] as List).cast<Map<String, dynamic>>();
          return AppCard(
            child: doses.isEmpty
                ? Muted(t('no_doses'))
                : Column(children: [for (final d in doses) _doseRow(app, d)]),
          );
        },
      ),
      ApiView(
        key: ValueKey('adh$_version'),
        path: '/reminders/adherence',
        builder: (context, a, _) => AppCard(
          color: C.green,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Eyebrow(t('adherence_7d'), color: C.mustard),
            Text('${a['rate'] ?? '—'}%', style: const TextStyle(fontSize: 34, fontFamily: 'serif', color: Colors.white)),
            Text('${a['taken']} / ${a['scheduled']}', style: const TextStyle(fontSize: 12, color: C.cream)),
            const SizedBox(height: 8),
            AdherenceBars(a['days'] as List, light: true),
          ]),
        ),
      ),
      AppCard(
        color: C.cream,
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const VitalsScreen())),
        child: Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('❤️ ${t('vitals_title')}', style: const TextStyle(fontWeight: FontWeight.bold, color: C.green)),
              Muted('${t('vital_bp')} · ${t('vital_sugar')} · ${t('vital_weight')}'),
            ]),
          ),
          const Icon(Icons.chevron_right, color: C.muted),
        ]),
      ),
      H2(t('all_reminders')),
      ApiView(
        key: ValueKey('all$_version'),
        path: '/reminders',
        builder: (context, data, _) {
          final list = (data['reminders'] as List).cast<Map<String, dynamic>>();
          return Column(children: [
            for (final r in list)
              Opacity(
                opacity: r['active'] == true ? 1 : 0.55,
                child: AppCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${r['medicine']}  ${r['dose'] ?? ''}', style: const TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                    Muted('${r['member_name'] ?? ''} · ${t('meal_${r['meal']}')}'),
                    const SizedBox(height: 6),
                    Wrap(spacing: 4, runSpacing: 4, children: [for (final x in (r['times'] as List).cast<String>()) Pill(fmtTime(x))]),
                    const SizedBox(height: 6),
                    Wrap(spacing: 6, children: [
                      OutlinedButton(onPressed: () => _edit(app, r), child: Text(t('edit'))),
                      OutlinedButton(
                        onPressed: () async {
                          await app.api('/reminders/${r['id']}', method: 'PATCH', body: {'active': r['active'] != true});
                          _reload();
                        },
                        child: Text(r['active'] == true ? t('pause') : t('resume')),
                      ),
                      OutlinedButton(
                        onPressed: () async {
                          await app.api('/reminders/${r['id']}', method: 'DELETE');
                          _reload();
                        },
                        child: Text(t('delete')),
                      ),
                    ]),
                  ]),
                ),
              ),
          ]);
        },
      ),
      const Muted('🔔 Medicine alarms on the phone are in the Expo app for now; this app shows them in the list above.', size: 12),
    ]);
  }

  Widget _doseRow(AppState app, Map<String, dynamic> d) {
    final t = app.t;
    final status = d['status'] as String;
    final due = status == 'due';
    return Container(
      color: due ? C.terraSoft : null,
      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          SizedBox(width: 80, child: Text(fmtTime(d['time'] as String), style: const TextStyle(fontSize: 17, fontFamily: 'serif', color: C.green))),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('${d['medicine']} ${d['dose'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.bold)),
              Muted('${t('meal_${d['meal']}')}${d['member_name'] != null ? ' · ${d['member_name']}' : ''}'),
            ]),
          ),
          if (status == 'taken') Pill('✓ ${t('taken')}', tone: 'ok'),
          if (status == 'skipped') Pill(t('skipped'), tone: 'terra'),
          if (due) Pill(t('due_now'), tone: 'terra'),
          if (status == 'snoozed') Pill(t('snoozed'), tone: 'mustard'),
        ]),
        if (status != 'taken' && status != 'skipped')
          Padding(
            padding: const EdgeInsets.only(left: 80, top: 6),
            child: Wrap(spacing: 6, children: [
              FilledButton(onPressed: () => _log(app, d, 'taken'), child: Text('✓ ${t('taken')}')),
              if (due) OutlinedButton(onPressed: () => _log(app, d, 'snoozed'), child: Text(t('snooze'))),
              OutlinedButton(onPressed: () => _log(app, d, 'skipped'), child: Text(t('skip'))),
            ]),
          ),
      ]),
    );
  }
}

class _ReminderForm extends StatefulWidget {
  const _ReminderForm({this.initial});
  final Map<String, dynamic>? initial;
  @override
  State<_ReminderForm> createState() => _ReminderFormState();
}

class _ReminderFormState extends State<_ReminderForm> {
  late final TextEditingController _medicine = TextEditingController(text: widget.initial?['medicine'] as String? ?? '');
  late final TextEditingController _dose = TextEditingController(text: widget.initial?['dose'] as String? ?? '');
  late final TextEditingController _end = TextEditingController(text: widget.initial?['end_date'] as String? ?? '');
  late final TextEditingController _notes = TextEditingController(text: widget.initial?['notes'] as String? ?? '');
  final _custom = TextEditingController();
  late String _meal = widget.initial?['meal'] as String? ?? 'after';
  late List<String> _times = ((widget.initial?['times'] as List?)?.cast<String>() ?? ['08:00']).toList();
  late int? _member = (widget.initial?['member_id'] as num?)?.toInt();
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_medicine, _dose, _end, _notes, _custom]) {
      c.dispose();
    }
    super.dispose();
  }

  void _toggle(String tm) => setState(() {
        _times = _times.contains(tm) ? (_times.where((x) => x != tm).toList()) : ([..._times, tm]..sort());
      });

  Future<void> _save() async {
    final app = AppScope.read(context);
    setState(() => _busy = true);
    final body = {
      'medicine': _medicine.text.trim(),
      'dose': _dose.text.trim(),
      'meal': _meal,
      'times': _times,
      'member_id': _member,
      'end_date': _end.text.trim().isEmpty ? null : _end.text.trim(),
      'notes': _notes.text.trim(),
      if (widget.initial == null) 'start_date': todayStr(),
    };
    try {
      if (widget.initial == null) {
        await app.api('/reminders', method: 'POST', body: body);
      } else {
        await app.api('/reminders/${widget.initial!['id']}', method: 'PATCH', body: body);
      }
      if (mounted) Navigator.pop(context, true);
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
    final allTimes = {..._quickTimes, ..._times}.toList()..sort();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(controller: _medicine, decoration: InputDecoration(labelText: t('medicine'), hintText: 'e.g. Metformin')),
      const SizedBox(height: 10),
      TextField(controller: _dose, decoration: InputDecoration(labelText: t('dose'), hintText: 'e.g. 500 mg / 1 tablet')),
      const SizedBox(height: 10),
      Muted(t('meal')),
      const SizedBox(height: 6),
      Wrap(spacing: 6, runSpacing: 6, children: [for (final m in _meals) Pill(t('meal_$m'), on: _meal == m, onTap: () => setState(() => _meal = m))]),
      const SizedBox(height: 10),
      Muted(t('times')),
      const SizedBox(height: 6),
      Wrap(spacing: 6, runSpacing: 6, children: [for (final tm in allTimes) Pill(fmtTime(tm), on: _times.contains(tm), onTap: () => _toggle(tm))]),
      const SizedBox(height: 8),
      Row(children: [
        Expanded(child: TextField(controller: _custom, keyboardType: TextInputType.datetime, decoration: const InputDecoration(hintText: 'Other time HH:MM'))),
        const SizedBox(width: 6),
        OutlinedButton(
          onPressed: () {
            final m = RegExp(r'^(\d{1,2}):(\d{2})$').firstMatch(_custom.text.trim());
            if (m == null || int.parse(m[1]!) > 23 || int.parse(m[2]!) > 59) {
              toast(context, 'Use 24-hour HH:MM, e.g. 19:30', error: true);
              return;
            }
            _toggle('${m[1]!.padLeft(2, '0')}:${m[2]}');
            _custom.clear();
          },
          child: Text('+ ${t('add_time')}'),
        ),
      ]),
      const SizedBox(height: 10),
      Muted(t('for_whom')),
      const SizedBox(height: 6),
      ApiView(
        path: '/family',
        builder: (context, data, _) {
          final members = (data['members'] as List).cast<Map<String, dynamic>>();
          final selfId = (members.firstWhere((m) => m['relation'] == 'self', orElse: () => members.first)['id'] as num).toInt();
          final current = _member ?? selfId;
          return Wrap(spacing: 6, runSpacing: 6, children: [
            for (final m in members)
              Pill('${m['name']}', on: current == (m['id'] as num).toInt(), onTap: () => setState(() => _member = (m['id'] as num).toInt())),
          ]);
        },
      ),
      const SizedBox(height: 10),
      TextField(controller: _end, decoration: InputDecoration(labelText: '${t('end_date')} (YYYY-MM-DD)')),
      const SizedBox(height: 10),
      TextField(controller: _notes, decoration: InputDecoration(labelText: t('notes'))),
      const SizedBox(height: 8),
      const Muted('Enter the medicine exactly as prescribed. ArogyaMitra never suggests medicines or doses.', size: 12),
      const SizedBox(height: 10),
      FilledButton(onPressed: _busy || _times.isEmpty ? null : _save, child: Text(t('save'))),
    ]);
  }
}
