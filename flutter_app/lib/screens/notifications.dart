import 'package:flutter/material.dart';

import '../state.dart';
import '../widgets.dart';

/// SMS / WhatsApp / in-app messages (the local outbox when Twilio is not set up).
class NotificationsScreen extends StatelessWidget {
  const NotificationsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final t = AppScope.of(context).t;
    const icon = {'sms': '📱', 'whatsapp': '💬', 'in_app': '🔔'};
    return AmScaffold(title: t('notifications'), children: [
      ApiView(
        path: '/notifications',
        builder: (context, data, _) {
          final list = (data['notifications'] as List).cast<Map<String, dynamic>>();
          if (list.isEmpty) return const Muted('—');
          return Column(children: [
            for (final n in list)
              AppCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Muted('${icon[n['channel']] ?? ''} ${n['channel']} · ${n['status']} · ${n['created_at']}', size: 11),
                  const SizedBox(height: 4),
                  Text('${n['body']}'),
                ]),
              ),
          ]);
        },
      ),
    ]);
  }
}
