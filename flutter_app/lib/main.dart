// ArogyaMitra AI — Flutter Android app for patients and families.
// Talks to the local ArogyaMitra server (server/ in this project).
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'screens/bookings.dart';
import 'screens/find.dart';
import 'screens/health.dart';
import 'screens/profile.dart';
import 'screens/reminders.dart';
import 'state.dart';
import 'widgets.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final state = AppState(await SharedPreferences.getInstance());
  runApp(AppScope(state: state, child: const ArogyaMitraApp()));
  state.init();
}

class ArogyaMitraApp extends StatelessWidget {
  const ArogyaMitraApp({super.key});

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    return MaterialApp(
      title: 'ArogyaMitra AI',
      debugShowCheckedModeBanner: false,
      theme: appTheme(),
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(textScaler: TextScaler.linear(app.largeText ? 1.2 : 1.0)),
        child: child!,
      ),
      home: const HomeShell(),
    );
  }
}

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});
  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final app = AppScope.of(context);
    if (!app.ready) {
      return const Scaffold(body: Center(child: CircularProgressIndicator(color: C.green)));
    }
    // Pages are rebuilt on every tab switch, so each tab shows fresh data.
    final pages = <Widget>[const FindScreen(), const BookingsScreen(), const RemindersScreen(), const HealthScreen(), const ProfileScreen()];
    return Scaffold(
      body: KeyedSubtree(key: ValueKey(_tab), child: pages[_tab]),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        backgroundColor: C.card,
        indicatorColor: C.cream,
        onDestinationSelected: (i) => setState(() => _tab = i),
        destinations: [
          NavigationDestination(icon: const Text('🔎', style: TextStyle(fontSize: 20)), label: app.t('nav_find')),
          NavigationDestination(icon: const Text('📅', style: TextStyle(fontSize: 20)), label: app.t('nav_bookings')),
          NavigationDestination(icon: const Text('💊', style: TextStyle(fontSize: 20)), label: app.t('nav_reminders')),
          NavigationDestination(icon: const Text('📖', style: TextStyle(fontSize: 20)), label: app.t('nav_health')),
          NavigationDestination(icon: const Text('👤', style: TextStyle(fontSize: 20)), label: app.t('nav_profile')),
        ],
      ),
    );
  }
}
