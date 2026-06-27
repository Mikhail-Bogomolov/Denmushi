import 'package:flutter/material.dart';
import 'package:denmushi/theme/app_theme.dart';

class TrustDashboardScreen extends StatelessWidget {
  const TrustDashboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        _card(
          title: '🛡️ Уровень доверия',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(4),
                child: LinearProgressIndicator(
                  value: 0.75,
                  minHeight: 8,
                  backgroundColor: AppColors.bgTertiary,
                  color: AppColors.accent,
                ),
              ),
              const SizedBox(height: 8),
              const Text('Высокий — телефон подтверждён',
                style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
            ],
          ),
        ),
        _card(
          title: '📊 Прозрачность',
          child: Column(
            children: [
              _statRow('Запросы от уполномоченных органов', '0'),
              _statRow('Последний аудит безопасности', 'Планируется'),
            ],
          ),
        ),
        _card(
          title: '🔐 Доверенные круги',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Создайте верифицированную группу с E2EE-шифрованием.',
                style: TextStyle(fontSize: 13, color: AppColors.textSecondary),
              ),
              const SizedBox(height: 12),
              ElevatedButton(
                style: ElevatedButton.styleFrom(backgroundColor: AppColors.accent),
                onPressed: () {},
                child: const Text('Создать доверенный круг'),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _card({required String title, required Widget child}) {
    return Card(
      color: AppColors.surface,
      margin: const EdgeInsets.only(bottom: 12),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: const BorderSide(color: AppColors.border),
      ),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
            const SizedBox(height: 12),
            child,
          ],
        ),
      ),
    );
  }

  Widget _statRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Expanded(child: Text(label, style: const TextStyle(fontSize: 14))),
          Text(value, style: const TextStyle(color: AppColors.accent, fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}
