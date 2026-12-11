import 'package:flutter/material.dart';

import '../api.dart';
import '../i18n_strings.dart';
import '../state.dart';
import '../widgets.dart';
import 'login.dart';

class ClinicScreen extends StatefulWidget {
  const ClinicScreen({super.key, required this.id});
  final int id;
  @override
  State<ClinicScreen> createState() => _ClinicScreenState();
}

class _ClinicScreenState extends State<ClinicScreen> {
  String _date = todayStr();
  String? _time;
  int _slotsVersion = 0; // bump to reload slots after booking

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final loc = app.location;
    final qs = loc == null ? '' : '?lat=${loc.lat}&lng=${loc.lng}';
    return Scaffold(
      appBar: AppBar(),
      body: Column(children: [
        const EmergencyBanner(),
        Expanded(
          child: ApiView(
            path: '/clinics/${widget.id}$qs',
            builder: (context, data, reload) => RefreshIndicator(
              onRefresh: reload,
              child: ListView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 40),
                children: _body(context, app, data['clinic'] as Map<String, dynamic>),
              ),
            ),
          ),
        ),
      ]),
    );
  }

  List<Widget> _body(BuildContext context, AppState app, Map<String, dynamic> c) {
    final t = app.t;
    final days = (c['days'] as List).cast<num>().map((n) => n.toInt()).toList();
    final langs = (c['languages'] as List).cast<String>();
    final insurance = (c['insurance'] as List).cast<String>();
    final fee = (c['fee'] as num?) ?? 0;
    final dates = [for (var i = 0; i < 14; i++) addDays(todayStr(), i)];
    return [
      Eyebrow(app.spec(c['specialty'] as String?)),
      H1(c['name'] as String),
      Wrap(spacing: 4, runSpacing: 4, children: [
        if (c['verified'] == true) Pill('✓ ${t('verified')}', tone: 'ok'),
        if (c['rating'] != null) Pill('★ ${c['rating']} (${c['rating_count']})'),
        if (c['distance_km'] != null) Pill('${c['distance_km']} ${t('km_away')}'),
      ]),
      const SizedBox(height: 10),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${c['doctor_name'] ?? ''}', style: const TextStyle(fontWeight: FontWeight.bold)),
          if (c['qualifications'] != null) Muted('${c['qualifications']}'),
          if (c['registration_no'] != null) Muted('Reg. ${c['registration_no']}'),
          const SizedBox(height: 6),
          Text('${t('fee')}: ${fee > 0 ? '₹$fee' : t('free')} (at clinic)'),
          Text('${t('hours')}: ${fmtTime(c['open_time'] as String)} – ${fmtTime(c['close_time'] as String)}'),
          Muted(days.map((d) => kDays[d]).join(', ')),
          const SizedBox(height: 6),
          Text('${t('languages_spoken')}: ${langs.map((l) => kSpokenLangNames[l] ?? l).join(', ')}'),
          if (insurance.isNotEmpty) Text('${t('insurance')}: ${insurance.join(', ')}'),
          if (c['address'] != null) Padding(padding: const EdgeInsets.only(top: 6), child: Muted('${c['address']}')),
          const SizedBox(height: 10),
          Wrap(spacing: 6, runSpacing: 6, children: [
            if (c['phone'] != null)
              OutlinedButton.icon(onPressed: () => openUrl('tel:${c['phone']}'), icon: const Icon(Icons.call, size: 18), label: Text(t('call_clinic'))),
            OutlinedButton.icon(
              onPressed: () => openUrl('geo:${c['lat']},${c['lng']}?q=${c['lat']},${c['lng']}(${Uri.encodeComponent(c['name'] as String)})'),
              icon: const Icon(Icons.directions, size: 18),
              label: Text(t('directions')),
            ),
          ]),
        ]),
      ),
      H2(t('book_slot')),
      SizedBox(
        height: 64,
        child: ListView(scrollDirection: Axis.horizontal, children: [
          for (final d in dates)
            Padding(
              padding: const EdgeInsets.only(right: 6),
              child: Opacity(
                opacity: days.contains(dow(d)) ? 1 : 0.4,
                child: Material(
                  color: d == _date ? C.green : Colors.white,
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10), side: BorderSide(color: d == _date ? C.green : C.line)),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(10),
                    onTap: () => setState(() {
                      _date = d;
                      _time = null;
                    }),
                    child: SizedBox(
                      width: 56,
                      child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Text(kDays[dow(d)], style: TextStyle(fontSize: 11, color: d == _date ? C.cream : C.muted)),
                        Text('${DateTime.parse(d).day}', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: d == _date ? Colors.white : C.ink)),
                      ]),
                    ),
                  ),
                ),
              ),
            ),
        ]),
      ),
      const SizedBox(height: 10),
      ApiView(
        key: ValueKey('$_date-$_slotsVersion'),
        path: '/clinics/${c['id']}/slots?date=$_date',
        builder: (context, s, _) {
          if (s['open'] != true) return Padding(padding: const EdgeInsets.only(bottom: 12), child: Muted('${s['reason'] ?? t('no_slots')}'));
          final slots = (s['slots'] as List).cast<Map<String, dynamic>>();
          if (slots.isEmpty) return Muted(t('no_slots'));
          return Wrap(spacing: 6, runSpacing: 6, children: [
            for (final sl in slots)
              _SlotButton(
                label: fmtTime(sl['time'] as String),
                available: sl['available'] == true,
                selected: _time == sl['time'],
                onTap: () => setState(() => _time = sl['time'] as String),
              ),
          ]);
        },
      ),
      const SizedBox(height: 14),
      if (app.isPatient)
        FilledButton(
          style: FilledButton.styleFrom(backgroundColor: C.terra),
          onPressed: _time == null ? null : () => _openBooking(context, app, c),
          child: Text('${t('book')}${_time != null ? ' · ${fmtTime(_time!)}' : ''}'),
        )
      else
        FilledButton(
          onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen())),
          child: Text(t('login_to_book')),
        ),
    ];
  }

  Future<void> _openBooking(BuildContext context, AppState app, Map<String, dynamic> c) async {
    final booking = await showAmSheet<Map<String, dynamic>>(
      context,
      app.t('confirm_booking'),
      (ctx) => _BookingForm(clinic: c, date: _date, time: _time!),
    );
    if (!mounted) return;
    setState(() {
      _slotsVersion++;
      if (booking != null) _time = null;
    });
    if (booking != null && context.mounted) _showConfirmed(context, app, c, booking);
  }

  void _showConfirmed(BuildContext context, AppState app, Map<String, dynamic> c, Map<String, dynamic> b) {
    final t = app.t;
    showAmSheet<void>(context, t('booking_confirmed'), (ctx) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('✅ #${b['id']} · ${b['patient_name']}', style: const TextStyle(fontSize: 17)),
          Text(c['name'] as String),
          Text('${fmtDate(b['date'] as String)} · ${fmtTime(b['time'] as String)}', style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 10),
          AppCard(color: C.cream, child: Text('📱 ${t('sms_whatsapp_sent')}')),
          if (b['video_link'] != null)
            FilledButton.icon(onPressed: () => openUrl(b['video_link'] as String), icon: const Icon(Icons.videocam), label: Text(t('join_video'))),
          const SizedBox(height: 8),
          OutlinedButton(onPressed: () => Navigator.pop(ctx), child: const Text('OK')),
        ]));
  }
}

