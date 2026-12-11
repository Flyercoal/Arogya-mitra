// Family Premium (₹149/yr): family calendar + health records.
// [MOCK PAYMENT] — subscribing records a mock payment; Razorpay/UPI would plug in here.
import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'login.dart';

const _recordKinds = ['note', 'prescription', 'lab', 'vaccination'];

class PremiumScreen extends StatefulWidget {
  const PremiumScreen({super.key});
  @override
  State<PremiumScreen> createState() => _PremiumScreenState();
}

class _PremiumScreenState extends State<PremiumScreen> {
  bool _calendar = true;
  int _version = 0;

  Future<void> _buy(AppState app) async {
    final t = app.t;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('premium')),
        content: Text('₹${app.meta?['premium_price'] ?? 149} / year — demo payment (no money is charged).'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: Text(t('cancel'))),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Pay (mock)')),
        ],
      ),
    );
    if (ok != true) return;
    try {
      final r = await app.api('/premium/subscribe', method: 'POST');
      app.setUser(r['user'] as Map<String, dynamic>);
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final u = app.user;
    if (u == null) return AmScaffold(title: t('premium'), children: const [NeedLogin()]);
    final premium = u['premium'] == true;
    return AmScaffold(title: t('premium'), onRefresh: () async => setState(() => _version++), children: [
      AppCard(
        color: C.green,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Eyebrow(t('premium'), color: C.mustard),
          Text(t('premium_desc'), style: const TextStyle(color: C.cream)),
          const SizedBox(height: 8),
          if (premium)
            Text('⭐ ${t('premium_active')} ${fmtDate(u['premium_until'] as String)}', style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold))
          else
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: C.terra),
              onPressed: () => _buy(app),
              child: Text(t('buy_premium')),
            ),
        ]),
      ),
      if (!premium)
        const AppCard(
          color: C.cream,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            H2('What you get'),
            Text("📅 One calendar for every family member's visits and medicines"),
            Text('📁 Prescriptions, lab reports and vaccination notes in one place'),
            Text('👪 Works with caregiver sharing'),
          ]),
        )
      else ...[
        Wrap(spacing: 6, children: [
          Pill('📅 ${t('calendar')}', on: _calendar, onTap: () => setState(() => _calendar = true)),
          Pill('📁 ${t('records')}', on: !_calendar, onTap: () => setState(() => _calendar = false)),
        ]),
        const SizedBox(height: 12),
        if (_calendar)
          ApiView(
            key: ValueKey('cal$_version'),
            path: '/calendar',
            builder: (context, data, _) {
              final today = todayStr();
              final days = (data['days'] as List)
                  .cast<Map<String, dynamic>>()
                  .where((d) => (d['bookings'] as List).isNotEmpty || (d['records'] as List).isNotEmpty || d['date'] == today);
              return Column(children: [
                for (final d in days)
                  AppCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${d['date'] == today ? 'Today · ' : ''}${fmtDate(d['date'] as String)}', style: const TextStyle(fontWeight: FontWeight.bold, color: C.green)),
                      for (final b in (d['bookings'] as List)) Text('🩺 ${fmtTime(b['time'] as String)} ${b['clinic_name']} — ${b['patient_name']}'),
                      for (final h in (d['records'] as List)) Text('📁 ${h['title']}'),
                      if ((d['doses'] as List).isNotEmpty)
                        Muted('💊 ${(d['doses'] as List).length} doses · ${(d['doses'] as List).map((x) => x['medicine']).toSet().join(', ')}'),
                    ]),
                  ),
              ]);
            },
          )
        else ...[
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.terra),
              onPressed: () async {
                final added = await showAmSheet<bool>(context, t('add_record'), (ctx) => const _RecordForm());
                if (added == true) setState(() => _version++);
              },
              child: Text('+ ${t('add_record')}'),
            ),
          ),
          const SizedBox(height: 12),
          ApiView(
            key: ValueKey('rec$_version'),
            path: '/records',
            builder: (context, data, _) => Column(children: [
              for (final h in (data['records'] as List).cast<Map<String, dynamic>>())
                AppCard(
                  child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text('${h['title']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                        Muted('${h['kind']} · ${fmtDate(h['date'] as String)}${h['member_name'] != null ? ' · ${h['member_name']}' : ''}'),
                        if (h['notes'] != null) Text('${h['notes']}', style: const TextStyle(fontSize: 13)),
                      ]),
                    ),
                    OutlinedButton(
                      onPressed: () async {
                        await app.api('/records/${h['id']}', method: 'DELETE');
                        setState(() => _version++);
                      },
                      child: Text(t('delete')),
                    ),
                  ]),
                ),
            ]),
          ),
        ],
      ],
    ]);
  }
}

class _RecordForm extends StatefulWidget {
  const _RecordForm();
  @override
  State<_RecordForm> createState() => _RecordFormState();
}

class _RecordFormState extends State<_RecordForm> {
  final _title = TextEditingController();
  final _date = TextEditingController(text: todayStr());
  final _notes = TextEditingController();
  String _kind = 'note';

  @override
  void dispose() {
    for (final c in [_title, _date, _notes]) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(controller: _title, maxLength: 120, decoration: InputDecoration(labelText: t('title'), counterText: '')),
      const SizedBox(height: 10),
      Wrap(spacing: 6, runSpacing: 6, children: [for (final k in _recordKinds) Pill(k, on: _kind == k, onTap: () => setState(() => _kind = k))]),
      const SizedBox(height: 10),
      TextField(controller: _date, decoration: InputDecoration(labelText: '${t('date')} (YYYY-MM-DD)')),
      const SizedBox(height: 10),
      TextField(controller: _notes, maxLines: 3, decoration: InputDecoration(labelText: t('notes'))),
      const SizedBox(height: 10),
      FilledButton(
        onPressed: () async {
          try {
            await app.api('/records', method: 'POST', body: {'title': _title.text, 'kind': _kind, 'date': _date.text.trim(), 'notes': _notes.text});
            if (context.mounted) Navigator.pop(context, true);
          } on ApiError catch (e) {
            if (context.mounted) toast(context, e.message, error: true);
          }
        },
        child: Text(t('save')),
      ),
    ]);
  }
}
