<?php
require __DIR__ . '/../_bootstrap.php';

require_method('POST');

$in = read_json();

$name  = trim($in['name'] ?? '');
$email = strtolower(trim($in['email'] ?? ''));
$pass  = (string)($in['password'] ?? '');

if (mb_strlen($name) < 2) json_err("Вкажіть імʼя");
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) json_err("Некоректний email");
if (strlen($pass) < 6) json_err("Пароль має містити мінімум 6 символів");

$pdo = db();

$st = $pdo->prepare('SELECT id FROM users WHERE email=? LIMIT 1');
$st->execute([$email]);
if ($st->fetch()) json_err('Користувач з таким email вже існує', 409);

$hash = password_hash($pass, PASSWORD_DEFAULT);

$pdo->beginTransaction();
try {
  $pdo->prepare('INSERT INTO users (name,email,password_hash,balance_uah) VALUES (?,?,?,?)')
      ->execute([$name, $email, $hash, 50.00]);

  $uid = (int)$pdo->lastInsertId();

  $pdo->prepare('INSERT INTO user_profiles (user_id) VALUES (?)')->execute([$uid]);

  $pdo->prepare('INSERT INTO balance_transactions (user_id, amount, reason, meta) VALUES (?,?,?,?)')
      ->execute([$uid, 50.00, 'registration_bonus', json_encode(new stdClass(), JSON_UNESCAPED_UNICODE)]);

  $pdo->commit();

  $_SESSION['uid'] = $uid;

  $user = current_user();

  json_ok(['user' => $user], 201);

} catch (Throwable $e) {
  $pdo->rollBack();
  json_err('DB error: ' . $e->getMessage(), 500);
}
