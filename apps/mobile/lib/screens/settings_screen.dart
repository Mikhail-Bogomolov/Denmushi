import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:denmushi/theme/app_theme.dart';
import 'package:denmushi/services/auth_service.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthService>();
    final user = auth.user;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Card(
          color: AppColors.surface,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
            side: const BorderSide(color: AppColors.border),
          ),
          child: ListTile(
            leading: CircleAvatar(
              backgroundColor: AppColors.primary,
              child: Text((user?.displayName ?? 'U')[0].toUpperCase()),
            ),
            title: Text(user?.displayName ?? 'Пользователь'),
            subtitle: Text(user?.phone ?? ''),
          ),
        ),
        const SizedBox(height: 16),
        const _SectionTitle('Приватность'),
        _SettingsTile(title: 'Последний визит', trailing: 'Все'),
        _SettingsTile(title: 'Статус онлайн', trailing: 'Все'),
        const SizedBox(height: 16),
        const _SectionTitle('Безопасность'),
        _SettingsTile(title: 'Двухфакторная аутентификация'),
        _SettingsTile(title: 'Активные устройства'),
        _SettingsTile(title: 'Верификация через Госуслуги'),
        const SizedBox(height: 24),
        TextButton(
          onPressed: () => auth.logout(),
          child: const Text('Выйти', style: TextStyle(color: AppColors.danger)),
        ),
      ],
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String title;
  const _SectionTitle(this.title);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 4, bottom: 8),
      child: Text(title.toUpperCase(),
        style: const TextStyle(fontSize: 12, color: AppColors.textMuted, letterSpacing: 0.5)),
    );
  }
}

class _SettingsTile extends StatelessWidget {
  final String title;
  final String? trailing;
  const _SettingsTile({required this.title, this.trailing});

  @override
  Widget build(BuildContext context) {
    return Card(
      color: AppColors.surface,
      margin: const EdgeInsets.only(bottom: 4),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(10),
        side: const BorderSide(color: AppColors.border),
      ),
      child: ListTile(
        title: Text(title, style: const TextStyle(fontSize: 14)),
        trailing: trailing != null
            ? Text(trailing!, style: const TextStyle(color: AppColors.textSecondary, fontSize: 13))
            : const Icon(Icons.chevron_right, color: AppColors.textMuted),
      ),
    );
  }
}
