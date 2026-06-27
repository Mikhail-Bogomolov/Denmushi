import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:denmushi/theme/app_theme.dart';
import 'package:denmushi/services/auth_service.dart';
import 'package:denmushi/screens/trust_dashboard_screen.dart';
import 'package:denmushi/screens/settings_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  int _selectedIndex = 0;

  @override
  Widget build(BuildContext context) {
    final user = context.watch<AuthService>().user;

    return Scaffold(
      appBar: AppBar(
        title: Text(_titles[_selectedIndex]),
        actions: [
          if (_selectedIndex == 0) ...[
            IconButton(
              icon: const Icon(Icons.shield_outlined, color: AppColors.trust),
              onPressed: () => setState(() => _selectedIndex = 1),
            ),
          ],
          IconButton(
            icon: const Icon(Icons.settings_outlined),
            onPressed: () => setState(() => _selectedIndex = 2),
          ),
        ],
      ),
      body: IndexedStack(
        index: _selectedIndex,
        children: [
          _ChatListTab(userName: user?.displayName ?? ''),
          const TrustDashboardScreen(),
          const SettingsScreen(),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex.clamp(0, 0),
        onDestinationSelected: (i) => setState(() => _selectedIndex = i),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), label: 'Чаты'),
        ],
      ),
    );
  }

  static const _titles = ['Чаты', 'Trust Dashboard', 'Настройки'];
}

class _ChatListTab extends StatelessWidget {
  final String userName;
  const _ChatListTab({required this.userName});

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(16),
          child: TextField(
            decoration: InputDecoration(
              hintText: 'Поиск...',
              prefixIcon: const Icon(Icons.search, color: AppColors.textMuted),
              filled: true,
              fillColor: AppColors.bgTertiary,
            ),
          ),
        ),
        Expanded(
          child: Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.chat_bubble_outline, size: 48, color: AppColors.textMuted),
                const SizedBox(height: 12),
                const Text('Нет чатов', style: TextStyle(color: AppColors.textSecondary)),
                const SizedBox(height: 4),
                Text('Привет, $userName!', style: const TextStyle(color: AppColors.textMuted, fontSize: 13)),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
