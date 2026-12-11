import 'package:flutter/material.dart';

import '../api.dart';
import '../state.dart';
import '../widgets.dart';

/// Where the laptop running `npm run server` can be reached on the Wi-Fi.
class ServerScreen extends StatefulWidget {
  const ServerScreen({super.key});
  @override
  State<ServerScreen> createState() => _ServerScreenState();
}

class _ServerScreenState extends State<ServerScreen> {
  late final TextEditingController _url;
  String? _result;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _url = TextEditingController(text: AppScope.read(context).api.baseUrl);
  }

  @override
  void dispose() {
    _url.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final app = AppScope.read(context);
    setState(() {
      _busy = true;
      _result = null;
    });
    await app.setServer(_url.text);
    try {
      final h = await app.api('/health');
      final i = h['integrations'] as Map<String, dynamic>;
      _result = '✅ Connected.\nAI: ${(i['ai'] as Map)['engine']} · SMS: ${i['sms']} · Video: ${i['video']}';
    } on ApiError catch (e) {
      _result = '❌ ${e.message}';
    }
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    final t = AppScope.of(context).t;
    return AmScaffold(title: t('server_url'), children: [
      const Text('The app uses the online server by default. To use a laptop server instead, type the '
          '"Network" address that start.bat prints, e.g. http://192.168.1.5:4000 (same Wi-Fi only).'),
      const SizedBox(height: 8),
      Align(
        alignment: Alignment.centerLeft,
        child: TextButton(
          onPressed: () => _url.text = kDefaultServer,
          child: const Text('Use online server'),
        ),
      ),
      const SizedBox(height: 4),
      TextField(controller: _url, keyboardType: TextInputType.url, autocorrect: false, decoration: InputDecoration(labelText: t('server_url'))),
      const SizedBox(height: 12),
      FilledButton(onPressed: _busy ? null : _save, child: const Text('Save & test')),
      if (_busy) const Loading(),
      if (_result != null) Padding(padding: const EdgeInsets.only(top: 12), child: AppCard(color: C.cream, child: Text(_result!))),
    ]);
  }
}
