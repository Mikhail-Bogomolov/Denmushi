import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:denmushi/theme/app_theme.dart';
import 'package:denmushi/services/auth_service.dart';

class OnboardingScreen extends StatefulWidget {
  const OnboardingScreen({super.key});

  @override
  State<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends State<OnboardingScreen> {
  final _phoneController = TextEditingController();
  final _codeController = TextEditingController();
  bool _codeStep = false;
  bool _loading = false;
  String? _error;

  Future<void> _sendCode() async {
    setState(() { _loading = true; _error = null; });
    try {
      await context.read<AuthService>().sendCode(_phoneController.text);
      setState(() => _codeStep = true);
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _loading = false);
    }
  }

  Future<void> _verify() async {
    setState(() { _loading = true; _error = null; });
    try {
      await context.read<AuthService>().verifyCode(
        _phoneController.text,
        _codeController.text,
      );
    } catch (e) {
      setState(() => _error = e.toString());
    } finally {
      setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final devCode = context.watch<AuthService>().devCode;

    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [AppColors.bg, Color(0xFF0A1628)],
          ),
        ),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 400),
                child: Card(
                  color: AppColors.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                    side: const BorderSide(color: AppColors.border),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(32),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Container(
                          width: 64,
                          height: 64,
                          decoration: BoxDecoration(
                            color: AppColors.primary,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: const Center(
                            child: Text('D', style: TextStyle(
                              fontSize: 28, fontWeight: FontWeight.w700, color: Colors.white,
                            )),
                          ),
                        ),
                        const SizedBox(height: 16),
                        Text('Denmushi', style: Theme.of(context).textTheme.titleLarge),
                        const Text('Мессенджер с доверием',
                          style: TextStyle(color: AppColors.textSecondary, fontSize: 14)),
                        const SizedBox(height: 32),

                        if (!_codeStep) ...[
                          const Align(
                            alignment: Alignment.centerLeft,
                            child: Text('Номер телефона',
                              style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _phoneController,
                            keyboardType: TextInputType.phone,
                            decoration: const InputDecoration(hintText: '+7 (999) 123-45-67'),
                          ),
                          const SizedBox(height: 16),
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton(
                              onPressed: _loading ? null : _sendCode,
                              child: Text(_loading ? 'Отправка...' : 'Получить код'),
                            ),
                          ),
                        ] else ...[
                          const Align(
                            alignment: Alignment.centerLeft,
                            child: Text('Код из SMS',
                              style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                          ),
                          const SizedBox(height: 8),
                          TextField(
                            controller: _codeController,
                            keyboardType: TextInputType.number,
                            maxLength: 6,
                            decoration: const InputDecoration(hintText: '000000'),
                          ),
                          if (devCode != null)
                            Text('Dev-код: $devCode',
                              style: const TextStyle(color: AppColors.danger, fontSize: 12)),
                          const SizedBox(height: 16),
                          SizedBox(
                            width: double.infinity,
                            child: ElevatedButton(
                              onPressed: _loading ? null : _verify,
                              child: Text(_loading ? 'Проверка...' : 'Войти'),
                            ),
                          ),
                          TextButton(
                            onPressed: () => setState(() => _codeStep = false),
                            child: const Text('Изменить номер'),
                          ),
                        ],

                        if (_error != null) ...[
                          const SizedBox(height: 12),
                          Text(_error!, style: const TextStyle(color: AppColors.danger, fontSize: 13)),
                        ],
                      ],
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
