import 'package:flutter/material.dart';

import '../api.dart';
import '../i18n_strings.dart';
import '../state.dart';
import '../widgets.dart';

const _demo = [
  ['Riya (patient, Premium)', '9000000002', 'patient123'],
  ['Aman (caregiver)', '9000000004', 'care123'],
];

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});
  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  bool _register = false;
  bool _agree = false;
  bool _busy = false;
  final _name = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();
  final _referral = TextEditingController();
  final _otp = TextEditingController();
  final _email = TextEditingController();
  String? _lang;
  Map<String, dynamic>? _otpInfo; // {channel, demo_code}
  String? _otpPhone;
  String? _otpEmail;

  @override
  void dispose() {
    for (final c in [_name, _phone, _password, _referral, _otp, _email]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _sendOtp() async {
    final app = AppScope.read(context);
    setState(() => _busy = true);
    try {
      final r = await app.api('/auth/otp', method: 'POST', body: {'phone': _phone.text, 'email': _email.text.trim()});
      _otp.clear();
      setState(() {
        _otpInfo = Map<String, dynamic>.from(r as Map);
        _otpPhone = _phone.text;
        _otpEmail = _email.text.trim();
      });
    } on ApiError catch (e) {
      if (mounted) toast(context, e.message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submit([String? phone, String? password]) async {
    if (_register && phone == null && _otpInfo == null) return _sendOtp();
    final app = AppScope.read(context);
    setState(() => _busy = true);
    try {
      final r = (_register && phone == null)
          ? await app.api('/auth/register', method: 'POST', body: {
              'name': _name.text,
              'phone': _otpPhone ?? _phone.text,
              'email': _otpEmail ?? _email.text.trim(),
              'otp': _otp.text.trim(),
              'password': _password.text,
              'referral_code': _referral.text.trim().isEmpty ? null : _referral.text.trim(),
              'lang': _lang ?? app.lang,
              'role': 'patient',
            })
          : await app.api('/auth/login', method: 'POST', body: {'phone': phone ?? _phone.text, 'password': password ?? _password.text});
      await app.login(r);
      if (mounted) Navigator.pop(context);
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
    return AmScaffold(title: 'ArogyaMitra', children: [
      H1(_register ? t('register') : t('login')),
      Wrap(spacing: 6, children: [
        Pill(t('login'), on: !_register, onTap: () => setState(() => _register = false)),
        Pill(t('register'), on: _register, onTap: () => setState(() => _register = true)),
      ]),
      const SizedBox(height: 14),
      if (_register) ...[
        TextField(controller: _name, decoration: InputDecoration(labelText: t('your_name'))),
        const SizedBox(height: 12),
      ],
      TextField(controller: _phone, readOnly: _register && _otpInfo != null, keyboardType: TextInputType.phone, maxLength: 14, decoration: InputDecoration(labelText: t('phone'), hintText: '10-digit mobile', counterText: '')),
      const SizedBox(height: 12),
      if (_register) ...[
        TextField(
          controller: _email,
          readOnly: _otpInfo != null,
          keyboardType: TextInputType.emailAddress,
          autocorrect: false,
          autofillHints: const [AutofillHints.email],
          decoration: InputDecoration(labelText: t('your_email'), hintText: 'name@gmail.com'),
        ),
        const SizedBox(height: 12),
      ],
      TextField(controller: _password, obscureText: true, decoration: InputDecoration(labelText: t('password'))),
      const SizedBox(height: 12),
      if (_register) ...[
        Muted(t('language')),
        const SizedBox(height: 6),
        Wrap(spacing: 6, runSpacing: 6, children: [
          for (final l in kUiLangs) Pill(l['name']!, on: (_lang ?? app.lang) == l['code'], onTap: () => setState(() => _lang = l['code'])),
        ]),
        const SizedBox(height: 12),
        TextField(controller: _referral, textCapitalization: TextCapitalization.characters, decoration: InputDecoration(labelText: t('referral_optional'))),
        CheckboxListTile(
          value: _agree,
          onChanged: (v) => setState(() => _agree = v ?? false),
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: EdgeInsets.zero,
          activeColor: C.green,
          title: Text('I agree to the privacy policy. ${t('privacy_note')}', style: const TextStyle(fontSize: 13)),
        ),
        if (_otpInfo != null) ...[
          Text(
            _otpInfo!['channel'] == 'email'
                ? '${t('otp_sent')} $_otpEmail. ${t('otp_check_spam')}'
                : '${t('demo_otp')} ${_otpInfo!['demo_code']}',
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _otp,
            autofocus: true,
            keyboardType: TextInputType.number,
            maxLength: 6,
            autofillHints: const [AutofillHints.oneTimeCode],
            decoration: InputDecoration(labelText: t('otp_code'), counterText: ''),
          ),
          Row(children: [
            TextButton(onPressed: _busy ? null : _sendOtp, child: Text(t('resend_otp'))),
            TextButton(
              onPressed: () => setState(() {
                _otpInfo = null;
                _otpPhone = null;
                _otpEmail = null;
                _otp.clear();
              }),
              child: Text(t('change_number')),
            ),
          ]),
        ],
      ],
      FilledButton(
        onPressed: _busy || (_register && !_agree) ? null : () => _submit(),
        child: Text(!_register ? t('login') : _otpInfo == null ? t('send_otp') : t('verify_register')),
      ),
      const SizedBox(height: 20),
      AppCard(
        color: C.green,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Eyebrow(t('demo_accounts'), color: C.mustard),
          for (final d in _demo)
            InkWell(
              onTap: _busy ? null : () => _submit(d[1], d[2]),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(d[0], style: const TextStyle(color: Colors.white, fontWeight: FontWeight.bold)),
                  Text('${d[1]} / ${d[2]}', style: const TextStyle(color: C.cream, fontSize: 12)),
                ]),
              ),
            ),
        ]),
      ),
      const Muted('Clinics and the ops team use the website portal.', size: 12),
    ]);
  }
}

/// Shown on screens that need an account.
class NeedLogin extends StatelessWidget {
  const NeedLogin({super.key});
  @override
  Widget build(BuildContext context) {
    final t = AppScope.of(context).t;
    return AppCard(
      child: Column(children: [
        H2(t('login')),
        Text(t('privacy_note'), textAlign: TextAlign.center, style: const TextStyle(color: C.muted)),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const LoginScreen())),
          child: Text(t('nav_login')),
        ),
      ]),
    );
  }
}
