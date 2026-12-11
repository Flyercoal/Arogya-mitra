// Family profiles + caregiver-shared access.
import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'login.dart';

const _relations = ['spouse', 'child', 'parent', 'sibling', 'grandparent', 'other'];

class FamilyScreen extends StatefulWidget {
  const FamilyScreen({super.key});
  @override
  State<FamilyScreen> createState() => _FamilyScreenState();
}

class _FamilyScreenState extends State<FamilyScreen> {
  int _version = 0;
  final _phone = TextEditingController();

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  void _reload() => setState(() => _version++);

  Future<void> _run(Future<void> Function() fn) async {
    try {
      await fn();
      _reload();
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    if (app.user == null) return AmScaffold(title: t('nav_family'), children: const [NeedLogin()]);
    return AmScaffold(title: t('nav_family'), onRefresh: () async => _reload(), children: [
      Row(children: [
        Expanded(child: H2(t('family'))),
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: C.terra),
          onPressed: () async {
            final added = await showAmSheet<bool>(context, t('add_member'), (ctx) => const _MemberForm());
            if (added == true) _reload();
          },
          child: Text('+ ${t('add_member')}'),
        ),
      ]),
      ApiView(
        key: ValueKey('f$_version'),
        path: '/family',
        builder: (context, data, _) => Column(children: [
          for (final m in (data['members'] as List).cast<Map<String, dynamic>>())
            AppCard(
              child: Row(children: [
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('${m['name']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                    Muted('${m['relation']}${m['age'] != null ? ' · ${m['age']} yrs' : ''}'),
                  ]),
                ),
                if (m['relation'] != 'self')
                  OutlinedButton(onPressed: () => _run(() => app.api('/family/${m['id']}', method: 'DELETE')), child: Text(t('remove'))),
              ]),
            ),
        ]),
      ),
      H2(t('caregivers')),
      const Muted('A caregiver (e.g. a son working in another city) can see your medicine doses, latest vitals and upcoming visits — nothing else. You can remove access any time.'),
      const SizedBox(height: 8),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextField(controller: _phone, keyboardType: TextInputType.phone, decoration: InputDecoration(labelText: t('caregiver_phone'))),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: () => _run(() async {
              await app.api('/caregivers', method: 'POST', body: {'phone': _phone.text});
              _phone.clear();
            }),
            child: Text(t('add_caregiver')),
          ),
        ]),
      ),
      ApiView(
        key: ValueKey('c$_version'),
        path: '/caregivers',
        builder: (context, data, _) {
          final mine = (data['caregivers'] as List).cast<Map<String, dynamic>>();
          final caring = (data['caring_for'] as List).cast<Map<String, dynamic>>();
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            for (final c in mine)
              AppCard(
                child: Row(children: [
                  Expanded(child: Text('${c['name']}  ${c['phone']}')),
                  OutlinedButton(onPressed: () => _run(() => app.api('/caregivers/${c['id']}', method: 'DELETE')), child: Text(t('remove'))),
                ]),
              ),
            if (caring.isNotEmpty) H2(t('caring_for')),
            for (final c in caring)
              AppCard(
                color: C.cream,
                child: Row(children: [
                  Expanded(child: Text('${c['name']}', style: const TextStyle(fontWeight: FontWeight.bold))),
                  FilledButton(
                    onPressed: () => Navigator.push(
                      context,
                      MaterialPageRoute(builder: (_) => CaregiverOverview(ownerId: (c['user_id'] as num).toInt(), name: '${c['name']}')),
                    ),
                    child: Text(t('view')),
                  ),
                ]),
              ),
          ]);
        },
      ),
    ]);
  }
}

class _MemberForm extends StatefulWidget {
  const _MemberForm();
  @override
  State<_MemberForm> createState() => _MemberFormState();
}

class _MemberFormState extends State<_MemberForm> {
  final _name = TextEditingController();
  final _age = TextEditingController();
  String _relation = 'child';

  @override
  void dispose() {
    _name.dispose();
    _age.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      TextField(controller: _name, decoration: InputDecoration(labelText: t('name'))),
      const SizedBox(height: 10),
      Muted(t('relation')),
      const SizedBox(height: 6),
      Wrap(spacing: 6, runSpacing: 6, children: [for (final r in _relations) Pill(r, on: _relation == r, onTap: () => setState(() => _relation = r))]),
      const SizedBox(height: 10),
      TextField(controller: _age, keyboardType: TextInputType.number, maxLength: 3, decoration: InputDecoration(labelText: t('age'), counterText: '')),
      const SizedBox(height: 10),
      FilledButton(
        onPressed: () async {
          try {
            await app.api('/family', method: 'POST', body: {'name': _name.text, 'relation': _relation, 'age': _age.text});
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

/// What a caregiver sees for someone who shared with them.
class CaregiverOverview extends StatelessWidget {
  const CaregiverOverview({super.key, required this.ownerId, required this.name});
  final int ownerId;
  final String name;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    return Scaffold(
      appBar: AppBar(title: Text(name)),
      body: Column(children: [
        const EmergencyBanner(),
        Expanded(
          child: ApiView(
            path: '/caregivers/$ownerId/overview',
            builder: (context, v, _) {
              final adh = v['adherence'] as Map<String, dynamic>;
              final today = (v['today'] as List).cast<Map<String, dynamic>>();
              final vitals = ((v['vitals'] as List?) ?? []).cast<Map<String, dynamic>>();
              final upcoming = (v['upcoming'] as List).cast<Map<String, dynamic>>();
              return ListView(padding: const EdgeInsets.all(16), children: [
                AppCard(
                  color: C.green,
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(t('adherence_7d'), style: const TextStyle(color: C.cream, fontSize: 13)),
                    Text('${adh['rate'] ?? '—'}%', style: const TextStyle(color: Colors.white, fontSize: 30, fontFamily: 'serif')),
                    AdherenceBars(adh['days'] as List, light: true),
                  ]),
                ),
                H2(t('reminders_today')),
                if (today.isEmpty) Muted(t('no_doses')),
                for (final d in today)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text('${fmtTime(d['time'] as String)} · ${d['medicine']}${d['member_name'] != null ? ' (${d['member_name']})' : ''}'),
                    trailing: Pill('${d['status']}', tone: d['status'] == 'taken' ? 'ok' : (d['status'] == 'due' || d['status'] == 'skipped') ? 'terra' : null),
                  ),
                H2('${t('nav_vitals')} · ${t('latest')}'),
                if (vitals.isEmpty) Muted(t('no_readings')),
                for (final x in vitals)
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    title: Text('${t('vital_${x['kind']}')} · ${x['display']}'),
                    subtitle: Text('${x['member_name'] ?? ''} · ${fmtDate((x['measured_at'] as String).substring(0, 10))}'),
                    trailing: LevelChip(x['level'] as String?),
                  ),
                H2(t('upcoming')),
                if (upcoming.isEmpty) Muted(t('no_bookings')),
                for (final b in upcoming)
                  AppCard(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text('${b['clinic_name']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                      Muted('${fmtDate(b['date'] as String)} · ${fmtTime(b['time'] as String)} · ${b['patient_name']}'),
                    ]),
                  ),
              ]);
            },
          ),
        ),
      ]),
    );
  }
}