class _SlotButton extends StatelessWidget {
  const _SlotButton({required this.label, required this.available, required this.selected, required this.onTap});
  final String label;
  final bool available;
  final bool selected;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) {
    return Opacity(
      opacity: available ? 1 : 0.3,
      child: Material(
        color: selected ? C.terra : Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8), side: BorderSide(color: selected ? C.terra : C.line)),
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: available ? onTap : null,
          child: SizedBox(
            width: 78,
            height: 36,
            child: Center(
              child: Text(label,
                  style: TextStyle(
                    fontSize: 12,
                    color: selected ? Colors.white : C.ink,
                    decoration: available ? null : TextDecoration.lineThrough,
                  )),
            ),
          ),
        ),
      ),
    );
  }
}

/// Who is it for, in person or video, reason → POST /bookings. Pops with the booking.
class _BookingForm extends StatefulWidget {
  const _BookingForm({required this.clinic, required this.date, required this.time});
  final Map<String, dynamic> clinic;
  final String date;
  final String time;
  @override
  State<_BookingForm> createState() => _BookingFormState();
}

class _BookingFormState extends State<_BookingForm> {
  int? _member; // null = self
  String _mode = 'in_person';
  final _reason = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _book() async {
    final app = AppScope.read(context);
    setState(() => _busy = true);
    try {
      final r = await app.api('/bookings', method: 'POST', body: {
        'clinic_id': widget.clinic['id'],
        'date': widget.date,
        'time': widget.time,
        'mode': _mode,
        'reason': _reason.text,
        if (_member != null) 'member_id': _member,
      });
      if (mounted) Navigator.pop(context, r['booking'] as Map<String, dynamic>);
    } on ApiError catch (e) {
      if (!mounted) return;
      toast(context, e.message, error: true);
      if (e.status == 409) Navigator.pop(context);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Text(widget.clinic['name'] as String, style: const TextStyle(fontWeight: FontWeight.bold)),
      Text('${fmtDate(widget.date)} · ${fmtTime(widget.time)}'),
      const SizedBox(height: 12),
      Muted(t('booking_for')),
      const SizedBox(height: 6),
      ApiView(
        path: '/family',
        builder: (context, data, _) => Wrap(spacing: 6, runSpacing: 6, children: [
          for (final m in (data['members'] as List).cast<Map<String, dynamic>>())
            Pill(
              '${m['name']} (${m['relation']})',
              on: _member == (m['relation'] == 'self' ? null : (m['id'] as num).toInt()),
              onTap: () => setState(() => _member = m['relation'] == 'self' ? null : (m['id'] as num).toInt()),
            ),
        ]),
      ),
      const SizedBox(height: 12),
      if (widget.clinic['video_consult'] == true) ...[
        Wrap(spacing: 6, children: [
          Pill('🏥 ${t('in_person')}', on: _mode == 'in_person', onTap: () => setState(() => _mode = 'in_person')),
          Pill('🎥 ${t('video_consult')}', on: _mode == 'video', onTap: () => setState(() => _mode = 'video')),
        ]),
        const SizedBox(height: 12),
      ],
      TextField(controller: _reason, maxLength: 300, decoration: InputDecoration(labelText: t('reason_optional'))),
      FilledButton(
        style: FilledButton.styleFrom(backgroundColor: C.terra),
        onPressed: _busy ? null : _book,
        child: Text(_busy ? '…' : t('confirm_booking')),
      ),
    ]);
  }
}
