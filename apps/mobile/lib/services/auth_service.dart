import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

class User {
  final String id;
  final String? phone;
  final String displayName;
  final int verificationLevel;

  User({
    required this.id,
    this.phone,
    required this.displayName,
    required this.verificationLevel,
  });

  factory User.fromJson(Map<String, dynamic> json) => User(
        id: json['id'],
        phone: json['phone'],
        displayName: json['display_name'] ?? '',
        verificationLevel: json['verification_level'] ?? 0,
      );
}

class AuthService extends ChangeNotifier {
  static const _baseUrl = String.fromEnvironment(
    'API_URL',
    defaultValue: 'http://localhost:8080/api/v1',
  );

  User? _user;
  String? _token;
  String? _devCode;

  User? get user => _user;
  bool get isAuthenticated => _token != null;
  String? get devCode => _devCode;

  AuthService() {
    _loadToken();
  }

  Future<void> _loadToken() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString('access_token');
    final userJson = prefs.getString('user');
    if (userJson != null) {
      _user = User.fromJson(jsonDecode(userJson));
      notifyListeners();
    }
  }

  Future<void> sendCode(String phone) async {
    final res = await http.post(
      Uri.parse('$_baseUrl/auth/send-code'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({'phone': phone}),
    );
    if (res.statusCode != 200) {
      throw Exception('Ошибка отправки кода');
    }
    final data = jsonDecode(res.body);
    _devCode = data['dev_code'];
    notifyListeners();
  }

  Future<void> verifyCode(String phone, String code) async {
    final res = await http.post(
      Uri.parse('$_baseUrl/auth/verify-code'),
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'phone': phone,
        'code': code,
        'device_name': 'Flutter Mobile',
      }),
    );
    if (res.statusCode != 200) {
      throw Exception('Неверный код');
    }
    final data = jsonDecode(res.body);
    _user = User.fromJson(data['user']);
    _token = data['tokens']['access_token'];

    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('access_token', _token!);
    await prefs.setString('refresh_token', data['tokens']['refresh_token']);
    await prefs.setString('user', jsonEncode(data['user']));
    notifyListeners();
  }

  Future<void> logout() async {
    _user = null;
    _token = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.clear();
    notifyListeners();
  }
}
