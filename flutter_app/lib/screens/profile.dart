import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api.dart';
import '../i18n_strings.dart';
import '../state.dart';
import '../widgets.dart';
import 'ai.dart';
import 'family.dart';
import 'login.dart';
import 'notifications.dart';
import 'premium.dart';
import 'server.dart';
import 'vitals.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});
  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  int? _nps;
  bool _npsDone = false;

  Future<void> _patch(AppState app, Map<String, dynamic> body) async {
    try {
      final r = await app.api('/me', method: 'PATCH', body: body);
      app.setUser(r['user'] as Map<String, dynamic>);
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Future<void> _deleteAccount(AppState app) async {
    final t = app.t;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(t('delete_account')),
        content: Text(t('delete_confirm')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('No')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(t('delete'), style: const TextStyle(color: C.terra))),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await app.api('/me', method: 'DELETE');
      await app.logout();
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    }
  }

  Widget _link(String icon, String label, Widget Function() page) => ListTile(
        contentPadding: EdgeInsets.zero,
        leading: Text(icon, style: const TextStyle(fontSize: 20)),
        title: Text(label),
        trailing: const Icon(Icons.chevron_right, color: C.muted),
        onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => page())),
      );

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    final t = app.t;
    final u = app.user;

    final settings = AppCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        H2(t('settings')),
        Muted(t('language')),
        const SizedBox(height: 6),
        Wrap(spacing: 6, runSpacing: 6, children: [
          for (final l in kUiLangs) Pill(l['name']!, on: app.lang == l['code'], onTap: () => app.setLang(l['code']!)),
        ]),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: Text(t('large_text')),
          value: app.largeText,
          activeColor: C.green,
          onChanged: (_) => app.toggleLarge(),
        ),
        _link('🖥️', '${t('server_url')} · ${app.api.baseUrl}', () => const ServerScreen()),
      ]),
    );

    if (u == null) {
      return AmScaffold(showBar: false, children: [H1(t('nav_profile')), const NeedLogin(), settings]);
    }
    if (u['role'] != 'patient') {
      return AmScaffold(showBar: false, children: [
        H1('${u['name']}'),
        AppCard(
          color: C.cream,
          child: Text('The Android app is for patients and families. Clinic and admin tools are on the website: '
              '${app.api.baseUrl}/${u['role'] == 'clinic' ? 'portal' : 'admin'}'),
        ),
        settings,
        OutlinedButton(onPressed: app.logout, child: Text(t('nav_logout'))),
      ]);
    }

    final premium = u['premium'] == true;
    return AmScaffold(showBar: false, onRefresh: app.refreshUser, children: [
      H1('${u['name']}'),
      Muted('${u['phone']}${premium ? ' · ⭐ Premium' : ''}'),
      const SizedBox(height: 12),
      AppCard(
        child: Column(children: [
          _link('❤️', t('vitals_title'), () => const VitalsScreen()),
          _link('👪', t('nav_family'), () => const FamilyScreen()),
          _link('⭐', '${t('premium')}${premium ? ' ✓' : ''}', () => const PremiumScreen()),
          _link('📨', t('nav_notifications'), () => const NotificationsScreen()),
          _link('✨', t('nav_ai'), () => const AiScreen()),
        ]),
      ),
      AppCard(
        color: C.green,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Eyebrow('Referral beats', color: C.mustard),
          Text(t('referral_code'), style: const TextStyle(color: C.cream, fontSize: 13)),
          Text('${u['referral_code']}', style: const TextStyle(color: Colors.white, fontSize: 26, fontFamily: 'serif', letterSpacing: 3)),
          const SizedBox(height: 6),
          Text(t('referral_desc'), style: const TextStyle(color: C.cream, fontSize: 13)),
          const SizedBox(height: 8),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: C.terra),
            onPressed: () {
              Clipboard.setData(ClipboardData(
                  text: 'Join me on ArogyaMitra — find verified clinics & never miss a dose. '
                      'Use my code ${u['referral_code']} for 30 days of free Premium.'));
              toast(context, 'Invite copied — paste it in WhatsApp or SMS.');
            },
            child: const Text('Copy invite'),
          ),
        ]),
      ),
      settings,
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const H2('Notifications & privacy'),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(t('sms_reminders')),
            value: u['sms_reminders'] == true,
            activeColor: C.green,
            onChanged: (v) => _patch(app, {'sms_reminders': v}),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(t('whatsapp_updates')),
            value: u['whatsapp_opt_in'] == true,
            activeColor: C.green,
            onChanged: (v) => _patch(app, {'whatsapp_opt_in': v}),
          ),
          SwitchListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(t('ai_consent_setting')),
            value: u['ai_consent'] == true,
            activeColor: C.green,
            onChanged: (v) => _patch(app, {'ai_consent': v}),
          ),
          Muted(t('privacy_note'), size: 12),
          const SizedBox(height: 8),
          Muted('${t('export_data')}: website → ${t('nav_profile')}', size: 12),
          const SizedBox(height: 6),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: C.terra), onPressed: () => _deleteAccount(app), child: Text(t('delete_account'))),
        ]),
      ),
      AppCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(t('nps_q'), style: const TextStyle(fontWeight: FontWeight.bold)),
          const SizedBox(height: 8),
          if (_npsDone)
            Text(t('thanks'))
          else ...[
            Wrap(spacing: 4, runSpacing: 4, children: [
              for (var i = 0; i <= 10; i++)
                Pill('$i', on: _nps == i, onTap: () => setState(() => _nps = i)),
            ]),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: _nps == null
                  ? null
                  : () async {
                      try {
                        await app.api('/nps', method: 'POST', body: {'score': _nps});
                      } on ApiError {
                        // feedback is optional
                      }
                      setState(() => _npsDone = true);
                    },
              child: Text(t('submit')),
            ),
          ],
        ]),
      ),
      OutlinedButton(onPressed: app.logout, child: Text(t('nav_logout'))),
      const SizedBox(height: 12),
      Center(child: Muted('ArogyaMitra AI · “${t('tagline')}”', size: 11)),
    ]);
  }
}
