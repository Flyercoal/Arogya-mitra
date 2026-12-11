import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';
import 'clinic.dart';
import 'login.dart';

const _tone = {'confirmed': 'ok', 'cancelled': 'terra', 'no_show': 'terra'};

class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});
  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  bool _upcoming = true;
  int _version = 0;

  void _reload() => setState(() => _version++);

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    if (app.user == null) return AmScaffold(showBar: false, children: [H1(t('nav_bookings')), const NeedLogin()]);
    return AmScaffold(showBar: false, onRefresh: () async => _reload(), children: [
      H1(t('nav_bookings')),
      Wrap(spacing: 6, children: [
        Pill(t('upcoming'), on: _upcoming, onTap: () => setState(() => _upcoming = true)),
        Pill(t('past'), on: !_upcoming, onTap: () => setState(() => _upcoming = false)),
      ]),
      const SizedBox(height: 12),
      ApiView(
        key: ValueKey(_version),
        path: '/bookings',
        builder: (context, data, reload) {
          final today = todayStr();
          var list = (data['bookings'] as List)
              .cast<Map<String, dynamic>>()
              .where((b) => _upcoming == (b['status'] == 'confirmed' && (b['date'] as String).compareTo(today) >= 0))
              .toList();
          if (_upcoming) list = list.reversed.toList();
          if (list.isEmpty) return AppCard(child: Muted(t('no_bookings')));
          return Column(children: [for (final b in list) _BookingCard(b: b, onChanged: _reload)]);
        },
      ),
    ]);
  }
}

class _BookingCard extends StatelessWidget {
  const _BookingCard({required this.b, required this.onChanged});
  final Map<String, dynamic> b;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final confirmed = b['status'] == 'confirmed';
    return AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
          Pill(t('status_${b['status']}'), tone: _tone[b['status']]),
          if (b['mode'] == 'video') Pill('🎥 ${t('video_consult')}', tone: 'mustard'),
          Muted('#${b['id']}', size: 12),
        ]),
        const SizedBox(height: 6),
        InkWell(
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ClinicScreen(id: (b['clinic_id'] as num).toInt()))),
          child: Text('${b['clinic_name']}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.bold, color: C.green)),
        ),
        Muted('${app.spec(b['specialty'] as String?)} · ${b['clinic_address'] ?? ''}'),
        const SizedBox(height: 4),
        Text('${fmtDate(b['date'] as String)} · ${fmtTime(b['time'] as String)} — ${b['patient_name']}', style: const TextStyle(fontWeight: FontWeight.bold)),
        const SizedBox(height: 10),
        Wrap(spacing: 6, runSpacing: 6, children: [
          if (confirmed && b['video_link'] != null)
            FilledButton.icon(onPressed: () => openUrl(b['video_link'] as String), icon: const Icon(Icons.videocam, size: 18), label: Text(t('join_video'))),
          if (confirmed && b['mode'] != 'video')
            OutlinedButton.icon(
              onPressed: () => openUrl('geo:${b['lat']},${b['lng']}?q=${b['lat']},${b['lng']}(${Uri.encodeComponent('${b['clinic_name']}')})'),
              icon: const Icon(Icons.directions, size: 18),
              label: Text(t('directions')),
            ),
          if (confirmed && b['clinic_phone'] != null)
            OutlinedButton.icon(onPressed: () => openUrl('tel:${b['clinic_phone']}'), icon: const Icon(Icons.call, size: 18), label: Text(t('call_clinic'))),
          if (confirmed) OutlinedButton(onPressed: () => _cancel(context, app), child: Text(t('cancel'))),
          if (b['status'] == 'completed' && b['rated'] != 1 && b['rated'] != true)
            FilledButton(
              style: FilledButton.styleFrom(backgroundColor: C.terra),
              onPressed: () => _rate(context, app),
              child: Text('★ ${t('rate_visit')}'),
            ),
        ]),
      ]),
    );
  }

  Future<void> _cancel(BuildContext context, AppState app) async {
    final t = app.t;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('cancel_booking')),
        content: Text('${b['clinic_name']}\n${fmtDate(b['date'] as String)} ${fmtTime(b['time'] as String)}'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('No')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(t('cancel'))),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await app.api('/bookings/${b['id']}/cancel', method: 'POST');
      onChanged();
    } on ApiError catch (e) {
      if (context.mounted) toast(context, e.message, error: true);
    }
  }

  Future<void> _rate(BuildContext context, AppState app) async {
    final done = await showAmSheet<bool>(context, app.t('rate_visit'), (ctx) => _RateForm(bookingId: (b['id'] as num).toInt()));
    if (done == true) onChanged();
  }
}

class _RateForm extends StatefulWidget {
  const _RateForm({required this.bookingId});
  final int bookingId;
  @override
  State<_RateForm> createState() => _RateFormState();
}

class _RateFormState extends State<_RateForm> {
  int _stars = 5;
  final _comment = TextEditingController();

  @override
  void dispose() {
    _comment.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Row(children: [
        for (var n = 1; n <= 5; n++)
          IconButton(
            onPressed: () => setState(() => _stars = n),
            icon: Icon(Icons.star, size: 36, color: n <= _stars ? C.mustard : C.line),
            tooltip: '$n stars',
          ),
      ]),
      TextField(controller: _comment, decoration: const InputDecoration(hintText: 'Comment (optional)')),
      const SizedBox(height: 12),
      FilledButton(
        onPressed: () async {
          try {
            await app.api('/bookings/${widget.bookingId}/rate', method: 'POST', body: {'stars': _stars, 'comment': _comment.text});
            if (context.mounted) Navigator.pop(context, true);
          } on ApiError catch (e) {
            if (context.mounted) toast(context, e.message, error: true);
          }
        },
        child: Text(app.t('submit')),
      ),
    ]);
  }
}
